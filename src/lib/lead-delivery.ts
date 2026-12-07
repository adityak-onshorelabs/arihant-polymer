/*
 * Where leads go (brief F02). The destination has not been agreed yet, so delivery is
 * pluggable and every configured channel is tried:
 *
 *   LEAD_WEBHOOK_URL   POST the lead as JSON (Google Sheets Apps Script, Zapier, a CRM).
 *                      LEAD_WEBHOOK_SECRET, if set, is sent as the X-Lead-Secret header.
 *   RESEND_API_KEY +   email via Resend (the site's existing setup).
 *   ENQUIRY_TO + ENQUIRY_FROM
 *   LEAD_STORE_FILE    append one JSON line per lead to this file. In development it
 *                      defaults to .data/leads.jsonl (gitignored). Not durable on
 *                      serverless hosts, so production should use a webhook or email.
 *
 * A lead counts as received only when at least one channel accepts it. With nothing
 * configured in production the API answers 503 and the form keeps the visitor's input.
 */

import { appendFile, mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Lead } from "./leads";

export interface StoredLead extends Omit<Lead, "website" | "idempotencyKey"> {
  ref: string;
  receivedAt: string;
  idempotencyKey: string;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function storeFile() {
  if (process.env.LEAD_STORE_FILE) return process.env.LEAD_STORE_FILE;
  if (process.env.NODE_ENV !== "production" || process.env.ENQUIRY_LOG_ONLY === "1") return join(/*turbopackIgnore: true*/ process.cwd(), ".data", "leads.jsonl");
  return null;
}

export function channels() {
  const out: string[] = [];
  if (process.env.LEAD_WEBHOOK_URL) out.push("webhook");
  if (process.env.RESEND_API_KEY && process.env.ENQUIRY_TO && process.env.ENQUIRY_FROM) out.push("email");
  if (storeFile()) out.push("file");
  return out;
}

/** Look up an earlier lead with the same idempotency key in the file store. */
export async function findStored(key: string): Promise<StoredLead | null> {
  const file = storeFile();
  if (!file) return null;
  try {
    const text = await readFile(/*turbopackIgnore: true*/ file, "utf8");
    for (const line of text.split("\n").reverse()) {
      if (!line.includes(key)) continue;
      const rec = JSON.parse(line) as StoredLead;
      if (rec.idempotencyKey === key) return rec;
    }
  } catch {}
  return null;
}

function subject(l: StoredLead) {
  const who = l.intent === "sell" ? "Seller" : "Buyer";
  if (l.kind === "registration") return `${l.source === "exhibition" ? "Exhibition" : "Website"} registration: ${who}, ${l.company}, ${l.city}`;
  return `${who} enquiry: ${l.grade || "no grade"}${l.quantity ? `, ${l.quantity} ${l.unit}` : ""} (${l.city})`;
}

function rows(l: StoredLead): [string, string][] {
  return [
    ["Reference", l.ref],
    ["Type", `${l.kind} · ${l.intent === "sell" ? "wants to sell" : "wants to buy"} · source ${l.source}`],
    ["Grade", l.grade],
    ["Product ID", l.productId],
    ["Quantity", l.quantity ? `${l.quantity} ${l.unit}` : ""],
    ["Polymer interests", l.interests.join(", ")],
    ["Name", l.name],
    ["Mobile / WhatsApp", l.phone],
    ["Company", l.company],
    ["City", l.city],
    ["GST", l.gst],
    ["Note", l.note],
    ["Page", l.page],
    ["Received", l.receivedAt],
  ];
}

async function toWebhook(l: StoredLead) {
  const url = process.env.LEAD_WEBHOOK_URL!;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.LEAD_WEBHOOK_SECRET) headers["X-Lead-Secret"] = process.env.LEAD_WEBHOOK_SECRET;
  const res = await fetch(url, { method: "POST", headers, body: JSON.stringify({ ...l, subject: subject(l) }), signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`webhook ${res.status}`);
}

async function toEmail(l: StoredLead) {
  const html = `<h2>${esc(subject(l))}</h2><table>${rows(l)
    .map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td>${esc(v || "-")}</td></tr>`)
    .join("")}</table>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.ENQUIRY_FROM, to: process.env.ENQUIRY_TO, subject: subject(l), html }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`email ${res.status}`);
}

async function toFile(l: StoredLead) {
  const file = storeFile()!;
  await mkdir(/*turbopackIgnore: true*/ dirname(file), { recursive: true });
  await appendFile(/*turbopackIgnore: true*/ file, JSON.stringify(l) + "\n", "utf8");
}

/** Try every configured channel; returns the ones that accepted the lead. */
export async function deliver(l: StoredLead): Promise<{ delivered: string[]; failed: string[] }> {
  const jobs: [string, () => Promise<void>][] = [];
  for (const c of channels()) jobs.push([c, c === "webhook" ? () => toWebhook(l) : c === "email" ? () => toEmail(l) : () => toFile(l)]);
  const results = await Promise.allSettled(jobs.map(([, f]) => f()));
  const delivered: string[] = [];
  const failed: string[] = [];
  results.forEach((r, i) => (r.status === "fulfilled" ? delivered : failed).push(jobs[i][0]));
  if (failed.length) console.error(`[lead ${l.ref}] delivery failed: ${failed.join(", ")}`, results.filter((r) => r.status === "rejected").map((r) => String((r as PromiseRejectedResult).reason)));
  return { delivered, failed };
}
