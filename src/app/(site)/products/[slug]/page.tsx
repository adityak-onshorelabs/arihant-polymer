import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Download, FileText, Phone } from "lucide-react";
import { packKg } from "@/content/catalogue";
import { findProduct, polymerById, products, propertyName, toLite, UNGROUPED, type Product } from "@/content/products";
import { company, terms } from "@/content/site";
import { FamilySwatch } from "@/components/site/bag-face";
import { QuantityToBags } from "@/components/site/quantity";
import { GradeGallery } from "@/components/site/grade-gallery";
import { btnPrimary, btnSecondary, textLink } from "@/components/site/ui";
import { SettleWords } from "@/components/site/rise";
import { Settle } from "@/components/site/motion/effects";
import { BagViewer } from "@/components/site/bag3d/bag-viewer";
import type { BagLabel } from "@/components/site/bag3d/bag-scene";

export function generateStaticParams() {
  return products.map((p) => ({ slug: p.slug }));
}

const PRINTED: Record<Product["polymer"], string> = {
  PP: "POLYPROPYLENE",
  HDPE: "HIGH DENSITY POLYETHYLENE",
  LLDPE: "LINEAR LOW DENSITY POLYETHYLENE",
  LDPE: "LOW DENSITY POLYETHYLENE",
  PS: "POLYSTYRENE",
  PVC: "PVC RESIN",
  PET: "PET RESIN",
  EVA: "ETHYLENE VINYL ACETATE",
  OTHER: "POLYMER",
};

