"use client";

/*
 * Buyer/seller registration (brief F01): one form for the website popup and the
 * shareable exhibition page. No quantity; grade is optional. Browsing never needs it.
 *
 * - RegistrationForm: the form itself (source "website" or "exhibition").
 * - RegisterButton: header entry point that opens the form in a dialog.
 * - RegisterPrompt: a small dismissible card shown once per visitor after a short read;
 *   closing it (or the dialog) returns to normal browsing.
 */

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { fieldErrors, newIdempotencyKey, sendLead, type LeadInput } from "@/lib/leads";
import { company as firm } from "@/content/site";
import { Honeypot, IntentToggle, InterestsPicker, TextField } from "./lead-fields";
import { btnDose } from "./ui";
import { cn } from "@/lib/utils";

type V = { intent: "buy" | "sell" | ""; name: string; phone: string; company: string; city: string; gst: string; interests: string[]; grade: string; website: string };
const EMPTY: V = { intent: "", name: "", phone: "", company: "", city: "", gst: "", interests: [], grade: "", website: "" };

export function RegistrationForm({ source, onDone, compact }: { source: "website" | "exhibition"; onDone?: () => void; compact?: boolean }) {
  const [v, setV] = useState<V>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [msg, setMsg] = useState("");
  const [ref, setRef] = useState("");
  const key = useRef(""); // created on the first submit, then reused for retries
  const id = useId();
  const set = <K extends keyof V>(k: K) => (val: V[K]) => setV((s) => ({ ...s, [k]: val }));

  function payload(): LeadInput {
    return {
      kind: "registration",
      source,
      intent: v.intent as "buy" | "sell",
      name: v.name,
      phone: v.phone,
      company: v.company,
      city: v.city,
      gst: v.gst,
      interests: v.interests as LeadInput["interests"],
      grade: v.grade,
      page: typeof window !== "undefined" ? window.location.pathname : "",
      idempotencyKey: key.current || (key.current = newIdempotencyKey()),
      website: v.website,
    };
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (state === "sending") return;
    const errs = fieldErrors(payload());
    if (!v.intent) errs.intent = "Choose buy or sell";
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.getElementById(`${id}-${Object.keys(errs)[0]}`)?.focus();
      return;
    }
    setState("sending");
    const res = await sendLead(payload());
    if (res.ok) {
      setRef(res.ref);
      setState("sent");
      return;
    }
    setState("error");
    setMsg(res.error);
    if (res.errors) setErrors(Object.fromEntries(Object.entries(res.errors).map(([k, m]) => [k, m[0]])));
  }

  if (state === "sent") {
    return (
      <div role="status" className={cn(!compact && "sticker p-8 md:p-12")}>
        <p className="eyebrow">Registered · {ref}</p>
        <p className="d-h2 mt-4">Thank you, {v.name.split(" ")[0]}.</p>
        <p className="lead mt-4 max-w-lg">
          Arihant has your details as a {v.intent === "sell" ? "seller" : "buyer"}. {firm.contactPerson} or the team will call {v.phone}.
        </p>
        {source === "exhibition" ? (
          <button
            type="button"
            onClick={() => {
              setV(EMPTY);
              key.current = "";
              setState("idle");
            }}
            className="mt-6 inline-flex min-h-12 items-center rounded-full border border-rim/60 px-6 font-medium hover:border-graphite"
          >
            Register another visitor
          </button>
        ) : (
          onDone && (
            <button type="button" onClick={onDone} className="mt-6 inline-flex min-h-12 items-center rounded-full border border-rim/60 px-6 font-medium hover:border-graphite">
              Back to browsing
            </button>
          )
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className={cn("relative grid gap-5", !compact && "pouch px-6 py-8 md:px-8 md:py-10")}>
      {!compact && <div className="seal absolute inset-x-0 top-0" aria-hidden />}
      <IntentToggle id={`${id}-intent`} value={v.intent} onChange={set("intent")} error={errors.intent} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField id={`${id}-name`} label="Name" value={v.name} onChange={set("name")} error={errors.name} autoComplete="name" />
        <TextField id={`${id}-phone`} label="Mobile or WhatsApp" value={v.phone} onChange={set("phone")} error={errors.phone} type="tel" inputMode="tel" autoComplete="tel" />
        <TextField id={`${id}-company`} label="Company" value={v.company} onChange={set("company")} error={errors.company} autoComplete="organization" />
        <TextField id={`${id}-city`} label="City" value={v.city} onChange={set("city")} error={errors.city} autoComplete="address-level2" />
        <TextField id={`${id}-gst`} label="GSTIN" optional value={v.gst} onChange={set("gst")} error={errors.gst} maxLength={15} autoComplete="off" />
        <TextField id={`${id}-grade`} label="Grade you're after" optional value={v.grade} onChange={set("grade")} error={errors.grade} placeholder="e.g. H110MA" autoComplete="off" />
      </div>
      <InterestsPicker value={v.interests} onChange={set("interests")} />
      <Honeypot value={v.website} onChange={set("website")} />
      {state === "error" && (
        <p role="alert" className="font-medium text-error">
          {msg}
        </p>
      )}
      <button type="submit" disabled={state === "sending"} className={`${btnDose} w-full sm:w-fit disabled:opacity-60`}>
        {state === "sending" ? "Registering…" : state === "error" ? "Try again" : "Register"}
      </button>
      <p className="text-sm text-graphite-2">Browsing the catalogue never needs registration. Arihant uses these details only to call you back.</p>
    </form>
  );
}

/** Registration in a native modal dialog: Esc, the close button or a backdrop click closes it. */
function RegisterDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="site m-auto max-h-[92dvh] w-[min(40rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-seal bg-natural p-0 text-graphite shadow-2xl backdrop:bg-graphite/40"
      data-lenis-prevent
    >
      <div className="flex items-start justify-between gap-4 px-6 pt-6 md:px-8">
        <div>
          <p className="eyebrow">Register with Arihant</p>
          <h2 id={titleId} className="d-h2 mt-3">
            Buying or selling polymer?
          </h2>
        </div>
        <button type="button" onClick={onClose} className="flex size-11 shrink-0 items-center justify-center rounded-full border border-rim/60 hover:border-graphite" aria-label="Close">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <div className="px-6 pb-8 pt-6 md:px-8">{open && <RegistrationForm source="website" compact onDone={onClose} />}</div>
    </dialog>
  );
}

