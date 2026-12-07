"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Client-side so the rest of the storefront stays statically cacheable. */
export default function HeaderNav() {
  const router = useRouter();
  const [state, setState] = useState<{ email: string; admin: boolean } | null>(null);

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return;
    const sb = supabaseBrowser();
    const load = async () => {
      const { data } = await sb.auth.getUser();
      if (!data.user) return setState(null);
      const { data: p } = await sb.from("profiles").select("role").eq("id", data.user.id).single();
      setState({ email: data.user.email ?? "", admin: p?.role === "admin" });
    };
    load();
    const { data: sub } = sb.auth.onAuthStateChange(() => load());
    return () => sub.subscription.unsubscribe();
  }, []);

  const link = "hover:text-signal";
  return (
    <nav className="flex items-center gap-5 text-sm font-medium">
      <Link href="/" className={link}>Products</Link>
      <Link href="/gallery" className={link}>Gallery</Link>
      {state ? (
        <>
          {state.admin && <Link href="/admin" className={link}>Admin</Link>}
          <Link href="/account" className={link}>Account</Link>
          <button className={link} onClick={async () => { await supabaseBrowser().auth.signOut(); setState(null); router.push("/"); router.refresh(); }}>
            Sign out
          </button>
        </>
      ) : (
        <Link href="/login" className={link}>Sign in</Link>
      )}
    </nav>
  );
}
