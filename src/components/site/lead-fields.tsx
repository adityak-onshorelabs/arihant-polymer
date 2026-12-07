"use client";

/* Shared inputs for the enquiry and registration forms: labelled, with inline errors. */

import type { InputHTMLAttributes } from "react";
import { POLYMER_INTERESTS } from "@/lib/leads";
import { cn } from "@/lib/utils";
import { field as fieldCls } from "./ui";

export function TextField({
  id,
  label,
  value,
  onChange,
  error,
  optional,
  ...rest
}: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; optional?: boolean } & Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "id">) {
  return (
    <div>
      <label htmlFor={id} className="meta">
        {label}
        {optional && <span className="font-normal"> (optional)</span>}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-err` : undefined}
        aria-required={!optional}
        className={`${fieldCls} mt-2 h-13 aria-invalid:border-error`}
        {...rest}
      />
      {error && (
        <p id={`${id}-err`} className="mt-1.5 text-sm font-medium text-error">
          {error}
        </p>
      )}
    </div>
  );
}

export function IntentToggle({ value, onChange, error, id }: { value: "buy" | "sell" | ""; onChange: (v: "buy" | "sell") => void; error?: string; id: string }) {
  return (
    <fieldset aria-describedby={error ? `${id}-err` : undefined}>
      <legend className="meta">I want to</legend>
      <div role="radiogroup" aria-label="I want to" className="mt-2 grid grid-cols-2 gap-2">
        {(
          [
            ["buy", "Buy polymer"],
            ["sell", "Sell polymer"],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={cn(
              "min-h-13 rounded-xl border px-4 text-start text-[1rem] font-medium transition-colors",
              value === v ? "border-graphite bg-graphite text-label" : "border-rim/70 bg-label text-graphite hover:border-graphite",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {error && (
        <p id={`${id}-err`} className="mt-1.5 text-sm font-medium text-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export function InterestsPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset>
      <legend className="meta">
        Polymers you deal in <span className="font-normal">(optional, pick any)</span>
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {POLYMER_INTERESTS.map((p) => {
          const on = value.includes(p);
          return (
            <button
              key={p}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== p) : [...value, p])}
              className={cn("min-h-11 rounded-full border px-4 text-[0.95rem] font-medium transition-colors", on ? "border-graphite bg-graphite text-label" : "border-rim/60 text-graphite hover:border-graphite")}
            >
              {p}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Off-screen honeypot field; bots fill it, people never see it. */
export function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div aria-hidden className="absolute -start-[9999px]">
      <label>
        Website
        <input tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}
