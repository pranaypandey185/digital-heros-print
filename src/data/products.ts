import type { ProductConfig } from "@/lib/pricing";

export interface Division { slug: string; name: string; blurb: string; sort: number }
export interface Product { slug: string; division: string; name: string; description: string; config: ProductConfig }

export const divisions: Division[] = [
  { slug: "labels-stickers", name: "Labels & stickers", blurb: "Any size, any shape of run, cut and ready to peel.", sort: 1 },
  { slug: "race-numbers", name: "Race & event numbers", blurb: "Bib numbers with names, merged from your entry list.", sort: 2 },
  { slug: "mtb-boards", name: "MTB boards", blurb: "Handlebar number plates that survive the mud.", sort: 3 },
  { slug: "stamps", name: "Stamps", blurb: "Self-inking and pre-inked, made to order.", sort: 4 },
  { slug: "trophies", name: "Trophies", blurb: "Engraved awards for finishers and winners.", sort: 5 },
  { slug: "laser-cut", name: "Laser-cut work", blurb: "Wood and acrylic cut to your outline.", sort: 6 },
];

const VAT = 0.2;
const finish = {
  id: "finish",
  label: "Finish",
  choices: [
    { id: "none", label: "None", adder_pence: 0 },
    { id: "laminate", label: "Gloss laminate", adder_pence: 4 },
  ],
};

