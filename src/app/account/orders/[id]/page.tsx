import Link from "next/link";
import { notFound } from "next/navigation";
import { formatGBP } from "@/lib/pricing";
import { requireUser } from "@/lib/server/auth";
import { finalizePaidOrder, extOf } from "@/lib/server/orders";
import { getStripe } from "@/lib/server/stripe";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { Pipeline } from "@/components/StatusBadge";
import ProofActions from "@/components/ProofActions";
import type { OrderStatus } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ session_id?: string; cancelled?: string }> }) {
  const { id } = await params;
  const { session_id, cancelled } = await searchParams;
  const user = await requireUser(`/account/orders/${id}`);
  const db = await supabaseServer(); // RLS: returns nothing if this is not the customer's order

  let { data: order } = await db.from("orders").select("*, products(name)").eq("id", id).maybeSingle();
  if (!order) notFound();

  // Webhook may not have landed yet (or is not configured locally): confirm payment directly with Stripe.
  if (!order.paid_at && session_id && order.stripe_session_id === session_id) {
    try {
      const s = await getStripe().checkout.sessions.retrieve(session_id);
      if (s.payment_status === "paid" && s.metadata?.order_id === order.id) {
        await finalizePaidOrder(order.id, typeof s.payment_intent === "string" ? s.payment_intent : null);
        ({ data: order } = await db.from("orders").select("*, products(name)").eq("id", id).maybeSingle());
      }
    } catch (e) { console.error("confirm", e); }
  }
  if (!order) notFound();

  const { data: proofs } = await db.from("proofs").select("*").eq("order_id", id).order("version", { ascending: false });
  const latest = proofs?.[0];
  let proofUrl: string | null = null;
  if (latest) proofUrl = (await supabaseAdmin().storage.from("proofs").createSignedUrl(latest.file_path, 900)).data?.signedUrl ?? null;
  const isImg = latest && ["png", "jpg", "jpeg", "svg", "webp"].includes(extOf(latest.file_path));
  const status = order.status as OrderStatus;

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <Link href="/account" className="text-sm font-medium text-signal hover:underline">Your account</Link>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Order #{order.order_no}</h1>
        <p className="text-muted">{(order.products as any).name}, {order.quantity} units, {formatGBP(order.total_pence)} inc VAT</p>
      </div>

      {cancelled && !order.paid_at && <p className="border-l-2 border-amber-600 bg-amber-50 px-4 py-3 text-sm">Payment was cancelled. Your design is saved, but this order is not placed yet. Start again from the product page.</p>}
      {!order.paid_at && !cancelled && <p className="border-l-2 border-signal bg-signal-tint px-4 py-3 text-sm">We are confirming your payment. Refresh in a few seconds.</p>}

      <Pipeline status={status} />

      {order.paid_at && <p><a className="font-semibold text-signal hover:underline" href={`/api/orders/${order.id}/invoice`}>Download invoice (PDF)</a></p>}

      {latest ? (
        <section className="space-y-4">
          <h2 className="font-display text-xl font-extrabold">Proof v{latest.version}</h2>
          {proofUrl && (isImg
            ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={proofUrl} alt={`Proof version ${latest.version}`} className="max-h-[480px] max-w-full border border-line bg-white" />
            : <a className="inline-block border border-ink px-4 py-2 font-semibold hover:bg-signal-tint" href={proofUrl} target="_blank" rel="noreferrer">Open proof file</a>)}
          {latest.status === "pending" && <ProofActions proofId={latest.id} version={latest.version} />}
          {latest.status === "changes_requested" && <p className="text-sm">You asked for changes: <i>{latest.change_note}</i>. We will upload a new proof and email you.</p>}
          {latest.status === "approved" && <p className="text-sm font-medium text-signal">Approved on {new Date(latest.approved_at).toLocaleDateString("en-GB")}. Your order is in production.</p>}
        </section>
      ) : order.paid_at ? <p className="text-muted">Your proof is being prepared.</p> : null}

      {proofs && proofs.length > 0 && (
        <section>
          <h2 className="mb-2 font-display text-lg font-extrabold">Proof history</h2>
          <ul className="divide-y divide-line border-y border-line text-sm">
            {proofs.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span><b>v{p.version}</b>, {p.status.replace("_", " ")}{p.change_note && `: ${p.change_note}`}</span>
                <span className="text-muted">{new Date(p.approved_at ?? p.created_at).toLocaleString("en-GB")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
