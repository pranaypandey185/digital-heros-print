// Loads divisions + products, plus demo users and demo orders.
// Run:  node --env-file=.env.local node_modules/.bin/tsx scripts/seed.ts
import { createClient } from "@supabase/supabase-js";
import { divisions, products } from "../src/data/products";
import { calculatePrice, defaultInput } from "../src/lib/pricing";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const DEMO = { admin: { email: "admin@demo.test", password: "Admin#12345", name: "Demo Admin" }, customer: { email: "customer@demo.test", password: "Customer#12345", name: "Demo Customer" } };

async function ensureUser(u: { email: string; password: string; name: string }) {
  const list = await db.auth.admin.listUsers({ perPage: 1000 });
  const found = list.data.users.find((x) => x.email === u.email);
  if (found) return found.id;
  const { data, error } = await db.auth.admin.createUser({ email: u.email, password: u.password, email_confirm: true, user_metadata: { full_name: u.name } });
  if (error) throw error;
  return data.user!.id;
}

async function main() {
  const { error: dErr } = await db.from("divisions").upsert(divisions, { onConflict: "slug" });
  if (dErr) throw dErr;
  const { data: divRows } = await db.from("divisions").select("id,slug");
  const idBySlug = Object.fromEntries((divRows ?? []).map((d) => [d.slug, d.id]));
  const { error: pErr } = await db.from("products").upsert(
    products.map((p) => ({ slug: p.slug, name: p.name, description: p.description, config: p.config, division_id: idBySlug[p.division] })), { onConflict: "slug" });
  if (pErr) throw pErr;
  console.log(`Seeded ${divisions.length} divisions, ${products.length} products.`);

  const adminId = await ensureUser(DEMO.admin);
  const custId = await ensureUser(DEMO.customer);
  await db.from("profiles").update({ role: "admin" }).eq("id", adminId);

  // demo orders so the dashboards and reports have data (no files attached)
  const { count } = await db.from("orders").select("id", { count: "exact", head: true }).eq("user_id", custId);
  if (!count) {
    const { data: prods } = await db.from("products").select("id,slug,config");
    const statuses = ["completed", "completed", "production", "order"] as const;
    for (const [i, status] of statuses.entries()) {
      const p = prods![i % prods!.length];
      const input = { ...defaultInput(p.config), quantity: p.config.quantity_presets[Math.min(i + 1, p.config.quantity_presets.length - 1)] };
      const price = calculatePrice(p.config, input);
      if (!price.ok) continue;
      await db.from("orders").insert({
        user_id: custId, product_id: p.id, status, options: input, quantity: price.quantity, unit_pence: price.unitPence,
        setup_fee_pence: price.setupFeePence, discount_pct: price.discountPct, subtotal_pence: price.subtotalPence, vat_pence: price.vatPence,
        total_pence: price.totalPence, paid_at: new Date(Date.now() - i * 864e5 * 3).toISOString(),
      });
    }
    console.log("Created demo orders.");
  }
  console.log(`\nDemo logins:\n  admin     ${DEMO.admin.email} / ${DEMO.admin.password}\n  customer  ${DEMO.customer.email} / ${DEMO.customer.password}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
