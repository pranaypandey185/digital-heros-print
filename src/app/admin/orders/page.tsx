import Link from "next/link";
import { formatGBP } from "@/lib/pricing";
import { supabaseAdmin } from "@/lib/supabase/server";
import { StatusBadge } from "@/components/StatusBadge";
import { STATUSES, STATUS_LABEL, type OrderStatus } from "@/lib/types";

type SP = { q?: string; status?: string; division?: string; from?: string; to?: string };
const field = "border border-line bg-surface px-3 py-2 text-sm";

export default async function Jobs({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const db = supabaseAdmin();
  let query = db.from("orders").select("*, products(name,divisions(slug,name)), profiles(email,full_name)").order("created_at", { ascending: false }).limit(500);
  if (sp.status && STATUSES.includes(sp.status as OrderStatus)) query = query.eq("status", sp.status);
  if (sp.from) query = query.gte("created_at", sp.from);
  if (sp.to) query = query.lte("created_at", `${sp.to}T23:59:59`);
  const [{ data }, { data: divs }] = await Promise.all([query, db.from("divisions").select("slug,name").order("sort")]);

  const q = sp.q?.trim().toLowerCase();
  const rows = (data ?? []).filter((o: any) =>
    (!sp.division || o.products?.divisions?.slug === sp.division) &&
    (!q || String(o.order_no) === q.replace("#", "") || o.profiles.email.toLowerCase().includes(q) || (o.profiles.full_name ?? "").toLowerCase().includes(q)));

  const ids = rows.map((o: any) => o.id);
  const [{ data: ap }, { data: pf }] = ids.length
    ? await Promise.all([db.from("proofs").select("order_id").eq("status", "approved").in("order_id", ids), db.from("print_files").select("order_id").in("order_id", ids)])
    : [{ data: [] }, { data: [] }];
  const approved = new Set((ap ?? []).map((p) => p.order_id));
  const withFiles = new Set((pf ?? []).map((p) => p.order_id));

  return (
    <div>
      <h1 className="font-display text-3xl font-extrabold tracking-tight">{sp.status === "completed" ? "Archive" : "Jobs"}</h1>
      <form className="my-5 flex flex-wrap items-end gap-3" role="search">
        <div><label className="mb-1 block text-xs font-semibold" htmlFor="q">Customer or order no.</label><input id="q" name="q" defaultValue={sp.q} className={field} /></div>
        <div><label className="mb-1 block text-xs font-semibold" htmlFor="s">Status</label>
          <select id="s" name="status" defaultValue={sp.status ?? ""} className={field}><option value="">All</option>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select></div>
        <div><label className="mb-1 block text-xs font-semibold" htmlFor="d">Product type</label>
          <select id="d" name="division" defaultValue={sp.division ?? ""} className={field}><option value="">All</option>{(divs ?? []).map((d) => <option key={d.slug} value={d.slug}>{d.name}</option>)}</select></div>
        <div><label className="mb-1 block text-xs font-semibold" htmlFor="f">From</label><input id="f" type="date" name="from" defaultValue={sp.from} className={field} /></div>
        <div><label className="mb-1 block text-xs font-semibold" htmlFor="t">To</label><input id="t" type="date" name="to" defaultValue={sp.to} className={field} /></div>
        <button className="bg-signal px-4 py-2 text-sm font-semibold text-white hover:bg-signal-dark">Search</button>
      </form>
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm">
        <thead><tr className="border-b border-ink text-left"><th className="py-2 pr-3">Order</th><th className="pr-3">Customer</th><th className="pr-3">Product</th><th className="pr-3">Qty</th><th className="pr-3">Total</th><th className="pr-3">Status</th><th>Files</th></tr></thead>
        <tbody>
          {rows.map((o: any) => (
            <tr key={o.id} className="border-b border-line">
              <td className="py-3 pr-3 font-semibold"><Link className="text-signal hover:underline" href={`/admin/orders/${o.id}`}>#{o.order_no}</Link><div className="text-xs font-normal text-muted">{new Date(o.created_at).toLocaleDateString("en-GB")}</div></td>
              <td className="pr-3">{o.profiles.full_name || o.profiles.email}</td>
              <td className="pr-3">{o.products.name}</td>
              <td className="pr-3">{o.quantity}</td>
              <td className="pr-3">{formatGBP(o.total_pence)}</td>
              <td className="pr-3"><StatusBadge status={o.status} /></td>
              <td>{withFiles.has(o.id) ? <span className="font-semibold text-signal">Ready</span> : approved.has(o.id) ? <span>Generating</span> : <span className="text-muted">Locked</span>}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan={7} className="py-6 text-muted">No jobs match.</td></tr>}
        </tbody>
      </table></div>
    </div>
  );
}