function bagLabel(p: Product): BagLabel {
  // No product has verified producer packaging yet, so every bag is illustrative and
  // carries only Arihant's own listing data (code, brand, group, listed pack weight).
  const listedPack = /\d+\s*kg/i.test(p.packing ?? "") ? packKg(p) : null;
  return {
    polymer: PRINTED[p.polymer],
    code: p.code,
    brand: p.brand,
    group: [...p.groups, ...p.subgroups].join(" · "),
    packKg: listedPack,
    illustrative: true,
    band: "#2b3442",
  };
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = findProduct(slug);
  if (!p) return {};
  const prop = p.property ? `, ${p.property.kind} ${p.property.display}` : "";
  return {
    title: `${p.code} ${p.brand} ${polymerById(p.polymer).short}`,
    description: `${p.brand} ${p.code}: ${polymerById(p.polymer).label}${p.groups.length ? `, ${p.groups.join(", ")}` : ""}${prop}. Stocked by ${company.name}, Malad West, Mumbai. Send an enquiry.`,
    alternates: { canonical: `/products/${slug}` },
    openGraph: p.images[0] ? { images: [p.images[0].src] } : undefined,
  };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const { slug } = await params;
  const p = findProduct(slug);
  if (!p) notFound();
  const pol = polymerById(p.polymer);
  const propName = propertyName(p.polymer);
  const related = products
    .filter((x) => x !== p && x.polymer === p.polymer && x.groups.some((g) => p.groups.includes(g)))
    .slice(0, 6);
  const paras = p.description.split("\n").filter(Boolean);
  const firstGroup = p.groups[0];
  const enquire = `/contact?grade=${p.slug}`;

  const facts: [string, React.ReactNode][] = [
    ["Brand", p.brand],
    ["Grade", <span key="g" className="d-code">{p.code}</span>],
    ["Polymer", pol.label],
    [
      "Group",
      p.groups.length ? (
        <span key="gr" className="flex flex-wrap justify-end gap-x-3">
          {p.groups.map((g) => (
            <Link key={g} href={`/products?polymer=${p.polymer}&group=${encodeURIComponent(g)}`} className="underline decoration-rim/60 underline-offset-4 hover:decoration-graphite">
              {g}
            </Link>
          ))}
        </span>
      ) : (
        UNGROUPED
      ),
    ],
    ...(p.subgroups.length ? ([["Type", p.subgroups.join(", ")]] as [string, string][]) : []),
    [
      propName,
      p.property ? (
        <span key="pr">
          {p.property.display}
          {p.property.conditions && <span className="block text-sm text-graphite-2">at {p.property.conditions}</span>}
          {p.dispute && <span className="mt-1 block text-sm font-medium text-dose-deep">Being confirmed with the producer data sheet</span>}
        </span>
      ) : (
        <span key="pr" className="text-graphite-2">
          Not listed. Ask for it.
        </span>
      ),
    ],
    ...p.extraProperties.map((x): [string, React.ReactNode] => [`${x.kind}${x.conditions ? ` (${x.conditions})` : ""}`, x.display]),
    ...(p.process && p.process !== "Not stated" ? ([["Process", p.process]] as [string, string][]) : []),
    ...(p.application ? ([["Application (as listed)", p.application]] as [string, string][]) : []),
    [
      "Source",
      <span key="src" className="text-sm text-graphite-2">
        {p.origin === "website-only"
          ? "Arihant's earlier website listing (not in the current grade lists)"
          : p.sources
              .filter((x) => !x.file.startsWith("Current website"))
              .map((x) => `${x.file}, ${x.tab}`)
              .filter((v, i, a) => a.indexOf(v) === i)
              .join("; ")}
      </span>,
    ],
  ];

  return (
    <div className="frame pb-24 pt-10 md:pb-32 md:pt-14">
      <nav aria-label="Breadcrumb" className="text-sm text-graphite-2">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <li>
            <Link href="/products" className="hover:text-graphite">
              Products
            </Link>
          </li>
          <li aria-hidden>/</li>
          <li>
            <Link href={`/products?polymer=${p.polymer}`} className="hover:text-graphite">
              {pol.short}
            </Link>
          </li>
          {firstGroup && (
            <>
              <li aria-hidden>/</li>
              <li>
                <Link href={`/products?polymer=${p.polymer}&group=${encodeURIComponent(firstGroup)}`} className="hover:text-graphite">
                  {firstGroup}
                </Link>
              </li>
            </>
          )}
          <li aria-hidden>/</li>
          <li aria-current="page" className="text-graphite">
            {p.code}
          </li>
        </ol>
      </nav>

      <p className="eyebrow mt-8">
        <Link href={`/products?by=brand&brand=${encodeURIComponent(p.brand)}`} className="hover:underline">
          {p.brand}
        </Link>{" "}
        · {pol.short}
      </p>
      <h1 className="d-h1 mt-4 max-w-4xl">
        <SettleWords text={p.code} delay={0.05} />
      </h1>
      <p className="lead mt-3 max-w-2xl">{p.listed}</p>

      <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
        <div className="settle lg:col-span-5" style={{ "--d": "0.3s" } as React.CSSProperties}>
          <BagViewer label={bagLabel(p)} className="mx-auto w-full max-w-[28rem]" />
        </div>

        <div className="settle min-w-0 lg:col-span-7" style={{ "--d": "0.45s" } as React.CSSProperties}>
          <dl className="border-t border-seal">
            {facts.map(([k, v], i) => (
              <div key={`${k}-${i}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-4 border-b border-seal py-3 text-[0.95rem]">
                <dt className="text-graphite-2">{k}</dt>
                <dd className="break-words text-end">{v}</dd>
              </div>
            ))}
          </dl>

          <Datasheet p={p} enquire={enquire} />

          <dl className="mt-8 grid grid-cols-3 gap-x-6">
            {[
              // Not listed for this grade: Arihant's usual terms, labelled as such.
              ["Minimum order", p.moq ?? `${terms.moq} (usual)`],
              ["Pack", p.packing ? `${packKg(p)} kg bag` : "25 kg bag (usual)"],
              ["Delivery", p.delivery ?? `${terms.delivery} (usual)`],
            ].map(([k, v]) => (
              <div key={k} className="border-t border-seal pt-4">
                <dt className="meta">{k}</dt>
                <dd className="mt-1.5">{v}</dd>
              </div>
            ))}
          </dl>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="#how-much" className={btnPrimary}>
              Work out the quantity
              <ArrowRight aria-hidden className="size-4 rotate-90" />
            </Link>
            <a href={`tel:${company.phone.tel}`} className={btnSecondary}>
              <Phone aria-hidden className="size-4" />
              {company.phone.display}
            </a>
          </div>

          {p.images.length > 0 && (
            <div className="mt-10">
              <p className="meta mb-3">Arihant&apos;s own photos</p>
              <GradeGallery images={p.images} title={p.code} producer={p.brand} />
            </div>
          )}
        </div>
      </div>

      <section id="how-much" className="mt-20 scroll-mt-24 border-t border-seal pt-10 md:mt-28 md:pt-14" aria-labelledby="how-title">
        <div className="mb-10 flex flex-wrap items-baseline justify-between gap-4">
          <h2 id="how-title" className="d-h2">
            How much {p.code}?
          </h2>
          <p className="eyebrow">Then send it as an enquiry</p>
        </div>
        <QuantityToBags grade={p} />
      </section>

      {(p.specs.length > 0 || paras.length > 0) && (
      <div className="mt-20 grid grid-cols-1 gap-12 border-t border-seal pt-10 md:mt-28 md:pt-14 lg:grid-cols-12 lg:gap-16">
        {p.specs.length > 0 && (
        <Settle className="min-w-0 lg:col-span-7">
          <h2 className="d-h3">Specifications as listed</h2>
          <dl className="mt-4 border-t border-seal">
            {p.specs.map(([k, v], i) => (
              <div key={`${k}-${i}`} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-4 border-b border-seal py-3 text-[0.95rem]">
                <dt className="text-graphite-2">{k}</dt>
                <dd className="break-words text-end">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-graphite-2">As listed by Arihant. The producer&apos;s technical data sheet is the reference.</p>
        </Settle>
        )}

        {paras.length > 0 && (
          <Settle className="min-w-0 lg:col-span-5">
            <h2 className="d-h3">About this grade</h2>
            <div className="mt-4 space-y-3 leading-relaxed text-graphite-2">
              {paras.map((t, i) =>
                /^[A-Z][A-Z &/]{3,}:?$/.test(t) ? (
                  <p key={i} className="meta pt-3 text-graphite">
                    {t.charAt(0) + t.slice(1).toLowerCase()}
                  </p>
                ) : (
                  <p key={i}>{t.replace(/^•\s*/, "")}</p>
                ),
              )}
            </div>
          </Settle>
        )}
      </div>
      )}

      {related.length > 0 && (
        <section className="mt-24 md:mt-32" aria-labelledby="related-title">
          <div className="flex flex-wrap items-baseline justify-between gap-4 pb-8">
            <h2 id="related-title" className="d-h2">
              More {firstGroup ?? pol.short} grades
            </h2>
            {firstGroup && (
              <Link href={`/products?polymer=${p.polymer}&group=${encodeURIComponent(firstGroup)}`} className={textLink}>
                All {firstGroup} grades
              </Link>
            )}
          </div>
          <Settle stagger className="grid gap-x-10 border-t border-seal sm:grid-cols-2">
            {related.map((r) => {
              const l = toLite(r);
              return (
                <div key={l.id} className="border-b border-seal">
                  <Link href={`/products/${l.slug}`} className="group flex min-h-20 items-center gap-4 py-3">
                    {l.images[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={l.images[0].src} alt="" width={48} height={48} loading="lazy" className="size-12 shrink-0 rounded-lg bg-film object-cover" />
                    ) : (
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-film">
                        <FamilySwatch family={l.family} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="d-code block text-lg">{l.code}</span>
                      <span className="block truncate text-sm text-graphite-2">
                        {l.brand} · {l.property ? `${l.property.kind} ${l.property.display}` : l.process}
                      </span>
                    </span>
                    <ArrowRight aria-hidden className="size-4 shrink-0 -translate-x-1 opacity-0 transition duration-300 group-hover:translate-x-0 group-hover:opacity-100 rtl:-scale-x-100" />
                  </Link>
                </div>
              );
            })}
          </Settle>
        </section>
      )}
    </div>
  );
}

/** A download button only for a verified PDF; otherwise an enquiry that asks for it (brief W03). */
function Datasheet({ p, enquire }: { p: Product; enquire: string }) {
  if (p.datasheet.state === "verified" && p.datasheet.url) {
    return (
      <div className="mt-6 flex flex-wrap gap-3">
        <a href={p.datasheet.url} target="_blank" rel="noreferrer" className={btnSecondary}>
          <FileText aria-hidden className="size-4" />
          View datasheet
        </a>
        <a href={p.datasheet.url} download className={btnSecondary}>
          <Download aria-hidden className="size-4" />
          Download PDF
        </a>
      </div>
    );
  }
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-seal bg-film/60 px-5 py-4">
      <p className="text-[0.95rem] text-graphite-2">
        <FileText aria-hidden className="me-2 inline size-4 align-[-2px]" />
        {p.datasheet.state === "provided-flag" ? "Arihant has the datasheet; it is not on the website yet." : p.datasheet.state === "na" ? "No datasheet listed for this grade." : "Datasheet not on the website yet."}
      </p>
      <Link href={`${enquire}&datasheet=1`} className="inline-flex min-h-11 items-center font-medium underline decoration-rim/60 underline-offset-[6px] hover:decoration-graphite">
        Ask for the datasheet
      </Link>
    </div>
  );
}
