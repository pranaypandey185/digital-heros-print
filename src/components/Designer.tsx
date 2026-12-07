"use client";
/**
 * In-browser designer (Konva). Every object is held inside the safe print area:
 *  - dragging is clamped, resizing/rotating is re-constrained on release
 *  - text fits its box (shrink-to-fit, tracking, min font) via the shared fitText()
 * The server re-validates the scene and renders from the same data, so the proof matches the print.
 */
import { useEffect, useRef, useState } from "react";
import type Konva from "konva";
import { applyRow, constrainObject, fitText, LINE_HEIGHT, type Measure, type Rect } from "@/lib/fit";
import { FONT_KEYS, FONT_LABELS, type FontKey, type ImageObject, type Scene, type SceneObject, type TextObject } from "@/lib/types";

const CSS_FAMILY: Record<FontKey, string> = { sans: "DHSans", serif: "DHSerif", mono: "DHMono" };

let mctx: CanvasRenderingContext2D | null = null;
export const measureClient: Measure = (text, font, bold, size, tr) => {
  mctx ??= document.createElement("canvas").getContext("2d")!;
  mctx.font = `${bold ? "bold " : ""}100px ${CSS_FAMILY[font]}`;
  return (mctx.measureText(text).width / 100) * size + tr * size * [...text].length;
};

/** Any image (incl. SVG) -> PNG data URL, so the server only ever handles PNG. */
export async function fileToPng(file: File): Promise<{ dataUrl: string; w: number; h: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Could not read that image.")); i.src = url; });
    const nw = img.naturalWidth || 800, nh = img.naturalHeight || 800;
    for (const max of [1600, 1100, 700]) {
      const k = Math.min(1, max / Math.max(nw, nh));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(nw * k)); c.height = Math.max(1, Math.round(nh * k));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL("image/png");
      if (dataUrl.length < 2_500_000) return { dataUrl, w: nw, h: nh };
    }
    throw new Error("That image is too large. Try a smaller file.");
  } finally { URL.revokeObjectURL(url); }
}

const field = "w-full border border-line bg-surface px-2.5 py-2 text-sm focus:border-signal";
const lbl = "mb-1 block text-xs font-semibold";

interface Props { scene: Scene; onChange: (s: Scene) => void; safeMm: number; row?: Record<string, string> }

