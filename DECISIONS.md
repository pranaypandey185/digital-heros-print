# Decisions (where the PRD is silent)

1. **Currency GBP, VAT 20% inc.** PRD mentions VAT-inclusive totals and Xero, so UK defaults. Rate lives in each product config.
2. **One product = one row.** Sizes, materials, options and discount tiers live in `products.config` (jsonb). No per-size SKUs.
3. **Money = integer pence.** Unit price is computed in fractional pence; the line subtotal is rounded once, then VAT is rounded once. Avoids penny drift on large runs.
4. **Single pricing function** (`src/lib/pricing.ts`) runs in the browser for live price and again on the server at checkout. The client never sends a price.
5. **Volume discounts** are percentage tiers on the unit price; highest matching tier wins. Setup fees are not discounted.
6. **One product per order (MVP).** `orders` holds one line; a basket table can be added without changing the pricing engine.
7. **Customers cannot write orders or proofs directly.** RLS gives read-only on their own rows; writes go through server routes / Stripe webhook. This is the approval gate and the anti-tamper guarantee.
8. **Approval gate** is enforced in the database (`order_files_unlocked`) and again in the download route, not just hidden in the UI.
9. **Accounting:** admin CSV export in a Xero-invoice shape now; full Xero API later (`orders` already stores subtotal / VAT / total separately).
10. **Fonts: DejaVu Sans/Serif/Mono only.** The same TTF files are used by the browser designer and by the server. Text is converted to outlines in the PDF and PNG, so no system fonts are needed on Vercel and the proof matches the print file exactly.
11. **Safe area.** Each product has `print: { bleed_mm, dpi, safe_mm }`. The designer cannot place anything outside the safe area, and the server re-constrains every scene again before rendering, so forged requests cannot create unprintable artwork.
12. **Fitting.** Shrink the font down to a minimum size first, then tighten tracking to a floor, then warn. Same function in browser and server.
13. **Proof flow.** Payment creates proof v1 (rendered by the server from the saved design). Approval moves the order to Production and generates files. A change request moves it back to Artwork; an admin uploads v2, v3 and so on.
14. **Reorder.** Reuses the already approved artwork, so proof v1 of the new order is carried over as approved ("Reorder: previously approved artwork reused") and files are generated straight after payment. The price is recalculated at current prices.
15. **CSV merge.** One PDF per row, zipped with a manifest. The main print PDF/PNG shows row 1. PNG per row is skipped for speed on serverless. Capped at 2000 rows.
16. **Customers never touch production data.** Customers only get SELECT on their own orders and proofs. Production files live in a private bucket with no customer policy, and the admin download route checks the approval gate again.
17. **Email.** Resend over REST, skipped silently when no key is set.
