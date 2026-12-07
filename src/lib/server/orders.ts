import "server-only";
import Papa from "papaparse";
import { zipSync, strToU8 } from "fflate";
import { calculatePrice, formatGBP, type PriceInput, type ProductConfig } from "@/lib/pricing";
import type { DesignData } from "@/lib/types";
import { supabaseAdmin } from "@/lib/supabase/server";
import { scenePdf, scenePng } from "./render";
import { sanitizeScene } from "./sanitize";
import { notifyAdmin, sendEmail, site } from "./email";
import { getStripe } from "./stripe";

export interface ProductRow { id: string; slug: string; name: string; config: ProductConfig; active: boolean }
const MAX_CSV_ROWS = 2000;

export const extOf = (name: string) => (name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
const ymd = () => new Date().toISOString().slice(0, 10).replace(/-/g, "");

export async function loadProduct(slug: string): Promise<ProductRow | null> {
  const { data } = await supabaseAdmin().from("products").select("id,slug,name,config,active").eq("slug", slug).eq("active", true).maybeSingle();
  return (data as ProductRow) ?? null;
}

export function parseCsv(text: string) {
  const parsed = Papa.parse<Record<string, string>>(text.trim(), { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() });
  return { rows: parsed.data.slice(0, MAX_CSV_ROWS), columns: parsed.meta.fields ?? [] };
}

/** Re-prices on the server, writes a 'quote' order, opens Stripe Checkout. The browser never sends a price. */
export async function createOrderAndCheckout(p: {
  userId: string; email: string; product: ProductRow; input: PriceInput; designId: string;
  csvPath?: string | null; reorderOf?: string | null; origin: string;
}): Promise<{ url: string; orderId: string }> {
  const price = calculatePrice(p.product.config, p.input);
  if (!price.ok) throw new Error(price.error);
  const db = supabaseAdmin();
  const { data: order, error } = await db.from("orders").insert({
    user_id: p.userId, product_id: p.product.id, design_id: p.designId, status: "quote", options: p.input, quantity: price.quantity,
    unit_pence: price.unitPence, setup_fee_pence: price.setupFeePence, discount_pct: price.discountPct,
    subtotal_pence: price.subtotalPence, vat_pence: price.vatPence, total_pence: price.totalPence,
    csv_path: p.csvPath ?? null, reorder_of: p.reorderOf ?? null,
  }).select("id,order_no").single();
  if (error || !order) throw new Error(error?.message ?? "Could not create order");

  const session = await getStripe().checkout.sessions.create({
    mode: "payment",
    customer_email: p.email,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: "gbp", unit_amount: price.totalPence,
        product_data: { name: `${p.product.name} x ${price.quantity}`, description: `Order #${order.order_no} (inc. ${formatGBP(price.vatPence)} VAT)` },
      },
    }],
    metadata: { order_id: order.id },
    payment_intent_data: { metadata: { order_id: order.id } },
    success_url: `${p.origin}/account/orders/${order.id}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${p.origin}/account/orders/${order.id}?cancelled=1`,
  });
  await db.from("orders").update({ stripe_session_id: session.id }).eq("id", order.id);
  return { url: session.url!, orderId: order.id };
}

async function download(bucket: string, path: string): Promise<Buffer> {
  const { data, error } = await supabaseAdmin().storage.from(bucket).download(path);
  if (error || !data) throw new Error(`download ${bucket}/${path}: ${error?.message}`);
  return Buffer.from(await data.arrayBuffer());
}
async function upload(bucket: string, path: string, body: Buffer | Uint8Array, contentType: string) {
  const { error } = await supabaseAdmin().storage.from(bucket).upload(path, body, { contentType, upsert: true });
  if (error) throw new Error(`upload ${bucket}/${path}: ${error.message}`);
}
const MIME: Record<string, string> = { pdf: "application/pdf", png: "image/png", svg: "image/svg+xml", jpg: "image/jpeg", jpeg: "image/jpeg", zip: "application/zip" };

/**
 * Called after payment (Stripe webhook OR the success page, whichever comes first). Idempotent:
 * only the caller that flips paid_at from null proceeds.
 * New order  -> proof v1 (pending) -> status 'proof'.
 * Reorder    -> artwork was approved before, so proof v1 is carried over as approved and files are generated.
 */