export default function Designer({ scene, onChange, safeMm, row }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const imgs = useRef(new Map<string, HTMLImageElement>());
  const [selected, setSelected] = useState<string | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const [width, setWidth] = useState(640);
  const [tick, setTick] = useState(0);
  const [overflow, setOverflow] = useState<string[]>([]);
  const [msg, setMsg] = useState("");

  const safe: Rect = { x: safeMm, y: safeMm, w: scene.widthMm - 2 * safeMm, h: scene.heightMm - 2 * safeMm };

  useEffect(() => {
    Promise.all(Object.values(CSS_FAMILY).flatMap((f) => [document.fonts.load(`16px ${f}`), document.fonts.load(`bold 16px ${f}`)])).then(() => setFontsReady(true));
  }, []);
  useEffect(() => {
    const el = hostRef.current!;
    const ro = new ResizeObserver(() => setWidth(Math.max(240, Math.min(760, el.clientWidth))));
    ro.observe(el); setWidth(Math.max(240, Math.min(760, el.clientWidth)));
    return () => ro.disconnect();
  }, []);
  useEffect(() => () => { stageRef.current?.destroy(); stageRef.current = null; }, []);

  const commit = (id: string, patch: Partial<SceneObject>) =>
    onChange({ ...scene, objects: scene.objects.map((o) => (o.id === id ? constrainObject({ ...o, ...patch } as SceneObject, safe, measureClient) : o)) });

  useEffect(() => {
    if (!fontsReady) return;
    let cancelled = false;
    (async () => {
      const K = (await import("konva")).default;
      if (cancelled || !canvasRef.current) return;
      const scale = width / scene.widthMm, hPx = scene.heightMm * scale;
      let stage = stageRef.current;
      if (!stage) { stage = new K.Stage({ container: canvasRef.current, width, height: hPx }); stageRef.current = stage; }
      else stage.size({ width, height: hPx });
      stage.destroyChildren();
      const layer = new K.Layer(); stage.add(layer);
      const bg = new K.Rect({ x: 0, y: 0, width, height: hPx, fill: scene.background });
      bg.on("mousedown touchstart", () => setSelected(null));
      layer.add(bg);
      const group = new K.Group({ clip: { x: 0, y: 0, width, height: hPx } }); layer.add(group);

      const nodes = new Map<string, Konva.Node>();
      const over: string[] = [];
      for (const o of scene.objects) {
        let node: Konva.Node;
        if (o.type === "text") {
          const text = applyRow(o.text, row);
          const f = fitText(o, text, measureClient);
          if (f.overflow) over.push(o.id);
          const t = new K.Text({
            text, fontFamily: CSS_FAMILY[o.fontFamily], fontStyle: o.bold ? "bold" : "normal", fontSize: f.fontSize * scale,
            letterSpacing: f.tracking * f.fontSize * scale, lineHeight: LINE_HEIGHT, fill: o.fill, wrap: "none",
          });
          t.offset({ x: t.width() / 2, y: t.height() / 2 });
          node = t;
        } else {
          let el = imgs.current.get(o.dataUrl);
          if (!el) { el = new Image(); el.onload = () => setTick((n) => n + 1); el.src = o.dataUrl; imgs.current.set(o.dataUrl, el); }
          if (!el.complete || !el.naturalWidth) continue;
          node = new K.Image({ image: el, width: o.w * scale, height: o.h * scale, offsetX: (o.w * scale) / 2, offsetY: (o.h * scale) / 2 });
        }
        node.setAttrs({ x: o.x * scale, y: o.y * scale, rotation: o.rotation, draggable: true });
        node.dragBoundFunc(function (this: Konva.Node, pos) {
          const abs = this.absolutePosition(), r = this.getClientRect();
          let dx = pos.x - abs.x, dy = pos.y - abs.y;
          const [sx, sy, sw, sh] = [safe.x * scale, safe.y * scale, safe.w * scale, safe.h * scale];
          if (r.x + dx < sx) dx += sx - (r.x + dx);
          if (r.x + dx + r.width > sx + sw) dx -= r.x + dx + r.width - (sx + sw);
          if (r.y + dy < sy) dy += sy - (r.y + dy);
          if (r.y + dy + r.height > sy + sh) dy -= r.y + dy + r.height - (sy + sh);
          return { x: abs.x + dx, y: abs.y + dy };
        });
        node.on("mousedown touchstart dragstart", () => setSelected(o.id));
        node.on("dragend", () => commit(o.id, { x: node.x() / scale, y: node.y() / scale }));
        node.on("transformend", () => {
          const k = node.scaleX();
          node.scale({ x: 1, y: 1 });
          const base = { x: node.x() / scale, y: node.y() / scale, rotation: node.rotation() };
          if (o.type === "text") commit(o.id, { ...base, fontSize: o.fontSize * k, minFontSize: o.minFontSize * k, maxWidth: o.maxWidth * k } as Partial<TextObject>);
          else commit(o.id, { ...base, w: o.w * k, h: o.h * k } as Partial<ImageObject>);
        });
        group.add(node as Konva.Shape);
        nodes.set(o.id, node);
      }
      layer.add(new K.Rect({ x: safe.x * scale, y: safe.y * scale, width: safe.w * scale, height: safe.h * scale, stroke: "#0A4DFF", dash: [6, 4], strokeWidth: 1, listening: false }));
      const tr = new K.Transformer({
        rotateEnabled: true, keepRatio: true, enabledAnchors: ["top-left", "top-right", "bottom-left", "bottom-right"],
        rotationSnaps: [0, 90, 180, 270], anchorSize: 11, borderStroke: "#0A4DFF", anchorStroke: "#0A4DFF",
      });
      layer.add(tr);
      if (selected && nodes.has(selected)) tr.nodes([nodes.get(selected)!]);
      setOverflow(over);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, fontsReady, width, selected, tick, row]);

  const sel = scene.objects.find((o) => o.id === selected) ?? null;
  const add = (o: SceneObject) => { onChange({ ...scene, objects: [...scene.objects, constrainObject(o, safe, measureClient)] }); setSelected(o.id); };

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_250px]">
      <div ref={hostRef} className="min-w-0">
        <div className="flex justify-center bg-line/40 p-3">
          <div ref={canvasRef} className="touch-none shadow-sm" aria-label="Design canvas" />
        </div>
        <p className="mt-2 text-sm text-muted">
          The dashed line is the safe print area. Everything stays inside it, {scene.widthMm} × {scene.heightMm} mm.
        </p>
        {overflow.length > 0 && <p className="mt-1 text-sm font-medium text-amber-700">Some text is too long to fit at its minimum size. Shorten it or widen its box.</p>}
        {msg && <p role="alert" className="mt-1 text-sm font-medium text-red-700">{msg}</p>}
      </div>

      <div className="space-y-4 text-sm">
        <div className="flex gap-2">
          <button type="button" className="flex-1 border border-ink px-3 py-2 font-semibold hover:bg-signal-tint"
            onClick={() => add({ id: crypto.randomUUID(), type: "text", text: "Your text", x: scene.widthMm / 2, y: scene.heightMm / 2, rotation: 0, fontFamily: "sans", bold: true, fontSize: Math.min(10, safe.h / 3), minFontSize: 3, maxWidth: safe.w * 0.9, tracking: 0, fill: "#111111" })}>
            Add text
          </button>
          <label className="flex-1 cursor-pointer border border-ink px-3 py-2 text-center font-semibold hover:bg-signal-tint">
            Add logo
            <input type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="sr-only" onChange={async (e) => {
              const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
              try {
                setMsg("");
                const { dataUrl, w, h } = await fileToPng(file);
                const k = Math.min(safe.w * 0.5 / w, safe.h * 0.5 / h);
                add({ id: crypto.randomUUID(), type: "image", dataUrl, x: scene.widthMm / 2, y: scene.heightMm / 2, w: w * k, h: h * k, rotation: 0 });
              } catch (err: any) { setMsg(err.message); }
            }} />
          </label>
        </div>

        {sel?.type === "text" && (
          <fieldset className="space-y-3 border border-line p-3">
            <legend className="px-1 text-xs font-semibold">Text</legend>
            <div><label className={lbl} htmlFor="t-text">Content</label><input id="t-text" className={field} value={sel.text} maxLength={200} onChange={(e) => commit(sel.id, { text: e.target.value })} />
              <p className="mt-1 text-xs text-muted">Use {"{{name}}"} style placeholders to merge CSV columns.</p></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className={lbl} htmlFor="t-font">Font</label><select id="t-font" className={field} value={sel.fontFamily} onChange={(e) => commit(sel.id, { fontFamily: e.target.value as FontKey })}>{FONT_KEYS.map((k) => <option key={k} value={k}>{FONT_LABELS[k]}</option>)}</select></div>
              <div><label className={lbl} htmlFor="t-col">Colour</label><input id="t-col" type="color" className="h-9 w-full border border-line bg-surface" value={sel.fill} onChange={(e) => commit(sel.id, { fill: e.target.value })} /></div>
              <div><label className={lbl} htmlFor="t-size">Size (mm)</label><input id="t-size" type="number" step="0.5" min="1" className={field} value={Math.round(sel.fontSize * 10) / 10} onChange={(e) => commit(sel.id, { fontSize: Math.max(1, e.target.valueAsNumber || 1) })} /></div>
              <div><label className={lbl} htmlFor="t-min">Min size (mm)</label><input id="t-min" type="number" step="0.5" min="1" className={field} value={Math.round(sel.minFontSize * 10) / 10} onChange={(e) => commit(sel.id, { minFontSize: Math.max(1, e.target.valueAsNumber || 1) })} /></div>
            </div>
            <div><label className={lbl} htmlFor="t-w">Box width (mm)</label><input id="t-w" type="number" min="5" max={Math.floor(safe.w)} className={field} value={Math.round(sel.maxWidth)} onChange={(e) => commit(sel.id, { maxWidth: Math.max(5, e.target.valueAsNumber || 5) })} /></div>
            <div><label className={lbl} htmlFor="t-tr">Tracking</label><input id="t-tr" type="range" min="-0.05" max="0.3" step="0.01" className="w-full" value={sel.tracking} onChange={(e) => commit(sel.id, { tracking: e.target.valueAsNumber })} /></div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={sel.bold} onChange={(e) => commit(sel.id, { bold: e.target.checked })} /> Bold</label>
          </fieldset>
        )}
        {sel && (
          <div className="space-y-3">
            <div><label className={lbl} htmlFor="o-rot">Rotation (degrees)</label><input id="o-rot" type="number" step="1" className={field} value={Math.round(sel.rotation)} onChange={(e) => commit(sel.id, { rotation: e.target.valueAsNumber || 0 })} /></div>
            <button type="button" className="w-full border border-line px-3 py-2 font-medium text-red-700 hover:border-red-700"
              onClick={() => { onChange({ ...scene, objects: scene.objects.filter((o) => o.id !== sel.id) }); setSelected(null); }}>
              Delete selected
            </button>
          </div>
        )}
        {!sel && <p className="text-muted">Select an item on the canvas to edit it. Drag to move; use the corner handles to resize and rotate.</p>}
        <div><label className={lbl} htmlFor="bgc">Background</label><input id="bgc" type="color" className="h-9 w-full border border-line bg-surface" value={scene.background} onChange={(e) => onChange({ ...scene, background: e.target.value })} /></div>
      </div>
    </div>
  );
}
