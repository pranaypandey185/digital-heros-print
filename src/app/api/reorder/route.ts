import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/server/auth";
import { createOrderAndCheckout, loadProduct } from "@/lib/server/orders";
import { supabaseAdmin } from "@/lib/supabase/server";

export const maxDuration = 30;

/** One-click reorder: same approved artwork + options, re-priced at today's prices, straight to payment. */
export async function POST(req: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  try {
    const { orderId } = await req.json();
    const db = supabaseAdmin();
    const { data: prev } = await db.from("orders").select("*, products(slug)").eq("id", orderId).eq("user_id", user.id).single();
    if (!prev || !prev.design_id) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    const { data: approved } = await db.from("proofs").select("id").eq("order_id", prev.id).eq("status", "approved").limit(1);
    if (!approved?.length) return NextResponse.json({ error: "Only orders with approved artwork can be reordered." }, { status: 400 });
    const product = await loadProduct((prev.products as { slug: string }).slug);
    if (!product) return NextResponse.json({ error: "This product is no longer available." }, { status: 404 });

    const { url } = await createOrderAndCheckout({
      userId: user.id, email: user.email!, product, input: prev.options, designId: prev.design_id,
      csvPath: prev.csv_path, reorderOf: prev.id, origin: req.nextUrl.origin,
    });
    return NextResponse.json({ url });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "Reorder failed." }, { status: 500 });
  }
}
