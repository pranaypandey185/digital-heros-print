import Link from "next/link";
import { requireAdmin } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const link = "border-b-2 border-transparent py-2 hover:border-signal";
  return (
    <div>
      <nav className="mb-8 flex flex-wrap gap-6 border-b border-line text-sm font-semibold" aria-label="Admin">
        <Link className={link} href="/admin">Reports</Link>
        <Link className={link} href="/admin/orders">Jobs</Link>
        <Link className={link} href="/admin/orders?status=completed">Archive</Link>
        <Link className={link} href="/admin/users">Users</Link>
        <Link className={link} href="/admin/products">Products</Link>
        <a className={link} href="/api/admin/export">Xero export (CSV)</a>
      </nav>
      {children}
    </div>
  );
}
