import type { Scene, TextObject } from "./types";

const text = (id: string, t: string, x: number, y: number, size: number, maxWidth: number, extra: Partial<TextObject> = {}): TextObject => ({
  id, type: "text", text: t, x, y, rotation: 0, fontFamily: "sans", bold: true,
  fontSize: size, minFontSize: Math.max(2, size * 0.25), maxWidth, tracking: 0, fill: "#111111", ...extra,
});

/** Starting templates per product. Placeholders like {{number}} are filled from the CSV. */
export function templateScene(slug: string, w: number, h: number, safe: number): Scene {
  const mw = w - 2 * safe;
  const base = { version: 1 as const, widthMm: w, heightMm: h, background: "#FFFFFF" };
  switch (slug) {
    case "race-numbers":
      return { ...base, objects: [text("n", "{{number}}", w / 2, h * 0.45, h * 0.5, mw * 0.9), text("p", "{{name}}", w / 2, h * 0.85, h * 0.1, mw * 0.9, { bold: false })] };
    case "mtb-boards":
      return { ...base, objects: [text("n", "{{number}}", w / 2, h / 2, h * 0.6, mw * 0.9)] };
    case "stamps":
      return { ...base, objects: [text("a", "Company name", w / 2, h * 0.35, h * 0.3, mw), text("b", "Address line", w / 2, h * 0.7, h * 0.2, mw, { bold: false })] };
    case "trophies":
      return { ...base, objects: [text("a", "{{name}}", w / 2, h * 0.4, h * 0.12, mw), text("b", "Champion", w / 2, h * 0.6, h * 0.08, mw, { bold: false, fontFamily: "serif" })] };
    default:
      return { ...base, objects: [text("a", "Your text", w / 2, h / 2, Math.min(h * 0.3, 14), mw * 0.9)] };
  }
}