export function RegisterButton({ className, label = "Register" }: { className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener("arihant:register", onOpen);
    return () => window.removeEventListener("arihant:register", onOpen);
  }, []);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      <RegisterDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}

const PROMPT_KEY = "arihant-register-prompt";

/** A quiet, dismissible prompt, once per visitor. It never blocks the page. */
export function RegisterPrompt() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(PROMPT_KEY)) return;
    } catch {
      return;
    }
    if (window.location.pathname.startsWith("/exhibition") || window.location.pathname.startsWith("/contact")) return;
    const t = window.setTimeout(() => setShow(true), 25_000);
    return () => window.clearTimeout(t);
  }, []);
  const dismiss = () => {
    setShow(false);
    try {
      localStorage.setItem(PROMPT_KEY, String(Date.now()));
    } catch {}
  };
  if (!show) return null;
  return (
    <aside aria-label="Register with Arihant" className="fixed bottom-4 start-4 z-40 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-seal bg-label p-5 shadow-[0_24px_48px_-24px_oklch(23%_0.018_250/0.5)]">
      <button type="button" onClick={dismiss} className="absolute end-2 top-2 flex size-11 items-center justify-center rounded-full text-graphite-2 hover:text-graphite" aria-label="Dismiss">
        <X aria-hidden className="size-4" />
      </button>
      <p className="pe-8 font-medium">Buying or selling polymer?</p>
      <p className="mt-1 text-sm text-graphite-2">Register once and Arihant calls you with rates. Browsing stays open to everyone.</p>
      <button
        type="button"
        onClick={() => {
          dismiss();
          window.dispatchEvent(new Event("arihant:register"));
        }}
        className="mt-4 inline-flex min-h-11 items-center rounded-full bg-graphite px-5 text-sm font-medium text-label hover:bg-graphite/85"
      >
        Register as buyer or seller
      </button>
    </aside>
  );
}
