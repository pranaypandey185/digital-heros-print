import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { formatGBP } from "@/lib/pricing";
import { getRole, getUser } from "@/lib/server/auth";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Invoice / receipt PDF for a paid order. Owner or admin only. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return new NextResponse("Sign in", { status: 401 });
  const { id } = await params;
  const { data: o } = await supabaseAdmin().from("orders")
    .select("*, products(name), profiles(email,full_name)").eq("id", id).single();
  if (!o || !o.paid_at) return new NextResponse("Not found", { status: 404 });
  if (o.user_id !== user.id && (await getRole(user.id)) !== "admin") return new NextResponse("Not found", { status: 404 });

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const text = (t: string, x: number, y: number, size = 10, b = false) => page.drawText(t, { x, y, size, font: b ? bold : font, color: rgb(0.08, 0.09, 0.1) });
  const right = (t: string, x: number, y: number, size = 10, b = false) => text(t, x - (b ? bold : font).widthOfTextAtSize(t, size), y, size, b);

  const profile = o.profiles as { email: string; full_name: string | null };
  const product = o.products as { name: string };
  text("Digital Heroes Print", 50, 780, 20, true);
  text("Invoice / receipt", 50, 758, 11);
  right(`INV-${o.order_no}`, 545, 780, 14, true);
  right(`Date: ${new Date(o.paid_at).toLocaleDateString("en-GB")}`, 545, 760);
  text("Billed to", 50, 710, 9); text(profile.full_name || profile.email, 50, 696, 11, true); text(profile.email, 50, 682);

  let y = 630;
  text("Description", 50, y, 9, true); right("Qty", 380, y, 9, true); right("Unit (ex VAT)", 470, y, 9, true); right("Amount", 545, y, 9, true);
  page.drawLine({ start: { x: 50, y: y - 6 }, end: { x: 545, y: y - 6 }, thickness: 0.7, color: rgb(0.1, 0.1, 0.1) });
  y -= 26;
  const lineNet = o.subtotal_pence - o.setup_fee_pence;
  text(product.name, 50, y); right(String(o.quantity), 380, y);
  right(formatGBP(lineNet / o.quantity), 470, y); right(formatGBP(lineNet), 545, y);
  if (o.setup_fee_pence) { y -= 18; text("One-off setup", 50, y); right("1", 380, y); right(formatGBP(o.setup_fee_pence), 470, y); right(formatGBP(o.setup_fee_pence), 545, y); }
  y -= 34;
  right("Subtotal", 470, y); right(formatGBP(o.subtotal_pence), 545, y);
  y -= 16; right("VAT", 470, y); right(formatGBP(o.vat_pence), 545, y);
  y -= 22; right("Total paid", 470, y, 12, true); right(formatGBP(o.total_pence), 545, y, 12, true);
  text(`Order #${o.order_no}. Paid by card via Stripe.`, 50, 90, 9);

  return new NextResponse(Buffer.from(await pdf.save()), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="invoice-${o.order_no}.pdf"` },
  });
}
