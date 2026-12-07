import { STATUSES, STATUS_LABEL, type OrderStatus } from "@/lib/types";

export function StatusBadge({ status }: { status: OrderStatus }) {
  const done = status === "completed";
  return <span className={`inline-block px-2 py-0.5 text-xs font-semibold ${done ? "bg-ink text-surface" : "bg-signal-tint text-signal-dark"}`}>{STATUS_LABEL[status]}</span>;
}

export function Pipeline({ status }: { status: OrderStatus }) {
  const at = STATUSES.indexOf(status);
  return (
    <ol className="flex flex-wrap gap-1.5 text-sm" aria-label="Order progress">
      {STATUSES.map((s, i) => (
        <li key={s} aria-current={i === at ? "step" : undefined}
          className={`border px-2.5 py-1 ${i === at ? "border-signal bg-signal font-semibold text-white" : i < at ? "border-line bg-signal-tint" : "border-line text-muted"}`}>
          {STATUS_LABEL[s]}
        </li>
      ))}
    </ol>
  );
}
