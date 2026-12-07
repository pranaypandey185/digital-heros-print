"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function ProfileForm({ userId, name }: { userId: string; name: string }) {
  const [value, setValue] = useState(name);
  const [state, setState] = useState<"idle" | "saved" | "error">("idle");
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => {
      e.preventDefault();
      const { error } = await supabaseBrowser().from("profiles").update({ full_name: value }).eq("id", userId);
      setState(error ? "error" : "saved");
    }}>
      <div><label htmlFor="pn" className="mb-1 block text-sm font-semibold">Name</label>
        <input id="pn" value={value} onChange={(e) => { setValue(e.target.value); setState("idle"); }} className="border border-line bg-surface px-3 py-2" /></div>
      <button className="border border-ink px-4 py-2 font-semibold hover:bg-signal-tint">Save name</button>
      {state === "saved" && <span className="text-sm text-signal">Saved.</span>}
      {state === "error" && <span role="alert" className="text-sm text-red-700">Could not save.</span>}
    </form>
  );
}
