/**
 * Shared (browser + server) geometry:
 *  - per-placeholder fitting: shrink-to-fit, tracking, min/max font size
 *  - constraint of every object inside the printable (safe) area
 * The server re-runs constrainObject on every scene it receives, so an edited/forged
 * request can never produce unprintable artwork.
 */
import type { FontKey, SceneObject, TextObject } from "./types";

export const LINE_HEIGHT = 1.2;
export const MIN_TRACKING = -0.05;

export type Measure = (text: string, font: FontKey, bold: boolean, sizeMm: number, trackingEm: number) => number;
export interface Rect { x: number; y: number; w: number; h: number }

export const hasPlaceholder = (t: string) => /\{\{\s*\w+\s*\}\}/.test(t);
export const applyRow = (text: string, row?: Record<string, string>) =>
  row ? text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => row[k] ?? "") : text;

export interface Fit { fontSize: number; tracking: number; width: number; overflow: boolean }

export function fitText(o: TextObject, text: string, measure: Measure): Fit {
  let size = o.fontSize;
  let tr = o.tracking;
  let w = measure(text, o.fontFamily, o.bold, size, tr);
  if (!text || w <= o.maxWidth) return { fontSize: size, tracking: tr, width: w, overflow: false };
  // 1) shrink the font, never below the minimum
  size = Math.max(Math.min(o.minFontSize, o.fontSize), (size * o.maxWidth) / w);
  w = measure(text, o.fontFamily, o.bold, size, tr);
  // 2) still too wide: tighten tracking down to a floor
  for (let t = tr - 0.005; w > o.maxWidth + 1e-6 && t >= MIN_TRACKING; t -= 0.005) {
    tr = t;
    w = measure(text, o.fontFamily, o.bold, size, tr);
  }
  return { fontSize: size, tracking: tr, width: w, overflow: w > o.maxWidth + 1e-6 };
}

export const bbox = (w: number, h: number, deg: number) => {
  const r = (deg * Math.PI) / 180;
  const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
  return { w: w * c + h * s, h: w * s + h * c };
};

/** Natural (unrotated) size of an object in mm. */
export function objectSize(o: SceneObject, measure: Measure): { w: number; h: number } {
  if (o.type === "image") return { w: o.w, h: o.h };
  const f = fitText(o, o.text, measure);
  // with {{placeholders}} the final text is unknown: assume the full box width
  return { w: hasPlaceholder(o.text) ? o.maxWidth : f.width, h: f.fontSize * LINE_HEIGHT };
}

/** Scale an object down if it cannot fit, then nudge its centre so it sits fully inside `safe`. */
export function constrainObject<T extends SceneObject>(o: T, safe: Rect, measure: Measure): T {
  let obj: SceneObject = { ...o };
  let { w, h } = objectSize(obj, measure);
  let bb = bbox(w, h, obj.rotation);
  const s = Math.min(1, safe.w / bb.w, safe.h / bb.h);
  if (s < 1) {
    if (obj.type === "image") obj = { ...obj, w: obj.w * s, h: obj.h * s };
    else obj = { ...obj, fontSize: obj.fontSize * s, minFontSize: Math.min(obj.minFontSize, obj.fontSize) * s, maxWidth: obj.maxWidth * s };
    ({ w, h } = objectSize(obj, measure));
    bb = bbox(w, h, obj.rotation);
  }
  const x = Math.min(Math.max(obj.x, safe.x + bb.w / 2), safe.x + safe.w - bb.w / 2);
  const y = Math.min(Math.max(obj.y, safe.y + bb.h / 2), safe.y + safe.h - bb.h / 2);
  return { ...obj, x, y } as T;
}
