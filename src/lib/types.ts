export type FontKey = "sans" | "serif" | "mono";
export const FONT_KEYS: FontKey[] = ["sans", "serif", "mono"];
export const FONT_LABELS: Record<FontKey, string> = { sans: "Sans", serif: "Serif", mono: "Mono" };

/** All positions/sizes are millimetres, origin = top-left of the TRIM area. x,y = object centre. */
export interface TextObject {
  id: string; type: "text";
  text: string; // may contain {{placeholders}} filled from a CSV row
  x: number; y: number; rotation: number;
  fontFamily: FontKey; bold: boolean;
  fontSize: number; minFontSize: number; maxWidth: number; tracking: number; // tracking in em
  fill: string;
}
export interface ImageObject {
  id: string; type: "image";
  dataUrl: string; // always a PNG data URL (logos are rasterised in the browser)
  x: number; y: number; w: number; h: number; rotation: number;
}
export type SceneObject = TextObject | ImageObject;

export interface Scene { version: 1; widthMm: number; heightMm: number; background: string; objects: SceneObject[] }

export type DesignData =
  | { kind: "scene"; scene: Scene }
  | { kind: "upload"; file_path: string; file_name: string };

export const STATUSES = ["quote", "order", "artwork", "proof", "production", "completed"] as const;
export type OrderStatus = (typeof STATUSES)[number];
export const STATUS_LABEL: Record<OrderStatus, string> = {
  quote: "Quote", order: "Order", artwork: "Artwork", proof: "Proof", production: "Production", completed: "Completed",
};
