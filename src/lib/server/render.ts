import "server-only";
/**
 * Server-side artwork renderer. ONE scene -> PDF (vector) and PNG (raster) with bleed.
 * Text is converted to outlines using the same DejaVu fonts the designer uses in the browser,
 * so what the customer approved is what gets printed, and no system fonts are needed on the server.
 */
import fs from "node:fs";
import path from "node:path";
import * as fontkit from "fontkit";
import sharp from "sharp";
import { PDFDocument, degrees, rgb } from "pdf-lib";
import { applyRow, fitText, LINE_HEIGHT, type Fit, type Measure } from "@/lib/fit";
import type { FontKey, Scene, TextObject } from "@/lib/types";

const FILES: Record<FontKey, [string, string]> = {
  sans: ["DejaVuSans.ttf", "DejaVuSans-Bold.ttf"],
  serif: ["DejaVuSerif.ttf", "DejaVuSerif-Bold.ttf"],
  mono: ["DejaVuSansMono.ttf", "DejaVuSansMono-Bold.ttf"],
};
const cache = new Map<string, fontkit.Font>();
function getFont(key: FontKey, bold: boolean): fontkit.Font {
  const file = FILES[key][bold ? 1 : 0];
  let f = cache.get(file);
  if (!f) {
    f = fontkit.create(fs.readFileSync(path.join(process.cwd(), "public", "fonts", file))) as fontkit.Font;
    cache.set(file, f);
  }
  return f;
}

export const measureServer: Measure = (text, key, bold, size, tr) => {
  const f = getFont(key, bold);
  const adv = f.layout(text).positions.reduce((a, p) => a + p.xAdvance, 0);
  return (adv / f.unitsPerEm) * size + tr * size * [...text].length;
};

const n3 = (v: number) => Math.round(v * 1000) / 1000;
const safeColor = (c: string) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : "#000000");
const hexRgb = (c: string) => {
  const h = safeColor(c).slice(1);
  return rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
};

/** SVG path data (millimetres, y-down) for one text object, rotated about its centre and placed on the page. */
function textPathD(o: TextObject, text: string, fit: Fit, ox: number, oy: number): string {
  const f = getFont(o.fontFamily, o.bold);
  const run = f.layout(text);
  const k = fit.fontSize / f.unitsPerEm;
  const boxW = fit.width;
  const baseline = ((f.ascent + f.descent) / 2 / f.unitsPerEm) * fit.fontSize; // matches canvas 'middle' baseline
  const r = (o.rotation * Math.PI) / 180, cos = Math.cos(r), sin = Math.sin(r);
  const tx = (x: number, y: number) => {
    const lx = x - boxW / 2;
    return `${n3(ox + o.x + lx * cos - y * sin)} ${n3(oy + o.y + lx * sin + y * cos)}`;
  };
  let pen = 0;
  let d = "";
  run.glyphs.forEach((g, i) => {
    const pos = run.positions[i];
    const gx = pen + pos.xOffset * k;
    const gy = -pos.yOffset * k;
    for (const c of g.path.commands) {
      const a = c.args as number[];
      const pt = (j: number) => tx(gx + a[j] * k, baseline + gy - a[j + 1] * k);
      if (c.command === "moveTo") d += `M${pt(0)}`;
      else if (c.command === "lineTo") d += `L${pt(0)}`;
      else if (c.command === "quadraticCurveTo") d += `Q${pt(0)} ${pt(2)}`;
      else if (c.command === "bezierCurveTo") d += `C${pt(0)} ${pt(2)} ${pt(4)}`;
      else if (c.command === "closePath") d += "Z";
    }
    pen += pos.xAdvance * k + o.tracking * fit.fontSize;
  });
  return d;
}

export interface RenderOpts { bleedMm: number; dpi?: number; row?: Record<string, string> }

function textPart(o: TextObject, opts: RenderOpts) {
  const text = applyRow(o.text, opts.row);
  if (!text.trim()) return null;
  const fit = fitText(o, text, measureServer);
  return { d: textPathD(o, text, fit, opts.bleedMm, opts.bleedMm), fill: safeColor(o.fill) };
}

export function sceneSvg(scene: Scene, opts: RenderOpts): string {
  const W = scene.widthMm + 2 * opts.bleedMm, H = scene.heightMm + 2 * opts.bleedMm;
  let dpi = opts.dpi ?? 300;
  dpi = Math.min(dpi, (9000 * 25.4) / Math.max(W, H)); // cap output at ~9000px on the long side
  const px = (mm: number) => Math.max(1, Math.round((mm / 25.4) * dpi));
  let body = `<rect width="${W}" height="${H}" fill="${safeColor(scene.background)}"/>`;
  for (const o of scene.objects) {
    if (o.type === "text") {
      const p = textPart(o, opts);
      if (p) body += `<path d="${p.d}" fill="${p.fill}"/>`;
    } else {
      const cx = opts.bleedMm + o.x, cy = opts.bleedMm + o.y;
      body += `<image xlink:href="${o.dataUrl}" x="${n3(cx - o.w / 2)}" y="${n3(cy - o.h / 2)}" width="${n3(o.w)}" height="${n3(o.h)}" preserveAspectRatio="none" transform="rotate(${n3(o.rotation)} ${n3(cx)} ${n3(cy)})"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${px(W)}" height="${px(H)}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

export async function scenePng(scene: Scene, opts: RenderOpts): Promise<Buffer> {
  const dpi = opts.dpi ?? 300;
  return sharp(Buffer.from(sceneSvg(scene, opts)), { density: 72 }).png().withMetadata({ density: dpi }).toBuffer();
}

export async function scenePdf(scene: Scene, opts: RenderOpts): Promise<Uint8Array> {
  const mm = 72 / 25.4;
  const W = scene.widthMm + 2 * opts.bleedMm, H = scene.heightMm + 2 * opts.bleedMm;
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([W * mm, H * mm]);
  page.setBleedBox(0, 0, W * mm, H * mm);
  page.setTrimBox(opts.bleedMm * mm, opts.bleedMm * mm, scene.widthMm * mm, scene.heightMm * mm);
  page.drawRectangle({ x: 0, y: 0, width: W * mm, height: H * mm, color: hexRgb(scene.background) });
  for (const o of scene.objects) {
    if (o.type === "text") {
      const p = textPart(o, opts);
      if (p) page.drawSvgPath(p.d, { x: 0, y: H * mm, scale: mm, color: hexRgb(p.fill), borderWidth: 0 });
    } else {
      const img = await pdf.embedPng(Buffer.from(o.dataUrl.split(",")[1], "base64"));
      const w = o.w * mm, h = o.h * mm, cx = (opts.bleedMm + o.x) * mm, cy = (H - (opts.bleedMm + o.y)) * mm;
      const t = (-o.rotation * Math.PI) / 180; // screen-clockwise == PDF counter-clockwise negative
      page.drawImage(img, {
        x: cx - (w / 2) * Math.cos(t) + (h / 2) * Math.sin(t),
        y: cy - (w / 2) * Math.sin(t) - (h / 2) * Math.cos(t),
        width: w, height: h, rotate: degrees(-o.rotation),
      });
    }
  }
  return pdf.save();
}
