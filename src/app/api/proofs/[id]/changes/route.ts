import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/lib/server/auth";
import { notifyAdmin } from "@/lib/server/email";
import { supabaseAdmin } from "@/lib/supabase/server";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in." }, { status: 401 });
  const { id } = await params;
  const note = String((await req.json()).note ?? "").trim().slice(0, 1000);
  if (!note) return NextResponse.json({ error: "Tell us what to change." }, { status: 400 });
  const db = supabaseAdmin();
  const { data: proof } = await db.from("proofs").select("*, orders(id,user_id,order_no)").eq("id", id).single();
  const order = proof?.orders as { id: string; user_id: string; order_no: number } | undefined;
  if (!proof || !order || order.user_id !== user.id) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (proof.status !== "pending") return NextResponse.json({ error: "This proof is not awaiting approval." }, { status: 409 });

  await db.from("proofs").update({ status: "changes_requested", change_note: note }).eq("id", id);
  await db.from("orders").update({ status: "artwork" }).eq("id", order.id);
  await notifyAdmin(`Order #${order.order_no}: changes requested on v${proof.version}`, `<p>${note.replace(/</g, "&lt;")}</p>`);
  return NextResponse.json({ ok: true });
}
