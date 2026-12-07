import Link from "next/link";
import { getCatalogue } from "@/lib/catalogue";
import { calculatePrice, defaultInput, formatGBP } from "@/lib/pricing";

export const revalidate = 60;

export default async function Home() {
  const { divisions, products } = await getCatalogue();

  return (
    <>
      <section className="max-w-2xl">
        <h1 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">
          Pick a product. See the price. We print it.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-muted">
          Six print divisions on one platform. Set your size, material and quantity and the price updates as you go. No quote forms.
        </p>
      </section>

      <section aria-label="Products" className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {divisions.map((d) => {
          const product = products.find((p) => p.division === d.slug);
          if (!product) return null;
          const quote = calculatePrice(product.config, defaultInput(product.config));
          return (
            <Link key={d.slug} href={`/products/${product.slug}`} className="tile group block bg-surface p-1">
              <div className="crop-marks flex h-full min-h-48 flex-col justify-between p-6">
                <div>
                  <h2 className="font-display text-2xl font-extrabold tracking-tight">{d.name}</h2>
                  <p className="mt-2 text-muted">{d.blurb}</p>
                </div>
                {quote.ok && (
                  <p className="mt-8 text-sm">
                    From <span className="price-num text-base font-semibold text-signal">{formatGBP(quote.totalPence / quote.quantity)}</span> each
                    <span className="text-muted"> inc VAT, {quote.quantity} units</span>
                  </p>
                )}
              </div>
            </Link>
          );
        })}
      </section>
    </>
  );
}
