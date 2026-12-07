import { NextResponse } from "next/server";
import { leadSchema, type LeadResponse } from "@/lib/leads";
import { channels, deliver, findStored, type StoredLead } from "@/lib/lead-delivery";
import { clientKey, rateLimit } from "@/lib/rate-limit";

/** Recently accepted submissions by idempotency key, so a repeated tap is recorded once. */
const recent = new Map<string, { ref: string; delivered: string[]; at: number }>();

function reference() {
  const d = new Date();
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  return `AP-${ymd}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

export async function POST(request: Request) {
  const limit = rateLimit(`lead:${clientKey(request)}`, Number(process.env.LEAD_RATE_LIMIT) || 8, 10 * 60_000);
  if (!limit.ok) {
    return NextResponse.json<LeadResponse>({ ok: false, error: "Too many submissions from this connection. Please wait a few minutes or call us." }, { status: 429, headers: { "Retry-After": String(limit.retryAfter) } });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json<LeadResponse>({ ok: false, error: "Invalid request" }, { status: 400 });
  }

  const parsed = leadSchema.safeParse(body);
  if (!parsed.success) {
    const errors: Record<string, string[]> = {};
    for (const i of parsed.error.issues) (errors[String(i.path[0])] ??= []).push(i.message);
    return NextResponse.json<LeadResponse>({ ok: false, error: "Please check the highlighted fields.", errors }, { status: 422 });
  }
  const { website, ...lead } = parsed.data;
  if (website) return NextResponse.json<LeadResponse>({ ok: true, ref: "AP-0", delivered: [] }); // honeypot: drop silently

  // Same submission again (double tap, retry after a slow network): answer with the first result.
  const seen = recent.get(lead.idempotencyKey) ?? (await findStored(lead.idempotencyKey));
  if (seen) return NextResponse.json<LeadResponse>({ ok: true, ref: seen.ref, duplicate: true, delivered: "delivered" in seen ? seen.delivered : ["file"] });

  if (channels().length === 0) {
    return NextResponse.json<LeadResponse>({ ok: false, error: "Online enquiries are not switched on yet. Please call or WhatsApp us; your details are still in the form." }, { status: 503 });
  }

  const stored: StoredLead = { ...lead, ref: reference(), receivedAt: new Date().toISOString() };
  // Hold the key while delivering, so a second tap arriving mid-flight is not delivered twice.
  recent.set(lead.idempotencyKey, { ref: stored.ref, delivered: [], at: Date.now() });
  const { delivered } = await deliver(stored);
  if (delivered.length === 0) {
    recent.delete(lead.idempotencyKey);
    return NextResponse.json<LeadResponse>({ ok: false, error: "We could not record this just now. Your details are still here: try again, or call us." }, { status: 502 });
  }
  recent.set(lead.idempotencyKey, { ref: stored.ref, delivered, at: Date.now() });
  if (recent.size > 2000) for (const [k, v] of recent) if (Date.now() - v.at > 3_600_000) recent.delete(k);
  return NextResponse.json<LeadResponse>({ ok: true, ref: stored.ref, delivered });
}
