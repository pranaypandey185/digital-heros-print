import Link from "next/link";
import { notFound } from "next/navigation";
import { formatGBP } from "@/lib/pricing";
import { supabaseAdmin } from "@/lib/supabase/server";
import { Pipeline } from "@/components/StatusBadge";
import { extOf } from "@/lib/server/orders";
import { STATUSES, STATUS_LABEL, type OrderStatus } from "@/lib/types";
import { regenerateFiles, setStatus, uploadRevisedProof } from "../../actions";

export default async function AdminOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = supabaseAdmin();
  const { data: o } = await db.from("orders").select("*, products(name,slug), profiles(email,full_name)").eq("id", id).single();
  if (!o) notFound();
  const [{ data: proofs }, { data: files }, { data: unlocked }] = await Promise.all([
    db.from("proofs").select("*, approver:profiles!proofs_approved_by_fkey(email)").eq("order_id", id).order("version", { ascending: false }),
    db.from("print_files").select("*").eq("order_id", id).order("created_at"),
    db.rpc("order_files_unlocked", { p_order: id }),
  ]);
  const latest = proofs?.[0];
  const url = latest ? (await db.storage.from("proofs").createSignedUrl(latest.file_path, 900)).data?.signedUrl : null;
  const status = o.status as OrderStatus;
  const next = STATUSES[STATUSES.indexOf(status) + 1];
  const opts = o.options as any;
  const btn = "border border-ink px-4 py-2 text-sm font-semibold hover:bg-signal-tint";

  return (
    <div className="max-w-4xl space-y-8">
      <div>
        <Link href="/admin/orders" className="text-sm font-medium text-signal hover:underline">All jobs</Link>
        <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight">Order #{o.order_no}</h1>
        <p className="text-muted">{o.profiles.full_name || o.profiles.email} ({o.profiles.email})</p>
      </div>
      <Pipeline status={status} />

      <section className="grid gap-6 sm:grid-cols-2">
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Product</dt><dd>{o.products.name}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Quantity</dt><dd>{o.quantity}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Size</dt><dd>{opts.sizeId ?? `${opts.widthMm} × ${opts.heightMm} mm`}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Material</dt><dd>{opts.materialId}</dd></div>
          {Object.entries(opts.optionChoices ?? {}).map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd>{String(v)}</dd></div>)}
          <div className="flex justify-between"><dt className="text-muted">Variable data (CSV)</dt><dd>{o.csv_path ? "Yes" : "No"}</dd></div>
          <div className="flex justify-between border-t border-line pt-1"><dt className="text-muted">Subtotal / VAT / Total</dt><dd>{formatGBP(o.subtotal_pence)} / {formatGBP(o.vat_pence)} / <b>{formatGBP(o.total_pence)}</b></dd></div>
          <div className="flex justify-between"><dt className="text-muted">Paid</dt><dd>{o.paid_at ? new Date(o.paid_at).toLocaleString("en-GB") : "Not yet"}</dd></div>
        </dl>
        <form action={setStatus} className="space-y-3">
          <input type="hidden" name="orderId" value={o.id} />
          <label htmlFor="st" className="block text-sm font-semibold">Pipeline stage</label>
          <div className="flex gap-2">
            <select id="st" name="status" defaultValue={status} className="border border-line bg-surface px-3 py-2 text-sm">{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
            <button className={btn}>Update</button>
          </div>
          {next && <button name="status" value={next} className="bg-signal px-4 py-2 text-sm font-semibold text-white hover:bg-signal-dark">Advance to {STATUS_LABEL[next]}</button>}
          <p className="text-xs text-muted">Production and Completed need an approved proof.</p>
        </form>
      </section>

      <section>
        <h2 className="mb-3 font-display text-xl font-extrabold">Production files {unlocked ? <span className="text-sm font-semibold text-signal">Unlocked</span> : <span className="text-sm font-semibold text-muted">Locked until proof approved</span>}</h2>
        {unlocked ? (
          <>
            <ul className="mb-3 divide-y divide-line border-y border-line text-sm">
              {files?.map((f) => <li key={f.id} className="flex justify-between py-2"><span>{f.path.split("/").pop()}</span><a className="font-semibold text-signal hover:underline" href={`/api/admin/files/${f.id}`}>Download</a></li>)}
              {!files?.length && <li className="py-2 text-muted">Files are still generating. Refresh in a moment, or generate them now.</li>}
            </ul>
            <form action={regenerateFiles}><input type="hidden" name="orderId" value={o.id} /><button className={btn}>{files?.length ? "Regenerate print files" : "Generate print files"}</button></form>
          </>
        ) : <p className="text-sm text-muted">The customer must approve a proof first.</p>}
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl font-extrabold">Proofs</h2>
        {url && (["png", "jpg", "jpeg", "svg", "webp"].includes(extOf(latest!.file_path))
          ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={url} alt={`Proof v${latest!.version}`} className="max-h-72 border border-line bg-white" />
          : <a className="font-semibold text-signal underline" href={url}>Open latest proof</a>)}
        <ul className="divide-y divide-line border-y border-line text-sm">
          {proofs?.map((p: any) => (
            <li key={p.id} className="py-2"><b>v{p.version}</b>, {p.status.replace("_", " ")}
              {p.status === "approved" && <> by {p.approver?.email ?? "customer"} on {new Date(p.approved_at).toLocaleString("en-GB")}</>}
              {p.change_note && <>: <i>{p.change_note}</i></>}</li>
          ))}
          {!proofs?.length && <li className="py-2 text-muted">No proofs yet.</li>}
        </ul>
        <form action={uploadRevisedProof} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="orderId" value={o.id} />
          <div><label htmlFor="pf" className="mb-1 block text-sm font-semibold">Upload a new proof version</label><input id="pf" name="file" type="file" accept=".png,.jpg,.jpeg,.pdf,.svg" required className="text-sm" /></div>
          <button className={btn}>Send to customer</button>
        </form>
      </section>
    </div>
  );
}
