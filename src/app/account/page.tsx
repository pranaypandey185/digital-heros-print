import Link from "next/link";
import { formatGBP } from "@/lib/pricing";
import { requireUser } from "@/lib/server/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { StatusBadge } from "@/components/StatusBadge";
import ReorderButton from "@/components/ReorderButton";
import ProfileForm from "@/components/ProfileForm";
import type { OrderStatus } from "@/lib/types";

export const dynamic = "force-dynamic";
const h2 = "mb-3 font-display text-xl font-extrabold";
const th = "py-2 pr-4 text-left text-sm font-semibold";

export default async function Account() {
  const user = await requireUser("/account");
  const db = await supabaseServer(); // RLS applies: only this customer's rows come back
  const [{ data: profile }, { data: orders }, { data: designs }, { data: proofs }] = await Promise.all([
    db.from("profiles").select("*").eq("id", user.id).single(),
    db.from("orders").select("*, products(name)").order("created_at", { ascending: false }),
    db.from("designs").select("*, products(name)").eq("approved", true).order("created_at", { ascending: false }),
    db.from("proofs").select("id, version, status, order_id").order("version", { ascending: false }),
  ]);
  const paid = (orders ?? []).filter((o) => o.paid_at);
  const approvedOrders = new Set((proofs ?? []).filter((p) => p.status === "approved").map((p) => p.order_id));
  const orderNo = new Map((orders ?? []).map((o) => [o.id, o.order_no]));
  const active = (orders ?? []).filter((o) => o.status === "proof" || o.status === "artwork").map((o) => ({ order: o, latest: (proofs ?? []).find((p) => p.order_id === o.id) })).filter((x) => x.latest);
  const latestOrderForDesign = new Map<string, any>();
  for (const o of [...paid].reverse()) if (o.design_id && approvedOrders.has(o.id)) latestOrderForDesign.set(o.design_id, o);

  return (
    <div className="space-y-12">
      <section>
        <h1 className="font-display text-3xl font-extrabold tracking-tight">Your account</h1>
        <div className="mt-5 grid gap-6 border border-line bg-surface p-6 sm:grid-cols-[1fr_auto]">
          <div>
            <p className="font-semibold">{profile?.full_name || "No name set"}</p>
            <p className="text-muted">{user.email}</p>
            <p className="mt-2 text-sm text-muted">Member since {new Date(profile?.created_at ?? user.created_at).toLocaleDateString("en-GB")}, {paid.length} paid {paid.length === 1 ? "order" : "orders"}</p>
          </div>
          <ProfileForm userId={user.id} name={profile?.full_name ?? ""} />
        </div>
      </section>

      <section>
        <h2 className={h2}>Proofs waiting for you</h2>
        {active.length ? (
          <ul className="space-y-2">
            {active.map(({ order, latest }) => (
              <li key={order.id} className="flex flex-wrap items-center justify-between gap-3 border border-line bg-surface px-4 py-3">
                <span>Order #{order.order_no}, {(order.products as any).name}: proof v{latest!.version} <span className="text-muted">({latest!.status.replace("_", " ")})</span></span>
                <Link href={`/account/orders/${order.id}`} className="font-semibold text-signal hover:underline">{latest!.status === "pending" ? "Review proof" : "View"}</Link>
              </li>
            ))}
          </ul>
        ) : <p className="text-muted">Nothing to approve right now.</p>}
      </section>

      <section>
        <h2 className={h2}>Order history</h2>
        {orders?.length ? (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px]">
            <thead><tr className="border-b border-ink"><th className={th}>Order</th><th className={th}>Product</th><th className={th}>Qty</th><th className={th}>Total</th><th className={th}>Status</th><th className={th}></th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className="border-b border-line align-top">
                  <td className="py-3 pr-4 font-semibold"><Link className="hover:text-signal" href={`/account/orders/${o.id}`}>#{o.order_no}</Link><div className="text-xs font-normal text-muted">{new Date(o.created_at).toLocaleDateString("en-GB")}</div></td>
                  <td className="py-3 pr-4">{(o.products as any).name}</td>
                  <td className="py-3 pr-4">{o.quantity}</td>
                  <td className="py-3 pr-4">{formatGBP(o.total_pence)}</td>
                  <td className="py-3 pr-4"><StatusBadge status={o.status as OrderStatus} /></td>
                  <td className="space-x-4 py-3 text-sm">
                    {o.paid_at && <a className="font-semibold text-signal hover:underline" href={`/api/orders/${o.id}/invoice`}>Invoice</a>}
                    {o.paid_at && approvedOrders.has(o.id) && <ReorderButton orderId={o.id} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        ) : <p className="text-muted">No orders yet. <Link className="text-signal underline" href="/">Pick a product</Link> to start.</p>}
      </section>

      <section>
        <h2 className={h2}>Saved designs</h2>
        {designs?.length ? (
          <ul className="grid gap-3 sm:grid-cols-2">
            {designs.map((d) => {
              const o = (d.options ?? {}) as any;
              const last = latestOrderForDesign.get(d.id);
              return (
                <li key={d.id} className="border border-line bg-surface p-4">
                  <p className="font-semibold">{(d.products as any).name}</p>
                  <p className="text-sm text-muted">{o.sizeId ? `Size ${o.sizeId}` : o.widthMm ? `${o.widthMm} × ${o.heightMm} mm` : ""}{o.materialId ? `, ${o.materialId}` : ""}{o.quantity ? `, ${o.quantity} units` : ""}</p>
                  <p className="mt-1 text-xs text-muted">Approved, saved {new Date(d.created_at).toLocaleDateString("en-GB")}{last && `, last used on order #${orderNo.get(last.id)}`}</p>
                  {last && <div className="mt-2 text-sm"><ReorderButton orderId={last.id} /></div>}
                </li>
              );
            })}
          </ul>
        ) : <p className="text-muted">Approved artwork is saved here for fast reordering.</p>}
      </section>
    </div>
  );
}
