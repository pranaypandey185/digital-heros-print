import { formatGBP } from "@/lib/pricing";
import { supabaseAdmin } from "@/lib/supabase/server";
import { STATUSES, STATUS_LABEL } from "@/lib/types";

export default async function Reports() {
  const { data } = await supabaseAdmin().from("orders").select("status,total_pence,subtotal_pence,paid_at,quantity,products(name,divisions(name))");
  const orders = data ?? [];
  const paid = orders.filter((o) => o.paid_at);
  const revenue = paid.reduce((a, o) => a + o.total_pence, 0);
  const net = paid.reduce((a, o) => a + o.subtotal_pence, 0);
  const byDiv = new Map<string, { orders: number; units: number; revenue: number }>();
  for (const o of paid) {
    const name = (o.products as any)?.divisions?.name ?? "Other";
    const r = byDiv.get(name) ?? { orders: 0, units: 0, revenue: 0 };
    r.orders++; r.units += o.quantity; r.revenue += o.total_pence; byDiv.set(name, r);
  }
  const maxRev = Math.max(1, ...[...byDiv.values()].map((v) => v.revenue));
  const stat = (label: string, v: string) => <div className="border border-line bg-surface p-5"><p className="font-display text-3xl font-extrabold">{v}</p><p className="text-sm text-muted">{label}</p></div>;

  return (
    <div className="space-y-10">
      <h1 className="font-display text-3xl font-extrabold tracking-tight">Reports</h1>
      <div className="grid gap-4 sm:grid-cols-3">
        {stat("Paid orders", String(paid.length))}
        {stat("Revenue inc VAT", formatGBP(revenue))}
        {stat("Revenue ex VAT", formatGBP(net))}
      </div>
      <section>
        <h2 className="mb-3 font-display text-xl font-extrabold">Throughput by product family</h2>
        {byDiv.size ? (
          <ul className="space-y-3">
            {[...byDiv.entries()].map(([name, v]) => (
              <li key={name}>
                <div className="flex justify-between text-sm"><span className="font-semibold">{name}</span><span className="text-muted">{v.orders} orders, {v.units} units, {formatGBP(v.revenue)}</span></div>
                <div className="mt-1 h-2 bg-line"><div className="h-2 bg-signal" style={{ width: `${(v.revenue / maxRev) * 100}%` }} /></div>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted">No paid orders yet.</p>}
      </section>
      <section>
        <h2 className="mb-3 font-display text-xl font-extrabold">Jobs by stage</h2>
        <div className="flex flex-wrap gap-3">
          {STATUSES.map((s) => <div key={s} className="min-w-28 border border-line bg-surface px-4 py-3"><p className="font-display text-2xl font-extrabold">{orders.filter((o) => o.status === s).length}</p><p className="text-sm text-muted">{STATUS_LABEL[s]}</p></div>)}
        </div>
      </section>
    </div>
  );
}
