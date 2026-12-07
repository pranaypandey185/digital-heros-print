"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { calculatePrice, defaultInput, formatGBP, type PriceInput, type ProductConfig } from "@/lib/pricing";

const field = "w-full border border-line bg-surface px-3 py-2.5 text-base focus:border-signal";
const label = "mb-1.5 block text-sm font-semibold";

export default function Calculator({ config, slug }: { config: ProductConfig; slug: string }) {
  const router = useRouter();
  const [input, setInput] = useState<PriceInput>(() => defaultInput(config));
  const set = (patch: Partial<PriceInput>) => setInput((prev) => ({ ...prev, ...patch }));
  const result = useMemo(() => calculatePrice(config, input), [config, input]);

  return (
    <aside className="h-fit border border-ink bg-surface p-6" aria-label="Price calculator">
      <div className="space-y-5">
        {config.sizing.mode === "fixed" ? (
          <div>
            <label className={label} htmlFor="size">Size</label>
            <select id="size" className={field} value={input.sizeId} onChange={(e) => set({ sizeId: e.target.value })}>
              {config.sizing.options.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="w">Width (mm)</label>
              <input id="w" type="number" inputMode="numeric" className={field} value={input.widthMm ?? ""}
                min={config.sizing.min_mm} max={config.sizing.max_mm} onChange={(e) => set({ widthMm: e.target.valueAsNumber })} />
            </div>
            <div>
              <label className={label} htmlFor="h">Height (mm)</label>
              <input id="h" type="number" inputMode="numeric" className={field} value={input.heightMm ?? ""}
                min={config.sizing.min_mm} max={config.sizing.max_mm} onChange={(e) => set({ heightMm: e.target.valueAsNumber })} />
            </div>
          </div>
        )}

        <div>
          <label className={label} htmlFor="material">Material</label>
          <select id="material" className={field} value={input.materialId} onChange={(e) => set({ materialId: e.target.value })}>
            {config.materials.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </div>

        {config.options.map((o) => (
          <div key={o.id}>
            <label className={label} htmlFor={o.id}>{o.label}</label>
            <select id={o.id} className={field} value={input.optionChoices[o.id]}
              onChange={(e) => set({ optionChoices: { ...input.optionChoices, [o.id]: e.target.value } })}>
              {o.choices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div>
        ))}

        <div>
          <label className={label} htmlFor="qty">Quantity</label>
          <input id="qty" type="number" inputMode="numeric" className={field} value={Number.isNaN(input.quantity) ? "" : input.quantity}
            onChange={(e) => set({ quantity: e.target.valueAsNumber })} />
          <div className="mt-2 flex flex-wrap gap-2">
            {config.quantity_presets.map((q) => (
              <button key={q} type="button" onClick={() => set({ quantity: q })}
                className={`border px-3 py-1 text-sm ${input.quantity === q ? "border-signal bg-signal-tint font-semibold" : "border-line hover:border-ink"}`}>
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-6 border-t border-ink pt-5" aria-live="polite">
        {result.ok ? (
          <>
            <p className="price-num font-display text-4xl font-extrabold">{formatGBP(result.totalPence)}</p>
            <p className="text-sm text-muted">
              inc VAT · {formatGBP(result.totalPence / result.quantity)} each
              {result.discountPct > 0 && <span className="font-semibold text-signal"> · {result.discountPct}% volume discount</span>}
            </p>
            <dl className="price-num mt-4 space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Subtotal</dt><dd>{formatGBP(result.subtotalPence)}</dd></div>
              {result.setupFeePence > 0 && <div className="flex justify-between"><dt className="text-muted">Includes one-off setup</dt><dd>{formatGBP(result.setupFeePence)}</dd></div>}
              <div className="flex justify-between"><dt className="text-muted">VAT ({Math.round(config.vat_rate * 100)}%)</dt><dd>{formatGBP(result.vatPence)}</dd></div>
            </dl>
            {result.nextTier && (
              <p className="mt-4 bg-signal-tint px-3 py-2 text-sm">
                Order {result.nextTier.min_qty} or more and save {result.nextTier.pct}%.
              </p>
            )}
          </>
        ) : (
          <p className="text-sm font-medium text-red-700">{result.error}</p>
        )}
        <button type="button" disabled={!result.ok} onClick={() => router.push(`/design/${slug}?q=${encodeURIComponent(JSON.stringify(input))}`)}
          className="mt-5 w-full bg-signal px-5 py-3.5 font-semibold text-white transition-colors hover:bg-signal-dark disabled:cursor-not-allowed disabled:opacity-40">
          Continue to artwork
        </button>
      </div>
    </aside>
  );
}
