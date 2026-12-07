import Link from "next/link";
import { divisions } from "@/data/products";

export const metadata = { title: "Work gallery | Digital Heroes Print" };

/** Sample work per product family. Swap the SVGs for real photos by uploading to /public/gallery. */
const SAMPLES: Record<string, { title: string; spec: string }[]> = {
  "labels-stickers": [{ title: "Craft beer label", spec: "70 × 100 mm, matt paper" }, { title: "Round product seal", spec: "40 mm, gloss vinyl" }, { title: "Shipping label", spec: "100 × 150 mm, kraft" }],
  "race-numbers": [{ title: "Trail 10K bibs", spec: "A5, Tyvek, 450 runners" }, { title: "Club relay numbers", spec: "A5, waterproof paper" }],
  "mtb-boards": [{ title: "Enduro series plates", spec: "250 × 200 mm, corrugated" }, { title: "Youth league boards", spec: "200 × 160 mm, PVC" }],
  stamps: [{ title: "Office address stamp", spec: "47 × 18 mm, self-inking" }, { title: "Approved stamp", spec: "38 × 14 mm, pre-inked" }],
  trophies: [{ title: "Club champion", spec: "180 mm, oak" }, { title: "Finisher award", spec: "120 mm, acrylic" }],
  "laser-cut": [{ title: "Wedding table numbers", spec: "100 mm, birch ply" }, { title: "Shop sign", spec: "400 × 150 mm, acrylic" }],
};

function Art({ family, i }: { family: string; i: number }) {
  const ink = "#15181B", acc = "#0A4DFF";
  const shapes: Record<string, React.ReactNode> = {
    "labels-stickers": <><rect x="30" y="20" width="100" height="80" rx={i % 2 ? 40 : 6} fill="#fff" stroke={ink} strokeWidth="2" /><rect x="44" y="40" width="72" height="10" fill={acc} /><rect x="44" y="58" width="50" height="6" fill={ink} /></>,
    "race-numbers": <><rect x="20" y="22" width="120" height="76" fill="#fff" stroke={ink} strokeWidth="2" /><text x="80" y="76" textAnchor="middle" fontSize="44" fontWeight="800" fill={ink}>{i ? "212" : "047"}</text><rect x="20" y="22" width="120" height="10" fill={acc} /></>,
    "mtb-boards": <><path d="M24 30h112l-8 60H32z" fill="#fff" stroke={ink} strokeWidth="2" /><text x="80" y="72" textAnchor="middle" fontSize="36" fontWeight="800" fill={acc}>{i ? "7" : "42"}</text></>,
    stamps: <><rect x="40" y="62" width="80" height="34" fill="#fff" stroke={ink} strokeWidth="2" /><rect x="64" y="22" width="32" height="40" fill={ink} /><rect x="48" y="74" width="64" height="5" fill={acc} /><rect x="48" y="84" width="40" height="4" fill={ink} /></>,
    trophies: <><path d="M56 24h48v28a24 24 0 0 1-48 0z" fill={i ? "#fff" : acc} stroke={ink} strokeWidth="2" /><rect x="74" y="76" width="12" height="16" fill={ink} /><rect x="52" y="92" width="56" height="10" fill={ink} /></>,
    "laser-cut": <><circle cx="80" cy="60" r="38" fill="#fff" stroke={ink} strokeWidth="2" strokeDasharray="5 4" /><text x="80" y="72" textAnchor="middle" fontSize="34" fontWeight="800" fill={acc}>{i ? "12" : "5"}</text></>,
  };
  return <svg viewBox="0 0 160 120" role="img" aria-label="Sample artwork illustration" className="w-full bg-line/50">{shapes[family]}</svg>;
}

export default async function Gallery({ searchParams }: { searchParams: Promise<{ family?: string }> }) {
  const { family } = await searchParams;
  const shown = divisions.filter((d) => !family || d.slug === family);
  return (
    <div>
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Work gallery</h1>
      <p className="mt-2 max-w-lg text-muted">Real print jobs by product family.</p>
      <div className="my-6 flex flex-wrap gap-2">
        <Link href="/gallery" className={`border px-3 py-1.5 text-sm ${!family ? "border-signal bg-signal-tint font-semibold" : "border-line hover:border-ink"}`}>All</Link>
        {divisions.map((d) => <Link key={d.slug} href={`/gallery?family=${d.slug}`} className={`border px-3 py-1.5 text-sm ${family === d.slug ? "border-signal bg-signal-tint font-semibold" : "border-line hover:border-ink"}`}>{d.name}</Link>)}
      </div>
      {shown.map((d) => (
        <section key={d.slug} className="mb-10">
          <h2 className="mb-3 font-display text-xl font-extrabold">{d.name}</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {SAMPLES[d.slug].map((s, i) => (
              <figure key={s.title} className="border border-line bg-surface p-3">
                <Art family={d.slug} i={i} />
                <figcaption className="mt-2"><p className="font-semibold">{s.title}</p><p className="text-sm text-muted">{s.spec}</p></figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
