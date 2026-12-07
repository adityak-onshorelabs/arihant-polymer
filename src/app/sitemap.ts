import type { MetadataRoute } from "next";
import { products } from "@/content/products";

const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/** Public pages only. The marketplace (/marketplace) and platform demo (/demo) are not linked publicly (brief W06). */
export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["", "/products", "/about", "/reviews", "/contact", "/exhibition"].map((p) => ({ url: `${base}${p}` }));
  return [...pages, ...products.map((p) => ({ url: `${base}/products/${p.slug}` }))];
}
