import fs from "node:fs";
import { scenePdf, scenePng, measureServer } from "../src/lib/server/render";
import { sanitizeScene } from "../src/lib/server/sanitize";
import { templateScene } from "../src/lib/templates";
import { fitText } from "../src/lib/fit";

// stub "server-only" for plain node
const scene = sanitizeScene(templateScene("race-numbers", 210, 148, 5), 210, 148, 5);
(async () => {
  const row = { number: "1047", name: "A very long runner name that must shrink to fit the box" };
  const png = await scenePng(scene, { bleedMm: 3, dpi: 100, row });
  const pdf = await scenePdf(scene, { bleedMm: 3, row });
  fs.mkdirSync("/tmp/out", { recursive: true });
  fs.writeFileSync("/tmp/out/test.png", png); fs.writeFileSync("/tmp/out/test.pdf", pdf);
  const f = fitText(scene.objects[1] as any, row.name, measureServer);
  console.log("png bytes", png.length, "pdf bytes", pdf.length, "fit", f.fontSize.toFixed(2), f.tracking.toFixed(3), "overflow", f.overflow);
  if (!png.length || !pdf.length) process.exit(1);
})();
