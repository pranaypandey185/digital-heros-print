import assert from "node:assert/strict";
import { calculatePrice, defaultInput } from "../src/lib/pricing";
import { products } from "../src/data/products";

const labels = products.find((p) => p.slug === "custom-labels")!.config;
const price = (qty: number, extra = {}) => calculatePrice(labels, { ...defaultInput(labels), quantity: qty, ...extra });

// 50x50mm gloss vinyl, no finish: (8 + 25*0.9) * 1 = 30.5p each
const a = price(50);
assert(a.ok); assert.equal(a.discountPct, 0); assert.equal(a.subtotalPence, 1525); assert.equal(a.vatPence, 305); assert.equal(a.totalPence, 1830);

// Volume discount kicks in at exactly 100 (10%)
const b = price(100);
assert(b.ok); assert.equal(b.discountPct, 10); assert.equal(b.subtotalPence, Math.round(30.5 * 0.9 * 100));
const justBelow = price(99); assert(justBelow.ok); assert.equal(justBelow.discountPct, 0);
assert.equal(price(1000).ok && (price(1000) as any).discountPct, 30);

// Next tier hint
assert(a.ok && a.nextTier?.min_qty === 100);

// Validation
assert.equal(price(5).ok, false);                       // below min
assert.equal(price(60000).ok, false);                   // above max
assert.equal(price(50, { widthMm: 5 }).ok, false);      // custom size out of bounds
assert.equal(price(50, { materialId: "nope" }).ok, false);
assert.equal(price(50.5).ok, false);                    // non-integer

// Setup fee applies once (race numbers: 500p)
const race = products.find((p) => p.slug === "race-numbers")!.config;
const r = calculatePrice(race, { ...defaultInput(race), quantity: 100 });
assert(r.ok && r.setupFeePence === 500);

// Every product's defaults must price successfully
for (const p of products) assert(calculatePrice(p.config, defaultInput(p.config)).ok, `${p.slug} defaults`);
console.log("pricing: all checks passed");
