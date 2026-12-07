import { NextRequest, NextResponse } from "next/server";
import { calculatePrice, type PriceInput } from "@/lib/pricing";
import { getUser } from "@/lib/server/auth";
import { createOrderAndCheckout, loadProduct, parseCsv } from "@/lib/server/orders";
import { sanitizeScene } from "@/lib/server/sanitize";
import { supabaseAdmin } from "@/lib/supabase/server";

export const maxDuration = 30;

/** Body: { slug, input, scene? | upload?: {path,name}, csv? }.  Price is recomputed here, never trusted from the client. */
export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  try {
    const body = await req.json();
    const product = await loadProduct(String(body.slug));
    if (!product) return NextResponse.json({ error: "Product not found." }, { status: 404 });
    const input = body.input as PriceInput;
    const price = calculatePrice(product.config, input);
    if (!price.ok) return NextResponse.json({ error: price.error }, { status: 400 });

    const db = supabaseAdmin();
    let csvPath: string | null = null;
    if (typeof body.csv === "string" && body.csv.length) {
      if (!product.config.variable_data) return NextResponse.json({ error: "This product does not take a CSV." }, { status: 400 });
      if (body.csv.length > 1_000_000) return NextResponse.json({ error: "CSV is too large (max 1 MB)." }, { status: 400 });
      if (!parseCsv(body.csv).rows.length) return NextResponse.json({ error: "The CSV has no data rows." }, { status: 400 });
      csvPath = `${user.id}/${crypto.randomUUID()}.csv`;
      await db.storage.from("artwork").upload(csvPath, Buffer.from(body.csv), { contentType: "text/csv" });
    }

    let data: any;
    if (body.upload) {
      const path = String(body.upload.path ?? "");
      if (!path.startsWith(`${user.id}/`)) return NextResponse.json({ error: "Invalid upload." }, { status: 400 });
      data = { kind: "upload", file_path: path, file_name: String(body.upload.name ?? "artwork").slice(0, 120) };
    } else {
      data = { kind: "scene", scene: sanitizeScene(body.scene, price.widthMm, price.heightMm, product.config.print.safe_mm) };
      if (!data.scene.objects.length) return NextResponse.json({ error: "Add some artwork first." }, { status: 400 });
    }

    const { data: design, error } = await db.from("designs").insert({
      user_id: user.id, product_id: product.id, name: `${product.name} design`, data, options: input,
    }).select("id").single();
    if (error || !design) throw new Error(error?.message ?? "Could not save design");

    const { url } = await createOrderAndCheckout({
      userId: user.id, email: user.email!, product, input, designId: design.id, csvPath, origin: req.nextUrl.origin,
    });
    return NextResponse.json({ url });
  } catch (e: any) {
    console.error("checkout", e);
    return NextResponse.json({ error: e?.message ?? "Checkout failed." }, { status: 500 });
  }
}
