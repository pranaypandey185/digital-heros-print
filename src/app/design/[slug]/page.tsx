import { redirect, notFound } from "next/navigation";
import { getCatalogue } from "@/lib/catalogue";
import { calculatePrice, defaultInput, type PriceInput } from "@/lib/pricing";
import { requireUser } from "@/lib/server/auth";
import DesignWorkspace from "@/components/DesignWorkspace";

export default async function DesignPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> }) {
  const { slug } = await params;
  const { q } = await searchParams;
  const user = await requireUser(`/design/${slug}`);
  const { products } = await getCatalogue();
  const product = products.find((p) => p.slug === slug);
  if (!product) notFound();

  let input: PriceInput = defaultInput(product.config);
  try { if (q) input = JSON.parse(q); } catch { /* fall back to defaults */ }
  const price = calculatePrice(product.config, input);
  if (!price.ok) redirect(`/products/${slug}`);

  return (
    <div>
      <h1 className="mb-1 font-display text-3xl font-extrabold tracking-tight">Artwork</h1>
      <p className="mb-6 text-muted">{price.widthMm} × {price.heightMm} mm, {price.quantity} units</p>
      <DesignWorkspace slug={slug} name={product.name} config={product.config} initial={input} userId={user.id} widthMm={price.widthMm} heightMm={price.heightMm} />
    </div>
  );
}
