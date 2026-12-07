import { NextRequest, NextResponse } from "next/server";
import { getRole, getUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Admin-only download of a production file. Enforces the approval gate here, not just in the UI. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user || (await getRole(user.id)) !== "admin") return new NextResponse("Forbidden", { status: 403 });
  const { id } = await params;
  const db = supabaseAdmin();
  const { data: file } = await db.from("print_files").select("path, order_id").eq("id", id).single();
  if (!file) return new NextResponse("Not found", { status: 404 });
  const { data: unlocked } = await db.rpc("order_files_unlocked", { p_order: file.order_id });
  if (!unlocked) return new NextResponse("Locked: no approved proof", { status: 403 });
  const { data } = await db.storage.from("print-files").createSignedUrl(file.path, 60, { download: file.path.split("/").pop() });
  if (!data) return new NextResponse("Could not sign URL", { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
