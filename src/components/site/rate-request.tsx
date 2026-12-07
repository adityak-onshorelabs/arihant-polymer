"use client";

/*
 * Enquiry form (brief F01, F02).
 * Adapted from Watermelon UI `progressive-input-stack`
 * (reference/watermelon/progressive-input-stack.tsx): finished steps stack above the
 * active one as compact, editable strips. Real labels, inline errors, focus moving to
 * the new step heading, honeypot.
 *
 * Grade, product and quantity arrive from the product page or the quantity tool and are
 * kept. Quantity is optional. Input survives a failed send; one idempotency key per
 * enquiry means repeated taps are recorded once.
 */

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Check, Pencil } from "lucide-react";
import { fieldErrors, newIdempotencyKey, sendLead, type LeadInput } from "@/lib/leads";
import { company as firm } from "@/content/site";
import { Honeypot, IntentToggle, InterestsPicker, TextField } from "./lead-fields";
import { btnDose, btnPrimary, field as fieldCls } from "./ui";

type Values = {
  intent: "buy" | "sell" | "";
  grade: string;
  productId: string;
  quantity: string;
  unit: "tonnes" | "bags";
  interests: string[];
  name: string;
  phone: string;
  company: string;
  city: string;
  gst: string;
  note: string;
  website: string;
};

const STEPS = [
  { title: "What you need", fields: ["intent", "grade", "quantity"] },
  { title: "Your details", fields: ["name", "phone", "company", "city", "gst"] },
] as const;

