import { NextResponse } from "next/server";
import { z } from "zod";
import { ask } from "@/lib/ask";
import { products } from "@/content/products";
import { clientKey, rateLimit } from "@/lib/rate-limit";

const body = z.object({ q: z.string().max(500) });

export async function POST(request: Request) {
  const limit = rateLimit(`ask:${clientKey(request)}`, 20, 60_000);
  if (!limit.ok) {
    return NextResponse.json({ ok: false, error: "Too many questions in a minute. Please wait a moment." }, { status: 429, headers: { "Retry-After": String(limit.retryAfter) } });
  }
  let parsed;
  try {
    parsed = body.safeParse(await request.json());
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request" }, { status: 400 });
  }
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Ask in 500 characters or fewer." }, { status: 422 });
  return NextResponse.json({ ok: true, answer: ask(parsed.data.q, products) });
}
