/*
 * One lead shape for every form on the site (brief F01, F02): the product enquiry, the
 * buyer/seller registration and the exhibition registration. Shared by the forms (for
 * inline errors) and /api/lead (the real validation).
 *
 * Field defaults proposed in the brief, awaiting Arbaaz's confirmation before release:
 *   required: intent, name, mobile/WhatsApp, company, city
 *   optional: GST, polymer interests (several), grade, quantity (enquiry only), note
 *   exhibition registration never asks for quantity.
 */

import { z } from "zod";

export const POLYMER_INTERESTS = ["PP", "HDPE", "LLDPE", "LDPE", "PS", "PVC", "PET", "EVA", "Other"] as const;

/** Indian GSTIN: 2-digit state, PAN, entity, Z, check character. */
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

const optionalText = (max: number) => z.string().trim().max(max).optional().default("");

export const leadSchema = z
  .object({
    kind: z.enum(["enquiry", "registration"]),
    intent: z.enum(["buy", "sell"], { error: "Choose buy or sell" }),
    source: z.enum(["website", "exhibition"]),
    name: z.string().trim().min(2, "Your name").max(80),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[\d\s-]{8,16}$/, "A mobile or WhatsApp number we can call"),
    company: z.string().trim().min(2, "Your company").max(120),
    city: z.string().trim().min(2, "Your city").max(80),
    gst: z
      .string()
      .trim()
      .toUpperCase()
      .max(15)
      .optional()
      .default("")
      .refine((v) => v === "" || GSTIN.test(v), "A 15-character GSTIN, or leave it blank"),
    interests: z.array(z.enum(POLYMER_INTERESTS)).max(POLYMER_INTERESTS.length).optional().default([]),
    grade: optionalText(120),
    productId: optionalText(120),
    quantity: z
      .string()
      .trim()
      .max(20)
      .optional()
      .default("")
      .refine((v) => v === "" || (/^\d+(\.\d+)?$/.test(v) && Number(v) > 0), "A number, or leave it blank"),
    unit: z.enum(["tonnes", "bags"]).optional().default("tonnes"),
    note: optionalText(800),
    /** Page the lead came from, e.g. /products/mi3530-reliance. */
    page: optionalText(200),
    /** One key per submission attempt; repeated taps resend the same key and are recorded once. */
    idempotencyKey: z.string().trim().min(8).max(64),
    website: z.string().optional().default(""), // honeypot
  })
  .superRefine((v, ctx) => {
    if (v.source === "exhibition" && v.quantity) ctx.addIssue({ code: "custom", path: ["quantity"], message: "Exhibition registration does not take a quantity" });
  });

export type LeadInput = z.input<typeof leadSchema>;
export type Lead = z.output<typeof leadSchema>;

/** First error message per field, for inline form errors. */
export function fieldErrors(input: unknown, only?: readonly string[]): Record<string, string> {
  const r = leadSchema.safeParse(input);
  const errs: Record<string, string> = {};
  if (r.success) return errs;
  for (const issue of r.error.issues) {
    const k = String(issue.path[0]);
    if (k === "idempotencyKey" || k === "kind" || k === "source") continue;
    if ((!only || only.includes(k)) && !errs[k]) errs[k] = issue.message;
  }
  return errs;
}

export function newIdempotencyKey() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export type LeadResponse = { ok: true; ref: string; duplicate?: boolean; delivered: string[] } | { ok: false; error: string; errors?: Record<string, string[]> };

/** Client helper: POST a lead. Never throws; network failures come back as a recoverable error. */
export async function sendLead(input: LeadInput): Promise<LeadResponse> {
  try {
    const res = await fetch("/api/lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
    const data = (await res.json().catch(() => null)) as LeadResponse | null;
    if (!data) return { ok: false, error: "The server did not answer. Your details are still here: try again, or call us." };
    return data;
  } catch {
    return { ok: false, error: "Could not reach Arihant. Check your connection and try again. Your details are still here." };
  }
}
