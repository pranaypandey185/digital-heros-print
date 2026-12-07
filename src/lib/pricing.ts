/**
 * Pricing engine. One pure function, used by the browser (live price)
 * AND the server (re-verified at checkout, so the client can never set its own price).
 * All money is integer pence; unit price is computed in fractional pence and the
 * line subtotal is rounded once (see DECISIONS.md #3).
 */

export type SizeConfig =
  | { mode: "fixed"; options: { id: string; label: string; w_mm: number; h_mm: number }[] }
  | { mode: "custom"; min_mm: number; max_mm: number; default: { w_mm: number; h_mm: number } };

export interface ProductConfig {
  sizing: SizeConfig;
  materials: { id: string; label: string; multiplier: number }[];
  options: { id: string; label: string; choices: { id: string; label: string; adder_pence: number }[] }[];
  pricing: { base_unit_pence: number; rate_per_cm2_pence: number; setup_fee_pence: number };
  /** pct off the unit price once qty >= min_qty. Highest matching tier wins. */
  discounts: { min_qty: number; pct: number }[];
  min_qty: number;
  max_qty: number;
  quantity_presets: number[];
  variable_data: boolean; // supports CSV merge (race numbers etc.)
  vat_rate: number; // 0.2 = 20%
  /** Production spec: bleed + resolution per product type, safe margin inside the trim. */
  print: { bleed_mm: number; dpi: number; safe_mm: number };
}

export interface PriceInput {
  sizeId?: string; // fixed sizing
  widthMm?: number; // custom sizing
  heightMm?: number;
  materialId: string;
  optionChoices: Record<string, string>; // optionId -> choiceId
  quantity: number;
}

export interface PriceBreakdown {
  ok: true;
  widthMm: number;
  heightMm: number;
  quantity: number;
  listUnitPence: number; // before discount
  discountPct: number;
  unitPence: number; // after discount (fractional pence)
  setupFeePence: number;
  subtotalPence: number; // ex VAT
  vatPence: number;
  totalPence: number; // inc VAT
  nextTier: { min_qty: number; pct: number } | null;
}

export type PriceResult = PriceBreakdown | { ok: false; error: string };

const fail = (error: string): PriceResult => ({ ok: false, error });

export function calculatePrice(config: ProductConfig, input: PriceInput): PriceResult {
  const { quantity } = input;
  if (!Number.isInteger(quantity)) return fail("Quantity must be a whole number.");
  if (quantity < config.min_qty) return fail(`Minimum order is ${config.min_qty}.`);
  if (quantity > config.max_qty) return fail(`Maximum online order is ${config.max_qty}. Contact us for larger runs.`);

  // --- size ---
  let widthMm: number;
  let heightMm: number;
  if (config.sizing.mode === "fixed") {
    const size = config.sizing.options.find((s) => s.id === input.sizeId);
    if (!size) return fail("Choose a size.");
    widthMm = size.w_mm;
    heightMm = size.h_mm;
  } else {
    widthMm = Number(input.widthMm);
    heightMm = Number(input.heightMm);
    const { min_mm, max_mm } = config.sizing;
    if (![widthMm, heightMm].every((n) => Number.isFinite(n) && n >= min_mm && n <= max_mm)) {
      return fail(`Width and height must be between ${min_mm} and ${max_mm} mm.`);
    }
  }

  // --- material + options ---
  const material = config.materials.find((m) => m.id === input.materialId);
  if (!material) return fail("Choose a material.");

  let adders = 0;
  for (const opt of config.options) {
    const choice = opt.choices.find((c) => c.id === input.optionChoices[opt.id]);
    if (!choice) return fail(`Choose an option for ${opt.label}.`);
    adders += choice.adder_pence;
  }

  // --- price ---
  const areaCm2 = (widthMm / 10) * (heightMm / 10);
  const { base_unit_pence, rate_per_cm2_pence, setup_fee_pence } = config.pricing;
  const listUnitPence = (base_unit_pence + areaCm2 * rate_per_cm2_pence) * material.multiplier + adders;

  const tiers = [...config.discounts].sort((a, b) => a.min_qty - b.min_qty);
  const active = [...tiers].reverse().find((t) => quantity >= t.min_qty);
  const discountPct = active?.pct ?? 0;
  const nextTier = tiers.find((t) => t.min_qty > quantity) ?? null;

  const unitPence = listUnitPence * (1 - discountPct / 100);
  const subtotalPence = Math.round(unitPence * quantity) + setup_fee_pence;
  const vatPence = Math.round(subtotalPence * config.vat_rate);

  return {
    ok: true,
    widthMm,
    heightMm,
    quantity,
    listUnitPence,
    discountPct,
    unitPence,
    setupFeePence: setup_fee_pence,
    subtotalPence,
    vatPence,
    totalPence: subtotalPence + vatPence,
    nextTier,
  };
}

export const formatGBP = (pence: number, dp = 2) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", minimumFractionDigits: dp, maximumFractionDigits: dp }).format(
    pence / 100
  );

/** Sensible defaults so a calculator can render immediately. */
export function defaultInput(config: ProductConfig): PriceInput {
  return {
    sizeId: config.sizing.mode === "fixed" ? config.sizing.options[0].id : undefined,
    widthMm: config.sizing.mode === "custom" ? config.sizing.default.w_mm : undefined,
    heightMm: config.sizing.mode === "custom" ? config.sizing.default.h_mm : undefined,
    materialId: config.materials[0].id,
    optionChoices: Object.fromEntries(config.options.map((o) => [o.id, o.choices[0].id])),
    quantity: config.quantity_presets[0] ?? config.min_qty,
  };
}