export async function finalizePaidOrder(orderId: string, paymentIntent?: string | null) {
  const db = supabaseAdmin();
  const { data: claimed } = await db.from("orders")
    .update({ paid_at: new Date().toISOString(), stripe_payment_intent: paymentIntent ?? null, status: "artwork" })
    .eq("id", orderId).is("paid_at", null).select("id");
  if (!claimed?.length) return;

  const { data: order } = await db.from("orders")
    .select("*, products(name,slug,config), profiles(email,full_name), designs(data)").eq("id", orderId).single();
  if (!order) return;
  const customer = order.profiles as { email: string; full_name: string | null };
  const product = order.products as { name: string; slug: string; config: ProductConfig };
  const design = (order.designs as { data: DesignData } | null)?.data;

  sendEmail(customer.email, `Order #${order.order_no} received`,
    `<p>Thanks, we have your payment for <b>${product.name}</b> (order #${order.order_no}).</p><p>Your proof will be ready to review in your account shortly.</p>`);

  try {
    if (order.reorder_of) {
      const { data: prev } = await db.from("proofs").select("file_path").eq("order_id", order.reorder_of).eq("status", "approved")
        .order("version", { ascending: false }).limit(1).maybeSingle();
      if (!prev) throw new Error("original approved proof not found");
      const ext = extOf(prev.file_path);
      const path = `${orderId}/v1.${ext}`;
      await upload("proofs", path, await download("proofs", prev.file_path), MIME[ext] ?? "application/octet-stream");
      await db.from("proofs").insert({
        order_id: orderId, version: 1, file_path: path, status: "approved", approved_by: order.user_id, approved_at: new Date().toISOString(),
        change_note: "Reorder: previously approved artwork reused",
      });
      await db.from("orders").update({ status: "production" }).eq("id", orderId);
      await generatePrintFiles(orderId);
      return;
    }

    let path: string;
    if (design?.kind === "scene") {
      const cfg = product.config;
      path = `${orderId}/v1.png`;
      let row: Record<string, string> | undefined;
      if (order.csv_path) row = parseCsv((await download("artwork", order.csv_path)).toString("utf8")).rows[0];
      await upload("proofs", path, await scenePng(design.scene, { bleedMm: 0, dpi: 110, row }), "image/png");
      void cfg;
    } else if (design?.kind === "upload") {
      const ext = extOf(design.file_name);
      path = `${orderId}/v1.${ext}`;
      await upload("proofs", path, await download("artwork", design.file_path), MIME[ext] ?? "application/octet-stream");
    } else throw new Error("order has no design");

    await db.from("proofs").insert({ order_id: orderId, version: 1, file_path: path, status: "pending" });
    await db.from("orders").update({ status: "proof" }).eq("id", orderId);
    sendEmail(customer.email, `Proof v1 ready for order #${order.order_no}`,
      `<p>Your proof is ready. <a href="${site()}/account/orders/${orderId}">Review and approve it</a> or ask for changes.</p>`);
  } catch (e) {
    // payment is safe; an admin can upload a proof manually from the order page
    console.error("proof creation failed", orderId, e);
    notifyAdmin(`Order #${order.order_no}: proof creation failed`, `<p>${String(e)}</p><p>Upload a proof manually.</p>`);
  }
}

/**
 * Production output for an order. Refuses unless a proof is approved (the approval gate).
 * Output naming: OrderID_ProductType_Date_Output, inside one directory per order.
 */
export async function generatePrintFiles(orderId: string) {
  const db = supabaseAdmin();
  const { data: proof } = await db.from("proofs").select("id").eq("order_id", orderId).eq("status", "approved")
    .order("version", { ascending: false }).limit(1).maybeSingle();
  if (!proof) throw new Error("Print files are locked: no approved proof for this order.");

  const { data: order } = await db.from("orders").select("*, products(slug,config), designs(data)").eq("id", orderId).single();
  if (!order) throw new Error("order not found");
  const product = order.products as { slug: string; config: ProductConfig };
  const design = (order.designs as { data: DesignData } | null)?.data;
  if (!design) throw new Error("order has no design");

  const dir = `order-${order.order_no}`;
  const base = `${order.order_no}_${product.slug}_${ymd()}`;
  const old = await db.from("print_files").select("id,path").eq("order_id", orderId);
  if (old.data?.length) {
    await db.storage.from("print-files").remove(old.data.map((f) => f.path));
    await db.from("print_files").delete().eq("order_id", orderId);
  }
  const add = async (kind: string, file: string, body: Buffer | Uint8Array, ext: string) => {
    const path = `${dir}/${file}`;
    await upload("print-files", path, body, MIME[ext] ?? "application/octet-stream");
    await db.from("print_files").insert({ order_id: orderId, proof_id: proof.id, kind, path });
  };

  if (design.kind === "upload") {
    const ext = extOf(design.file_name);
    await add(["pdf", "png"].includes(ext) ? ext : "file", `${base}_print.${ext}`, await download("artwork", design.file_path), ext);
    return;
  }

  const { bleed_mm, dpi, safe_mm } = product.config.print;
  const opt = order.options as PriceInput;
  const size = calculatePrice(product.config, opt);
  if (!size.ok) throw new Error(size.error);
  const scene = sanitizeScene(design.scene, size.widthMm, size.heightMm, safe_mm);

  let rows: Record<string, string>[] = [];
  if (product.config.variable_data && order.csv_path) rows = parseCsv((await download("artwork", order.csv_path)).toString("utf8")).rows;

  const first = rows[0];
  await add("pdf", `${base}_print.pdf`, await scenePdf(scene, { bleedMm: bleed_mm, row: first }), "pdf");
  await add("png", `${base}_print.png`, await scenePng(scene, { bleedMm: bleed_mm, dpi, row: first }), "png");

  if (rows.length) {
    // CSV variable-data merge: one artwork file per row, zipped
    const files: Record<string, Uint8Array> = {};
    const pad = String(rows.length).length;
    for (let i = 0; i < rows.length; i++) {
      files[`${base}_row${String(i + 1).padStart(pad, "0")}.pdf`] = await scenePdf(scene, { bleedMm: bleed_mm, row: rows[i] });
    }
    files[`${base}_manifest.csv`] = strToU8(Papa.unparse(rows));
    await add("zip", `${base}_rows.zip`, zipSync(files, { level: 0 }), "zip");
  }
}
