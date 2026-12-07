import Link from "next/link";
import { notFound } from "next/navigation";
import { getCatalogue } from "@/lib/catalogue";
import Calculator from "@/components/Calculator";

export const revalidate = 60;

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { products, divisions } = await getCatalogue();
  const product = products.find((p) => p.slug === slug);
  if (!product) notFound();
  const division = divisions.find((d) => d.slug === product.division);

  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_420px]">
      <div>
        <Link href="/" className="text-sm font-medium text-signal hover:underline">All products</Link>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight">{product.name}</h1>
        <p className="mt-2 text-sm text-muted">{division?.name}</p>
        <p className="mt-5 max-w-lg text-lg">{product.description}</p>
        {product.config.variable_data && (
          <p className="mt-6 max-w-lg border-l-2 border-signal pl-4 text-muted">
            Have a list of names or numbers? Upload a CSV at the artwork step and we create one print file per row.
          </p>
        )}
      </div>
      <Calculator config={product.config} slug={product.slug} />
    </div>
  );
}
