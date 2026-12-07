import "server-only";
import { redirect } from "next/navigation";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

export async function getUser() {
  try {
    const s = await supabaseServer();
    const { data } = await s.auth.getUser();
    return data.user;
  } catch {
    return null;
  }
}

export async function getRole(userId: string): Promise<"customer" | "admin"> {
  const { data } = await supabaseAdmin().from("profiles").select("role").eq("id", userId).single();
  return data?.role === "admin" ? "admin" : "customer";
}

export async function requireUser(next = "/account") {
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export async function requireAdmin() {
  const user = await requireUser("/admin");
  if ((await getRole(user.id)) !== "admin") redirect("/");
  return user;
}
