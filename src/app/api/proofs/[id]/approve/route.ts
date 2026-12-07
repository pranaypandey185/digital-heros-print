import { NextRequest, NextResponse, after } from "next/server";
import { getUser } from "@/lib/server/auth";
import { notifyAdmin } from "@/lib/server/email";
import { generatePrintFiles } from "@/lib/server/orders";
import { supabaseAdmin } from "@/lib/supabase/server";

export const maxDuration = 60;

/** Customer approves a proof. Only the owner, only the latest pending version. Unlocks + generates print files. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401 });
  const { id } = await params;
  const db = supabaseAdmin();
  const { data: proof } = await db.from("proofs").select("*, orders(id,user_id,order_no,design_id)").eq("id", id).single();
  const order = proof?.orders as { id: string; user_id: string; order_no: number; design_id: string | null } | undefined;
  if (!proof || !order || order.user_id !== user.id) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (proof.status !== "pending") return NextResponse.json({ error: "This proof is not awaiting approval." }, { status: 409 });
  const { data: latest } = await db.from("proofs").select("version").eq("order_id", order.id).order("version", { ascending: false }).limit(1).single();
  if (latest?.version !== proof.version) return NextResponse.json({ error: "A newer proof exists." }, { status: 409 });

  await db.from("proofs").update({ status: "approved", approved_by: user.id, approved_at: new Date().toISOString() }).eq("id", id);
  if (order.design_id) await db.from("designs").update({ approved: true }).eq("id", order.design_id);
  await db.from("orders").update({ status: "production" }).eq("id", order.id);

  after(async () => {
    try { await generatePrintFiles(order.id); }
    catch (e) { console.error("print files", e); await notifyAdmin(`Order #${order.order_no}: print file generation failed`, `<p>${String(e)}</p>`); }
  });
  await notifyAdmin(`Order #${order.order_no}: proof v${proof.version} approved`, `<p>Print files are unlocked and generating.</p>`);
  return NextResponse.json({ ok: true });
}
