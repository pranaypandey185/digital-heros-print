import { NextResponse } from "next/server";
import Papa from "papaparse";
import { getRole, getUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Paid orders in Xero's sales-invoice import shape. */
export async function GET() {
  const user = await getUser();
  if (!user || (await getRole(user.id)) !== "admin") return new NextResponse("Forbidden", { status: 403 });
  const { data } = await supabaseAdmin().from("orders").select("*, products(name), profiles(email,full_name)")
    .not("paid_at", "is", null).order("order_no");
  const d = (iso: string) => new Date(iso).toLocaleDateString("en-GB");
  const rows: Record<string, string | number>[] = [];
  for (const o of data ?? []) {
    const common = {
      "*ContactName": o.profiles.full_name || o.profiles.email, EmailAddress: o.profiles.email, "*InvoiceNumber": `INV-${o.order_no}`,
      "*InvoiceDate": d(o.paid_at), "*DueDate": d(o.paid_at), "*AccountCode": 200, "*TaxType": "20% (VAT on Income)", Currency: o.currency,
    };
    const net = o.subtotal_pence - o.setup_fee_pence;
    rows.push({ ...common, "*Description": `${o.products.name} x ${o.quantity}`, "*Quantity": o.quantity, "*UnitAmount": (net / o.quantity / 100).toFixed(4) });
    if (o.setup_fee_pence) rows.push({ ...common, "*Description": "One-off setup", "*Quantity": 1, "*UnitAmount": (o.setup_fee_pence / 100).toFixed(2) });
  }
  return new NextResponse(Papa.unparse(rows), {
    headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="orders-xero.csv"' },
  });
}