export const products: Product[] = [
  {
    slug: "custom-labels",
    division: "labels-stickers",
    name: "Custom labels & stickers",
    description: "Choose any size from 10 mm to 300 mm. One product, every dimension.",
    config: {
      sizing: { mode: "custom", min_mm: 10, max_mm: 300, default: { w_mm: 50, h_mm: 50 } },
      materials: [
        { id: "gloss-vinyl", label: "Gloss vinyl", multiplier: 1 },
        { id: "matt-paper", label: "Matt paper", multiplier: 0.8 },
        { id: "clear-film", label: "Clear film", multiplier: 1.3 },
        { id: "kraft", label: "Kraft paper", multiplier: 0.9 },
      ],
      options: [finish],
      pricing: { base_unit_pence: 8, rate_per_cm2_pence: 0.9, setup_fee_pence: 0 },
      discounts: [{ min_qty: 100, pct: 10 }, { min_qty: 500, pct: 20 }, { min_qty: 1000, pct: 30 }],
      min_qty: 10, max_qty: 50000, quantity_presets: [50, 100, 250, 500, 1000], variable_data: false, vat_rate: VAT, print: { bleed_mm: 2, dpi: 300, safe_mm: 2 },
    },
  },
  {
    slug: "race-numbers",
    division: "race-numbers",
    name: "Race numbers",
    description: "Upload your entry list as CSV and get one artwork file per runner.",
    config: {
      sizing: { mode: "fixed", options: [
        { id: "a5", label: "A5 landscape, 210 × 148 mm", w_mm: 210, h_mm: 148 },
        { id: "bib", label: "Standard bib, 200 × 150 mm", w_mm: 200, h_mm: 150 },
      ] },
      materials: [
        { id: "tyvek", label: "Tyvek (tear-proof)", multiplier: 1 },
        { id: "paper", label: "Waterproof paper", multiplier: 0.7 },
      ],
      options: [{ id: "pins", label: "Safety pins", choices: [
        { id: "no", label: "Not included", adder_pence: 0 }, { id: "yes", label: "4 pins per number", adder_pence: 6 } ] }],
      pricing: { base_unit_pence: 10, rate_per_cm2_pence: 0.12, setup_fee_pence: 500 },
      discounts: [{ min_qty: 100, pct: 10 }, { min_qty: 500, pct: 18 }, { min_qty: 2000, pct: 25 }],
      min_qty: 25, max_qty: 20000, quantity_presets: [50, 100, 300, 500, 1000], variable_data: true, vat_rate: VAT, print: { bleed_mm: 3, dpi: 300, safe_mm: 5 },
    },
  },
  {
    slug: "mtb-boards",
    division: "mtb-boards",
    name: "MTB number boards",
    description: "Rigid plates for handlebars, sized to your series.",
    config: {
      sizing: { mode: "fixed", options: [
        { id: "std", label: "Standard, 200 × 160 mm", w_mm: 200, h_mm: 160 },
        { id: "large", label: "Large, 250 × 200 mm", w_mm: 250, h_mm: 200 },
      ] },
      materials: [
        { id: "corex", label: "Corrugated plastic", multiplier: 1 },
        { id: "pvc", label: "Rigid PVC", multiplier: 1.4 },
      ],
      options: [{ id: "fixing", label: "Fixings", choices: [
        { id: "holes", label: "Pre-drilled holes", adder_pence: 10 }, { id: "none", label: "None", adder_pence: 0 } ] }],
      pricing: { base_unit_pence: 40, rate_per_cm2_pence: 0.05, setup_fee_pence: 800 },
      discounts: [{ min_qty: 50, pct: 8 }, { min_qty: 100, pct: 15 }, { min_qty: 300, pct: 22 }],
      min_qty: 10, max_qty: 5000, quantity_presets: [20, 50, 100, 200, 300], variable_data: true, vat_rate: VAT, print: { bleed_mm: 3, dpi: 300, safe_mm: 5 },
    },
  },
  {
    slug: "stamps",
    division: "stamps",
    name: "Custom stamps",
    description: "Pick a size and mechanism. Artwork is cropped to the pad.",
    config: {
      sizing: { mode: "fixed", options: [
        { id: "s", label: "Small, 38 × 14 mm", w_mm: 38, h_mm: 14 },
        { id: "m", label: "Medium, 47 × 18 mm", w_mm: 47, h_mm: 18 },
        { id: "l", label: "Large, 58 × 22 mm", w_mm: 58, h_mm: 22 },
      ] },
      materials: [
        { id: "self-inking", label: "Self-inking", multiplier: 1 },
        { id: "pre-inked", label: "Pre-inked", multiplier: 1.4 },
      ],
      options: [{ id: "ink", label: "Ink colour", choices: [
        { id: "black", label: "Black", adder_pence: 0 }, { id: "blue", label: "Blue", adder_pence: 0 }, { id: "red", label: "Red", adder_pence: 0 } ] }],
      pricing: { base_unit_pence: 450, rate_per_cm2_pence: 8, setup_fee_pence: 0 },
      discounts: [{ min_qty: 10, pct: 8 }, { min_qty: 50, pct: 15 }, { min_qty: 100, pct: 22 }],
      min_qty: 1, max_qty: 500, quantity_presets: [1, 2, 5, 10, 50], variable_data: false, vat_rate: VAT, print: { bleed_mm: 0, dpi: 600, safe_mm: 1 },
    },
  },
  {
    slug: "trophies",
    division: "trophies",
    name: "Engraved trophies",
    description: "Three heights, three materials, your wording engraved.",
    config: {
      sizing: { mode: "fixed", options: [
        { id: "s", label: "Small, 120 mm tall", w_mm: 80, h_mm: 120 },
        { id: "m", label: "Medium, 180 mm tall", w_mm: 100, h_mm: 180 },
        { id: "l", label: "Large, 240 mm tall", w_mm: 130, h_mm: 240 },
      ] },
      materials: [
        { id: "acrylic", label: "Acrylic", multiplier: 1 },
        { id: "wood", label: "Oak", multiplier: 1.35 },
        { id: "glass", label: "Optical glass", multiplier: 1.8 },
      ],
      options: [{ id: "plaque", label: "Base plaque", choices: [
        { id: "none", label: "No plaque", adder_pence: 0 }, { id: "engraved", label: "Engraved plaque", adder_pence: 350 } ] }],
      pricing: { base_unit_pence: 700, rate_per_cm2_pence: 3, setup_fee_pence: 0 },
      discounts: [{ min_qty: 10, pct: 6 }, { min_qty: 25, pct: 12 }, { min_qty: 100, pct: 20 }],
      min_qty: 1, max_qty: 1000, quantity_presets: [1, 5, 10, 25, 50], variable_data: true, vat_rate: VAT, print: { bleed_mm: 0, dpi: 300, safe_mm: 4 },
    },
  },
  {
    slug: "laser-cut",
    division: "laser-cut",
    name: "Laser-cut shapes",
    description: "Upload an outline, pick a material and thickness. Cut to size.",
    config: {
      sizing: { mode: "custom", min_mm: 20, max_mm: 600, default: { w_mm: 100, h_mm: 100 } },
      materials: [
        { id: "birch", label: "Birch ply", multiplier: 1 },
        { id: "mdf", label: "MDF", multiplier: 0.75 },
        { id: "acrylic", label: "Cast acrylic", multiplier: 1.6 },
      ],
      options: [{ id: "thickness", label: "Thickness", choices: [
        { id: "3", label: "3 mm", adder_pence: 0 }, { id: "6", label: "6 mm", adder_pence: 60 } ] }],
      pricing: { base_unit_pence: 120, rate_per_cm2_pence: 1.4, setup_fee_pence: 600 },
      discounts: [{ min_qty: 25, pct: 8 }, { min_qty: 100, pct: 16 }, { min_qty: 500, pct: 24 }],
      min_qty: 1, max_qty: 5000, quantity_presets: [1, 10, 25, 100, 250], variable_data: false, vat_rate: VAT, print: { bleed_mm: 0, dpi: 300, safe_mm: 2 },
    },
  },
];
