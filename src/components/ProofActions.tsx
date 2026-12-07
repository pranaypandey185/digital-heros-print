"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ProofActions({ proofId, version }: { proofId: string; version: number }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function call(path: string, body?: object) {
    setBusy(true); setError("");
    const res = await fetch(`/api/proofs/${proofId}/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Something went wrong.");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {!asking ? (
        <div className="flex flex-wrap gap-3">
          <button disabled={busy} onClick={() => call("approve")} className="bg-signal px-5 py-3 font-semibold text-white hover:bg-signal-dark disabled:opacity-50">
            Approve proof v{version}
          </button>
          <button disabled={busy} onClick={() => setAsking(true)} className="border border-ink px-5 py-3 font-semibold hover:bg-signal-tint">Request changes</button>
        </div>
      ) : (
        <div className="space-y-2">
          <label htmlFor="note" className="block text-sm font-semibold">What should we change?</label>
          <textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="w-full max-w-lg border border-line bg-surface p-3" />
          <div className="flex gap-3">
            <button disabled={busy || !note.trim()} onClick={() => call("changes", { note })} className="bg-signal px-5 py-2.5 font-semibold text-white disabled:opacity-40">Send request</button>
            <button onClick={() => setAsking(false)} className="px-3 font-medium text-muted underline">Cancel</button>
          </div>
        </div>
      )}
      <p className="text-sm text-muted">Approving confirms the artwork is correct. Printing starts after approval.</p>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
    </div>
  );
}
