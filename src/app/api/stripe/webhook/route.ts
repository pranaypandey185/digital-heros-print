import { NextRequest, NextResponse } from "next/server";
import { finalizePaidOrder } from "@/lib/server/orders";
import { getStripe } from "@/lib/server/stripe";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const sig = req.headers.get("stripe-signature");
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!sig || !secret) return NextResponse.json({ error: "Webhook not configured" }, { status: 400 });
  let event;
  try {
    event = getStripe().webhooks.constructEvent(await req.text(), sig, secret);
  } catch {
    return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  }
  if (event.type === "checkout.session.completed") {
    const s = event.data.object;
    if (s.payment_status === "paid" && s.metadata?.order_id) {
      await finalizePaidOrder(s.metadata.order_id, typeof s.payment_intent === "string" ? s.payment_intent : null);
    }
  }
  return NextResponse.json({ received: true });
}
