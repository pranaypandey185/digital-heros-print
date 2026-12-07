"use client";
import { useMemo, useState } from "react";
import Papa from "papaparse";
import Designer from "./Designer";
import { calculatePrice, formatGBP, type PriceInput, type ProductConfig } from "@/lib/pricing";
import { templateScene } from "@/lib/templates";
import type { Scene } from "@/lib/types";
import { supabaseBrowser } from "@/lib/supabase/client";

interface Props { slug: string; name: string; config: ProductConfig; initial: PriceInput; userId: string; widthMm: number; heightMm: number }
const field = "w-full border border-line bg-surface px-3 py-2.5 text-base focus:border-signal";

export default function DesignWorkspace({ slug, name, config, initial, userId, widthMm, heightMm }: Props) {
  const safeMm = config.print.safe_mm;
  const [input, setInput] = useState(initial);
  const [mode, setMode] = useState<"design" | "upload">("design");
  const [scene, setScene] = useState<Scene>(() => templateScene(slug, widthMm, heightMm, safeMm));
  const [upload, setUpload] = useState<{ path: string; name: string } | null>(null);
  const [csv, setCsv] = useState<{ text: string; rows: Record<string, string>[]; columns: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const price = useMemo(() => calculatePrice(config, input), [config, input]);
  const ready = price.ok && (mode === "design" ? scene.objects.length > 0 : !!upload);

  async function onCsv(file: File) {
    const text = await file.text();
    const p = Papa.parse<Record<string, string>>(text.trim(), { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() });
    if (!p.data.length) return setError("That CSV has no data rows.");
    setError(""); setCsv({ text, rows: p.data, columns: p.meta.fields ?? [] });
  }

  async function onUpload(file: File) {
    setError("");
    if (!/\.(pdf|svg|ai|png)$/i.test(file.name)) return setError("Upload a PDF, SVG, AI or PNG file.");
    if (file.size > 25 * 1024 * 1024) return setError("Files can be up to 25 MB.");
    setBusy(true);
    const path = `${userId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]+/g, "_")}`;
    const { error } = await supabaseBrowser().storage.from("artwork").upload(path, file);
    setBusy(false);
    if (error) return setError(error.message);
    setUpload({ path, name: file.name });
  }

  async function checkout() {
    setBusy(true); setError("");
    const res = await fetch("/api/checkout", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug, input, csv: csv?.text, ...(mode === "design" ? { scene } : { upload }) }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.url) { setError(json.error ?? "Something went wrong. Try again."); setBusy(false); return; }
    window.location.href = json.url;
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div>
        <div role="tablist" className="mb-5 flex gap-2">
          {(["design", "upload"] as const).map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
              className={`border px-4 py-2 text-sm font-semibold ${mode === m ? "border-signal bg-signal-tint" : "border-line hover:border-ink"}`}>
              {m === "design" ? "Design online" : "Upload finished artwork"}
            </button>
          ))}
        </div>

        {mode === "design" ? (
          <Designer scene={scene} onChange={setScene} safeMm={safeMm} row={csv?.rows[0]} />
        ) : (
          <div className="border border-line bg-surface p-6">
            <label htmlFor="art" className="mb-2 block text-sm font-semibold">Artwork file (PDF, SVG, AI or PNG, up to 25 MB)</label>
            <input id="art" type="file" accept=".pdf,.svg,.ai,.png" onChange={(e) => e.target.files?.[0] && onUpload(e.target.files[0])} />
            {upload && <p className="mt-3 text-sm font-medium text-signal">Uploaded: {upload.name}</p>}
            <p className="mt-3 max-w-md text-sm text-muted">You will get a proof to approve before anything is printed. Make sure your file includes {config.print.bleed_mm} mm bleed.</p>
          </div>
        )}

        {config.variable_data && mode === "design" && (
          <div className="mt-6 border border-line bg-surface p-5">
            <h2 className="font-display text-lg font-extrabold">Merge from a spreadsheet</h2>
            <p className="mt-1 max-w-lg text-sm text-muted">Upload a CSV with a header row. Each row becomes its own artwork file. Use column names as placeholders in your text, like {"{{name}}"}.</p>
            <input aria-label="CSV file" type="file" accept=".csv,text/csv" className="mt-3 text-sm" onChange={(e) => e.target.files?.[0] && onCsv(e.target.files[0])} />
            {csv && (
              <div className="mt-3 text-sm">
                <p><b>{csv.rows.length}</b> rows. Columns: {csv.columns.map((c) => <code key={c} className="mx-0.5 bg-signal-tint px-1">{`{{${c}}}`}</code>)}</p>
                {csv.rows.length !== input.quantity && (
                  <p className="mt-2">Your quantity is {input.quantity}, but the CSV has {csv.rows.length} rows.{" "}
                    <button type="button" className="font-semibold text-signal underline" onClick={() => setInput({ ...input, quantity: csv.rows.length })}>Use {csv.rows.length} as the quantity</button>
                  </p>
                )}
                <p className="mt-1 text-muted">The preview shows row 1.</p>
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="h-fit space-y-4 border border-ink bg-surface p-6" aria-label="Order summary">
        <h2 className="font-display text-xl font-extrabold">{name}</h2>
        <div>
          <label htmlFor="q" className="mb-1.5 block text-sm font-semibold">Quantity</label>
          <input id="q" type="number" className={field} value={Number.isNaN(input.quantity) ? "" : input.quantity} onChange={(e) => setInput({ ...input, quantity: e.target.valueAsNumber })} />
        </div>
        {price.ok ? (
          <div aria-live="polite">
            <p className="font-display text-3xl font-extrabold">{formatGBP(price.totalPence)}</p>
            <p className="text-sm text-muted">inc VAT, {formatGBP(price.totalPence / price.quantity)} each{price.discountPct > 0 && ` (${price.discountPct}% volume discount)`}</p>
          </div>
        ) : <p className="text-sm font-medium text-red-700">{price.error}</p>}
        {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
        <button disabled={!ready || busy} onClick={checkout} className="w-full bg-signal px-5 py-3.5 font-semibold text-white hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-40">
          {busy ? "Please wait" : "Pay and get your proof"}
        </button>
        <p className="text-xs text-muted">Nothing prints until you approve the proof.</p>
      </aside>
    </div>
  );
}
