import type { Metadata } from "next";
import { company } from "@/content/site";
import { RegistrationForm } from "@/components/site/registration";
import { SettleWords } from "@/components/site/rise";

export const metadata: Metadata = {
  title: "Exhibition registration",
  description: `Met ${company.name} at the exhibition? Register as a buyer or seller of polymer granules in under a minute.`,
  alternates: { canonical: "/exhibition" },
};

/** Shareable exhibition route (brief F01): open on a stall tablet or via a QR code. No quantity asked. */
export default function ExhibitionPage() {
  return (
    <div className="frame grid grid-cols-1 gap-12 pb-24 pt-14 md:pb-32 md:pt-20 lg:grid-cols-12 lg:gap-16">
      <div className="lg:col-span-5">
        <p className="eyebrow settle">Exhibition</p>
        <h1 className="d-h1 mt-6">
          <SettleWords text="Register with Arihant Polymer." delay={0.1} />
        </h1>
        <p className="lead settle mt-6 max-w-md" style={{ "--d": "0.5s" } as React.CSSProperties}>
          Tell us whether you buy or sell, and how to reach you. No grade or quantity needed today. {company.contactPerson} or the team will call you after the show.
        </p>
        <p className="settle mt-8 text-graphite-2" style={{ "--d": "0.6s" } as React.CSSProperties}>
          Or call{" "}
          <a href={`tel:${company.phone.tel}`} className="font-medium text-graphite underline decoration-rim/60 underline-offset-4">
            {company.phone.display}
          </a>
          .
        </p>
      </div>
      <div className="settle min-w-0 lg:col-span-7" style={{ "--d": "0.45s" } as React.CSSProperties}>
        <RegistrationForm source="exhibition" />
      </div>
    </div>
  );
}
