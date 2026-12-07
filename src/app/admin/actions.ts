"use server";
import { revalidatePath } from "next/cache";
import { calculatePrice, defaultInput } from "@/lib/pricing";
import { requireAdmin } from "@/lib/server/auth";
import { sendEmail, site } from "@/lib/server/email";
import { extOf, generatePrintFiles } from "@/lib/server/orders";
import { STATUSES, type OrderStatus } from "@/lib/types";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Move a job through the pipeline. Production and Completed are refused until a proof is approved (the gate). */
export async function setStatus(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("orderId")), status = String(formData.get("status")) as OrderStatus;
  if (!STATUSES.includes(status)) throw new Error("Invalid status");
  const db = supabaseAdmin();
  if (status === "production" || status === "completed") {
    const { data: ok } = await db.rpc("order_files_unlocked", { p_order: id });
    if (!ok) throw new Error("Cannot move to production: the customer has not approved a proof yet.");
  }
  const { data: o } = await db.from("orders").update({ status }).eq("id", id).select("order_no, profiles(email)").single();
  if (status === "completed" && o) sendEmail((o.profiles as any).email, `Order #${o.order_no} is complete`, `<p>Your order is complete. <a href="${site()}/account">View your account</a> to reorder any time.</p>`);
  revalidatePath(`/admin/orders/${id}`); revalidatePath("/admin/orders"); revalidatePath("/admin");
}

export async function regenerateFiles(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("orderId"));
  await generatePrintFiles(id); // throws if locked
  revalidatePath(`/admin/orders/${id}`);
}

/** Admin posts a revised proof (v2, v3 ...) after a change request. */
export async function uploadRevisedProof(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("orderId")), file = formData.get("file") as File | null;
  if (!file || !file.size) throw new Error("Choose a file");
  const db = supabaseAdmin();
  const { data: last } = await db.from("proofs").select("version").eq("order_id", id).order("version", { ascending: false }).limit(1).maybeSingle();
  const version = (last?.version ?? 0) + 1;
  const path = `${id}/v${version}.${extOf(file.name)}`;
  const { error } = await db.storage.from("proofs").upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type || undefined, upsert: true });
  if (error) throw new Error(error.message);
  await db.from("proofs").insert({ order_id: id, version, file_path: path, status: "pending" });
  const { data: o } = await db.from("orders").update({ status: "proof" }).eq("id", id).select("order_no, profiles(email)").single();
  if (o) sendEmail((o.profiles as any).email, `Proof v${version} ready for order #${o.order_no}`, `<p>A revised proof is ready. <a href="${site()}/account/orders/${id}">Review it</a>.</p>`);
  revalidatePath(`/admin/orders/${id}`);
}

export async function setRole(formData: FormData) {
  const admin = await requireAdmin();
  const id = String(formData.get("userId")), role = String(formData.get("role"));
  if (!["customer", "admin"].includes(role)) throw new Error("Invalid role");
  if (id === admin.id) throw new Error("You cannot change your own role.");
  await supabaseAdmin().from("profiles").update({ role }).eq("id", id);
  revalidatePath("/admin/users");
}

export async function toggleProduct(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("productId")), active = formData.get("active") === "true";
  await supabaseAdmin().from("products").update({ active }).eq("id", id);
  revalidatePath("/admin/products"); revalidatePath("/");
}

export async function saveProductConfig(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("productId"));
  let config: any;
  try { config = JSON.parse(String(formData.get("config"))); } catch { throw new Error("Config is not valid JSON"); }
  const test = (() => { try { return calculatePrice(config, defaultInput(config)); } catch { return null; } })();
  if (!test?.ok) throw new Error(`Config does not price: ${test ? test.error : "missing fields"}`);
  await supabaseAdmin().from("products").update({ config }).eq("id", id);
  revalidatePath("/admin/products"); revalidatePath("/");
}
