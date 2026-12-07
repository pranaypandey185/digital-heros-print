"use client";
import { useState } from "react";

export default function ReorderButton({ orderId }: { orderId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <button disabled={busy} className="font-semibold text-signal hover:underline disabled:opacity-50" onClick={async () => {
        setBusy(true); setError("");
        const res = await fetch("/api/reorder", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId }) });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.url) { setError(json.error ?? "Could not reorder."); setBusy(false); return; }
        window.location.href = json.url;
      }}>{busy ? "Opening checkout" : "Reorder"}</button>
      {error && <span role="alert" className="ml-2 text-sm text-red-700">{error}</span>}
    </>
  );
}
