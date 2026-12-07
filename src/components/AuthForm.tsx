"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

const field = "w-full border border-line bg-surface px-3 py-2.5 text-base focus:border-signal";

export default function AuthForm({ mode, next }: { mode: "login" | "signup"; next: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setNotice(""); setBusy(true);
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email")), password = String(f.get("password"));
    const sb = supabaseBrowser();
    if (mode === "login") {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) { setError(error.message); setBusy(false); return; }
    } else {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: String(f.get("name") ?? "") } } });
      if (error) { setError(error.message); setBusy(false); return; }
      if (!data.session) { setNotice("Check your email to confirm your account, then sign in."); setBusy(false); return; }
    }
    router.push(next);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="max-w-sm space-y-4">
      {mode === "signup" && (
        <div><label className="mb-1.5 block text-sm font-semibold" htmlFor="name">Full name</label><input id="name" name="name" required className={field} autoComplete="name" /></div>
      )}
      <div><label className="mb-1.5 block text-sm font-semibold" htmlFor="email">Email</label><input id="email" name="email" type="email" required className={field} autoComplete="email" /></div>
      <div><label className="mb-1.5 block text-sm font-semibold" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" required minLength={8} className={field} autoComplete={mode === "login" ? "current-password" : "new-password"} />
        {mode === "signup" && <p className="mt-1 text-sm text-muted">At least 8 characters.</p>}
      </div>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      {notice && <p className="text-sm font-medium text-signal">{notice}</p>}
      <button disabled={busy} className="w-full bg-signal px-5 py-3 font-semibold text-white hover:bg-signal-dark disabled:opacity-50">
        {busy ? "Please wait" : mode === "login" ? "Sign in" : "Create account"}
      </button>
      <p className="text-sm text-muted">
        {mode === "login" ? <>New here? <Link className="text-signal underline" href={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link></>
          : <>Already registered? <Link className="text-signal underline" href={`/login?next=${encodeURIComponent(next)}`}>Sign in</Link></>}
      </p>
    </form>
  );
}
