import { supabaseAdmin } from "@/lib/supabase/server";
import { saveProductConfig, toggleProduct } from "../actions";

export default async function Products() {
  const { data } = await supabaseAdmin().from("products").select("id,slug,name,active,config,divisions(name)").order("name");
  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Products</h1>
      <p className="max-w-xl text-muted">Each product is one record. Sizes, materials, options, discount tiers and print specs live in its config, so the range grows without extra SKUs.</p>
      {data?.map((p: any) => (
        <details key={p.id} className="border border-line bg-surface">
          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 font-semibold">
            <span>{p.name} <span className="font-normal text-muted">({p.divisions?.name})</span></span>
            <span className={`text-sm ${p.active ? "text-signal" : "text-muted"}`}>{p.active ? "Live" : "Hidden"}</span>
          </summary>
          <div className="space-y-3 border-t border-line p-4">
            <form action={toggleProduct}><input type="hidden" name="productId" value={p.id} /><input type="hidden" name="active" value={String(!p.active)} />
              <button className="border border-ink px-3 py-1.5 text-sm font-semibold hover:bg-signal-tint">{p.active ? "Hide from store" : "Show in store"}</button></form>
            <form action={saveProductConfig} className="space-y-2">
              <input type="hidden" name="productId" value={p.id} />
              <label htmlFor={`c-${p.id}`} className="block text-sm font-semibold">Config (JSON)</label>
              <textarea id={`c-${p.id}`} name="config" rows={14} defaultValue={JSON.stringify(p.config, null, 2)} className="w-full border border-line bg-white p-3 font-mono text-xs" />
              <button className="bg-signal px-4 py-2 text-sm font-semibold text-white hover:bg-signal-dark">Save config</button>
            </form>
          </div>
        </details>
      ))}
    </div>
  );
}