export function RateRequest({
  initialGrade,
  initialProductId,
  initialQuantity,
  initialUnit = "tonnes",
  initialNote,
}: {
  initialGrade?: string;
  initialProductId?: string;
  initialQuantity?: string;
  initialUnit?: "tonnes" | "bags";
  initialNote?: string;
}) {
  const [step, setStep] = useState(0);
  const [v, setV] = useState<Values>({
    intent: "buy",
    grade: initialGrade ?? "",
    productId: initialProductId ?? "",
    quantity: initialQuantity ?? "",
    unit: initialUnit,
    interests: [],
    name: "",
    phone: "",
    company: "",
    city: "",
    gst: "",
    note: initialNote ?? "",
    website: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [serverMsg, setServerMsg] = useState("");
  const [ref, setRef] = useState("");
  const key = useRef(""); // created on the first submit, then reused for retries
  const prevStep = useRef(step);
  const headRefs = useRef<(HTMLHeadingElement | null)[]>([]);
  const id = useId();

  useEffect(() => {
    if (prevStep.current !== step) headRefs.current[step]?.focus();
    prevStep.current = step;
  }, [step]);

  const set = <K extends keyof Values>(k: K) => (val: Values[K]) => setV((s) => ({ ...s, [k]: val }));

  function payload(): LeadInput {
    return {
      kind: "enquiry",
      source: "website",
      intent: v.intent as "buy" | "sell",
      name: v.name,
      phone: v.phone,
      company: v.company,
      city: v.city,
      gst: v.gst,
      interests: v.interests as LeadInput["interests"],
      grade: v.grade,
      productId: v.productId,
      quantity: v.quantity,
      unit: v.unit,
      note: v.note,
      page: typeof window !== "undefined" ? window.location.pathname + window.location.search : "",
      idempotencyKey: key.current || (key.current = newIdempotencyKey()),
      website: v.website,
    };
  }

  function validate(fields: readonly string[]) {
    const errs = fieldErrors(payload(), fields);
    if (fields.includes("intent") && !v.intent) errs.intent = "Choose buy or sell";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function next(e: FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    if (!validate(STEPS[step].fields)) return;
    if (step < STEPS.length - 1) setStep(step + 1);
    else void submit();
  }

  async function submit() {
    setState("sending");
    const res = await sendLead(payload());
    if (res.ok) {
      // Demo bridge: show this request in the platform demo's enquiry inbox (same browser only).
      try {
        const k = "arihant-demo-site-leads";
        const list = JSON.parse(localStorage.getItem(k) ?? "[]");
        list.push({ grade: v.grade, quantity: v.quantity, unit: v.unit, deliverTo: v.city, name: v.name, company: v.company });
        localStorage.setItem(k, JSON.stringify(list));
      } catch {}
      setRef(res.ref);
      setState("sent");
      return;
    }
    setState("error");
    setServerMsg(res.error);
    if (res.errors) {
      const errs: Record<string, string> = {};
      for (const [k, m] of Object.entries(res.errors)) errs[k] = m[0];
      setErrors(errs);
      if (STEPS[0].fields.some((f) => errs[f])) setStep(0);
    }
  }

  if (state === "sent") {
    return (
      <div className="sticker p-8 md:p-12" role="status">
        <p className="eyebrow">Sent · {ref}</p>
        <p className="d-h2 mt-5">{v.grade ? `Enquiry for ${v.grade} received.` : "Enquiry received."}</p>
        <p className="lead mt-5 max-w-lg">
          {firm.contactPerson} or the Arihant team will come back to you on {v.phone}. For anything urgent call {firm.phone.display}.
        </p>
      </div>
    );
  }

  const summary = [
    [v.intent === "sell" ? "Selling" : "Buying", v.grade || "any grade", v.quantity ? `${v.quantity} ${v.unit}` : ""].filter(Boolean).join(" · "),
    v.name ? `${v.name}, ${v.company}, ${v.city}` : "",
  ];

  return (
    <form onSubmit={next} noValidate className="pouch relative">
      <div className="seal" aria-hidden />
      {STEPS.map((s, i) => {
        if (i < step) {
          return (
            <div key={s.title} className="flex items-center gap-3 border-b border-seal bg-film-2 px-6 py-3 md:px-8">
              <Check aria-hidden className="size-4 text-graphite" />
              <span className="meta hidden w-36 shrink-0 sm:block">{s.title}</span>
              <span className="min-w-0 flex-1 truncate">{summary[i]}</span>
              <button type="button" onClick={() => setStep(i)} className="flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-graphite-2 hover:text-graphite">
                <Pencil aria-hidden className="size-3.5" />
                Edit<span className="sr-only"> {s.title}</span>
              </button>
            </div>
          );
        }
        if (i > step) {
          return (
            <div key={s.title} className="flex items-center gap-4 border-b border-seal px-6 py-4 text-graphite-2 last:border-b-0 md:px-8">
              <span className="meta tabular-nums">0{i + 1}</span>
              <span>{s.title}</span>
            </div>
          );
        }
        return (
          <fieldset key={s.title} className="min-w-0 border-b border-seal px-6 py-8 last:border-b-0 md:px-8 md:py-10">
            <legend className="sr-only">{s.title}</legend>
            <h2
              ref={(el) => {
                headRefs.current[i] = el;
              }}
              tabIndex={-1}
              className="d-h3 flex items-baseline gap-4 outline-none"
            >
              <span className="meta tabular-nums">0{i + 1}</span>
              {s.title}
            </h2>
            <div className="mt-7 grid gap-5">
              {i === 0 && (
                <>
                  <IntentToggle id={`${id}-intent`} value={v.intent} onChange={set("intent")} error={errors.intent} />
                  <TextField id={`${id}-grade`} label="Grade code, brand or product" optional value={v.grade} onChange={(g) => setV((x) => ({ ...x, grade: g, productId: g === initialGrade ? x.productId : "" }))} error={errors.grade} placeholder="e.g. MI3530 Reliance" autoComplete="off" />
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
                    <TextField id={`${id}-quantity`} label="Quantity" optional value={v.quantity} onChange={set("quantity")} error={errors.quantity} inputMode="decimal" placeholder="e.g. 10" />
                    <div role="radiogroup" aria-label="Unit" className={`flex h-13 rounded-xl border border-rim/60 p-1 ${errors.quantity ? "mb-7" : ""}`}>
                      {(["tonnes", "bags"] as const).map((u) => (
                        <button
                          key={u}
                          type="button"
                          role="radio"
                          aria-checked={v.unit === u}
                          onClick={() => set("unit")(u)}
                          className={`rounded-lg px-4 text-[0.95rem] font-medium transition-colors ${v.unit === u ? "bg-graphite text-label" : "text-graphite-2 hover:text-graphite"}`}
                        >
                          {u}
                        </button>
                      ))}
                    </div>
                  </div>
                  <InterestsPicker value={v.interests} onChange={set("interests")} />
                </>
              )}
              {i === 1 && (
                <>
                  <TextField id={`${id}-name`} label="Your name" value={v.name} onChange={set("name")} error={errors.name} autoComplete="name" />
                  <TextField id={`${id}-phone`} label="Mobile or WhatsApp" value={v.phone} onChange={set("phone")} error={errors.phone} type="tel" autoComplete="tel" inputMode="tel" />
                  <TextField id={`${id}-company`} label="Company" value={v.company} onChange={set("company")} error={errors.company} autoComplete="organization" />
                  <TextField id={`${id}-city`} label={v.intent === "sell" ? "City" : "City (delivery)"} value={v.city} onChange={set("city")} error={errors.city} autoComplete="address-level2" placeholder="e.g. Vapi" />
                  <TextField id={`${id}-gst`} label="GSTIN" optional value={v.gst} onChange={set("gst")} error={errors.gst} autoComplete="off" maxLength={15} />
                  <div>
                    <label htmlFor={`${id}-note`} className="meta">
                      Anything else <span className="font-normal">(optional)</span>
                    </label>
                    <textarea id={`${id}-note`} value={v.note} onChange={(e) => set("note")(e.target.value)} rows={3} className={`${fieldCls} mt-2 py-3`} />
                  </div>
                  <Honeypot value={v.website} onChange={set("website")} />
                </>
              )}
            </div>
            {state === "error" && i === step && (
              <p className="mt-5 font-medium text-error" role="alert">
                {serverMsg}
              </p>
            )}
            <button type="submit" disabled={state === "sending"} aria-disabled={state === "sending"} className={`${i < STEPS.length - 1 ? btnPrimary : btnDose} mt-8 disabled:opacity-60`}>
              {i < STEPS.length - 1 ? "Next" : state === "sending" ? "Sending…" : state === "error" ? "Try again" : "Send enquiry"}
            </button>
          </fieldset>
        );
      })}
    </form>
  );
}
