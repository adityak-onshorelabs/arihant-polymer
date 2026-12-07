"use client";

/*
 * Ask Arihant: a small panel that answers from the published catalogue (brief A01, A02).
 * Answers come from /api/ask; each named grade links to its product page. A failed
 * request keeps the question, offers Retry and an enquiry that carries the question.
 */

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ArrowUp, MessageSquareText, RotateCcw, X } from "lucide-react";
import type { AskAnswer } from "@/lib/ask";
import { cn } from "@/lib/utils";

const SUGGESTED = ["MI3530", "Reliance raffia grades", "PP homopolymer with MFI around 12", "PET bottle grade", "Which grade for crates?", "HDPE pipe grades"];

type Turn = { id: number; q: string; state: "loading" | "done" | "error"; answer?: AskAnswer; error?: string };

export function AskArihant() {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const busy = turns.some((t) => t.state === "loading");
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const seq = useRef(0);
  const titleId = useId();

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" });
  }, [turns]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function run(question: string, id?: number) {
    const tid = id ?? ++seq.current;
    setTurns((ts) => (id ? ts.map((t) => (t.id === id ? { ...t, state: "loading", error: undefined } : t)) : [...ts, { id: tid, q: question, state: "loading" }]));
    try {
      const res = await fetch("/api/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: question }), signal: AbortSignal.timeout(12000) });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) throw new Error(data?.error ?? "The catalogue did not answer.");
      setTurns((ts) => ts.map((t) => (t.id === tid ? { ...t, state: "done", answer: data.answer } : t)));
    } catch (e) {
      const msg = e instanceof Error && e.message && !/abort|fetch|network|timed? ?out/i.test(e.message) ? e.message : "Could not reach the catalogue just now.";
      setTurns((ts) => ts.map((t) => (t.id === tid ? { ...t, state: "error", error: msg } : t)));
    }
  }

  function submit(e?: FormEvent, text?: string) {
    e?.preventDefault();
    const question = (text ?? q).trim();
    if (!question || busy) return;
    setQ("");
    void run(question);
  }

  return (
    <>
      <button
        ref={btn}
        type="button"
        aria-expanded={open}
        aria-controls={titleId}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "fixed bottom-4 end-4 z-40 inline-flex min-h-13 min-w-13 items-center justify-center gap-2 rounded-full bg-dose font-medium text-on-dose shadow-[0_18px_36px_-18px_oklch(37%_0.12_256/0.8)] transition-colors hover:bg-dose-deep sm:min-h-12 sm:px-5",
          open && "max-sm:hidden",
        )}
      >
        <MessageSquareText aria-hidden className="size-5" />
        <span className="max-sm:sr-only">Ask Arihant</span>
      </button>

      {open && (
        <section
          id={titleId}
          role="dialog"
          aria-modal="false"
          aria-label="Ask Arihant about grades"
          className="fixed inset-x-2 bottom-2 z-50 flex max-h-[85dvh] flex-col overflow-hidden rounded-2xl border border-seal bg-natural shadow-[0_30px_60px_-30px_oklch(27%_0.008_262/0.6)] sm:inset-x-auto sm:bottom-20 sm:end-4 sm:w-[26rem] sm:max-h-[min(40rem,80dvh)]"
          data-lenis-prevent
        >
          <header className="flex items-start justify-between gap-3 border-b border-seal bg-label px-5 py-4">
            <div>
              <p className="font-semibold">Ask Arihant</p>
              <p className="text-sm text-graphite-2">Answers from Arihant&apos;s published grade list. No prices or stock online.</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close Ask Arihant" className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-film">
              <X aria-hidden className="size-5" />
            </button>
          </header>

          <div ref={log} className="flex-1 space-y-5 overflow-y-auto px-5 py-4" aria-live="polite">
            {turns.length === 0 && (
              <div>
                <p className="text-[0.95rem] text-graphite-2">Ask about a grade code, a brand, a polymer group or an MFI range.</p>
                <ul className="mt-3 flex flex-wrap gap-2" aria-label="Suggested questions">
                  {SUGGESTED.map((s) => (
                    <li key={s}>
                      <button type="button" onClick={() => submit(undefined, s)} className="min-h-11 rounded-full border border-rim/60 bg-label px-3.5 text-sm hover:border-graphite">
                        {s}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {turns.map((t) => (
              <div key={t.id} className="space-y-2">
                <p className="ms-auto w-fit max-w-[85%] rounded-2xl rounded-ee-sm bg-graphite px-4 py-2.5 text-[0.95rem] text-label">{t.q}</p>
                {t.state === "loading" && (
                  <p className="text-sm text-graphite-2" role="status">
                    Looking in the catalogue…
                  </p>
                )}
                {t.state === "error" && (
                  <div className="rounded-2xl border border-seal bg-label px-4 py-3" role="alert">
                    <p className="text-[0.95rem]">{t.error} Your question is kept.</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" onClick={() => run(t.q, t.id)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-rim/60 px-4 text-sm font-medium hover:border-graphite">
                        <RotateCcw aria-hidden className="size-4" />
                        Retry
                      </button>
                      <Link href={`/contact?note=${encodeURIComponent(`Asked Ask Arihant: ${t.q}`)}`} onClick={() => setOpen(false)} className="inline-flex min-h-11 items-center rounded-full bg-graphite px-4 text-sm font-medium text-label">
                        Send as an enquiry
                      </Link>
                    </div>
                  </div>
                )}
                {t.state === "done" && t.answer && <Answer a={t.answer} onAsk={(s) => submit(undefined, s)} onNavigate={() => setOpen(false)} />}
              </div>
            ))}
          </div>

          <form onSubmit={submit} className="flex items-center gap-2 border-t border-seal bg-label px-3 py-3">
            <label htmlFor={`${titleId}-q`} className="sr-only">
              Your question
            </label>
            <input
              ref={input}
              id={`${titleId}-q`}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              maxLength={300}
              placeholder="e.g. HDPE blow moulding grades"
              autoComplete="off"
              className="h-12 min-w-0 flex-1 rounded-full border border-rim/60 bg-natural px-4 text-[1rem] outline-none focus-visible:border-graphite"
            />
            <button type="submit" disabled={busy || !q.trim()} aria-label="Ask" className="flex size-12 shrink-0 items-center justify-center rounded-full bg-dose text-on-dose hover:bg-dose-deep disabled:opacity-50">
              <ArrowUp aria-hidden className="size-5" />
            </button>
          </form>
        </section>
      )}
    </>
  );
}

function Answer({ a, onAsk, onNavigate }: { a: AskAnswer; onAsk: (q: string) => void; onNavigate: () => void }) {
  return (
    <div className="rounded-2xl rounded-es-sm border border-seal bg-label px-4 py-3">
      <p className="text-[0.95rem] leading-relaxed">{a.text}</p>
      {a.matches.length > 0 && (
        <ul className="mt-3 divide-y divide-seal border-y border-seal">
          {a.matches.map((m) => (
            <li key={m.url} className="py-2.5">
              <Link href={m.url} onClick={onNavigate} className="group block">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="d-code text-lg underline decoration-transparent underline-offset-4 group-hover:decoration-graphite">{m.code}</span>
                  <span className="text-sm text-graphite-2">
                    {m.brand} · {m.polymer}
                  </span>
                </span>
                <span className="block text-sm text-graphite-2">
                  {m.groups.length ? `${m.groups.join(", ")} · ` : ""}
                  {m.property}
                </span>
                <span className="block text-xs text-graphite-2/90">Matched on {m.why}</span>
              </Link>
              {m.datasheetUrl && (
                <a href={m.datasheetUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-sm font-medium underline underline-offset-4">
                  Datasheet (PDF)
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {a.browse && (
          <Link href={a.browse.href} onClick={onNavigate} className="inline-flex min-h-11 items-center rounded-full border border-rim/60 px-4 text-sm font-medium hover:border-graphite">
            {a.browse.label}
            {a.total > a.matches.length ? ` (${a.total})` : ""}
          </Link>
        )}
        <Link href={a.handoff.href} onClick={onNavigate} className="inline-flex min-h-11 items-center rounded-full bg-graphite px-4 text-sm font-medium text-label hover:bg-graphite/85">
          {a.handoff.label}
        </Link>
      </div>
      {a.suggestions && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Try asking">
          {a.suggestions.map((s) => (
            <li key={s}>
              <button type="button" onClick={() => onAsk(s)} className="min-h-11 rounded-full border border-rim/60 px-3.5 text-sm hover:border-graphite">
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
