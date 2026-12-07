import "server-only";
import { constrainObject, type Rect } from "@/lib/fit";
import { FONT_KEYS, type Scene, type SceneObject } from "@/lib/types";
import { measureServer } from "./render";

const num = (v: unknown, lo: number, hi: number, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const PNG_URL = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;
const MAX_IMG_CHARS = 3_000_000;

export const safeRect = (w: number, h: number, safeMm: number): Rect => ({ x: safeMm, y: safeMm, w: w - 2 * safeMm, h: h - 2 * safeMm });

/** Never trust the browser: rebuild the scene from validated fields at the real product size. */
export function sanitizeScene(raw: any, widthMm: number, heightMm: number, safeMm: number): Scene {
  const safe = safeRect(widthMm, heightMm, safeMm);
  const objects: SceneObject[] = [];
  for (const o of Array.isArray(raw?.objects) ? raw.objects.slice(0, 40) : []) {
    const id = String(o?.id ?? crypto.randomUUID()).slice(0, 64);
    const common = { id, x: num(o?.x, -1e4, 1e4, widthMm / 2), y: num(o?.y, -1e4, 1e4, heightMm / 2), rotation: num(o?.rotation, -360, 360, 0) };
    if (o?.type === "text") {
      const fontSize = num(o.fontSize, 1, 400, 10);
      objects.push(constrainObject({
        ...common, type: "text", text: String(o.text ?? "").replace(/[\r\n]+/g, " ").slice(0, 200),
        fontFamily: FONT_KEYS.includes(o.fontFamily) ? o.fontFamily : "sans", bold: !!o.bold,
        fontSize, minFontSize: num(o.minFontSize, 1, fontSize, Math.min(3, fontSize)),
        maxWidth: num(o.maxWidth, 2, safe.w, safe.w), tracking: num(o.tracking, -0.05, 1, 0),
        fill: /^#[0-9a-fA-F]{6}$/.test(o.fill) ? o.fill : "#111111",
      }, safe, measureServer));
    } else if (o?.type === "image" && typeof o.dataUrl === "string" && PNG_URL.test(o.dataUrl) && o.dataUrl.length <= MAX_IMG_CHARS) {
      objects.push(constrainObject({
        ...common, type: "image", dataUrl: o.dataUrl, w: num(o.w, 1, 2000, 20), h: num(o.h, 1, 2000, 20),
      }, safe, measureServer));
    }
  }
  return {
    version: 1, widthMm, heightMm,
    background: /^#[0-9a-fA-F]{6}$/.test(raw?.background) ? raw.background : "#FFFFFF",
    objects,
  };
}
