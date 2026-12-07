import { createClient } from "@supabase/supabase-js";
import { divisions as localDivisions, products as localProducts, type Division, type Product } from "@/data/products";

/**
 * Reads the catalogue from Supabase when configured, otherwise falls back to the
 * bundled seed data (so the storefront still renders locally before the DB exists).
 */
export async function getCatalogue(): Promise<{ divisions: Division[]; products: Product[] }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) {
    try {
      const db = createClient(url, key, { auth: { persistSession: false } });
      const [d, p] = await Promise.all([
        db.from("divisions").select("slug,name,blurb,sort").order("sort"),
        db.from("products").select("slug,name,description,config,divisions(slug)").eq("active", true),
      ]);
      if (!d.error && !p.error && d.data?.length && p.data?.length) {
        return {
          divisions: d.data as Division[],
          products: p.data.map((r: any) => ({
            slug: r.slug, name: r.name, description: r.description, config: r.config, division: r.divisions.slug,
          })),
        };
      }
    } catch { /* fall through to local data */ }
  }
  return { divisions: localDivisions, products: localProducts };
}
