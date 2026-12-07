import type { Metadata } from "next";
import { Suspense } from "react";
import { brandIndex, filtersFromParams, groupTree, productsLite } from "@/content/products";
import { CatalogueBrowser } from "@/components/site/catalogue-browser";
import { company, terms } from "@/content/site";
import { SettleWords } from "@/components/site/rise";

const brandCount = brandIndex(productsLite).length;
const groupCount = groupTree(productsLite).length;

export const metadata: Metadata = {
  title: "Products",
  description: `${productsLite.length} polymer grades from ${brandCount} brands: PP, HDPE, LLDPE, LDPE, polystyrene, PVC, PET and EVA. Browse by brand or polymer group, filter by MFI.`,
  alternates: { canonical: "/products" },
};

async function Browser({ searchParams }: { searchParams: PageProps<"/products">["searchParams"] }) {
  const sp = await searchParams;
  const initial = filtersFromParams(sp, productsLite);
  return <CatalogueBrowser key={JSON.stringify(initial)} products={productsLite} initial={initial} />;
}

export default function ProductsPage({ searchParams }: PageProps<"/products">) {
  return (
    <div className="frame pb-24 pt-16 md:pb-32 md:pt-24">
      <p className="eyebrow settle">Products</p>
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
        <h1 className="d-h1 lg:col-span-7">
          <SettleWords text={`${productsLite.length} grades from ${brandCount} brands.`} delay={0.1} />
        </h1>
        <p className="lead settle lg:col-span-4 lg:col-start-9" style={{ "--d": "0.6s" } as React.CSSProperties}>
          Browse by brand or by polymer group ({groupCount} groups), or search a grade code. Prices move with every producer price list, so Arihant confirms them when you enquire.
        </p>
      </div>
      <dl className="sticker settle mt-10 grid grid-cols-2 gap-px overflow-hidden bg-seal sm:grid-cols-4" style={{ "--d": "0.7s" } as React.CSSProperties}>
        {[
          ["Usual minimum order", terms.moq],
          ["Usual pack", "25 kg bag"],
          ["Usual delivery", terms.delivery],
          ["Dispatch", company.shipping],
        ].map(([k, v]) => (
          <div key={k} className="bg-label px-5 py-3.5">
            <dt className="meta">{k}</dt>
            <dd className="mt-0.5 font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="settle mt-12 md:mt-14" style={{ "--d": "0.8s" } as React.CSSProperties}>
        <Suspense fallback={<CatalogueBrowser products={productsLite} />}>
          <Browser searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  );
}
