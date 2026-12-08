"use client";

import { useState } from "react";
import { Button, CardTitle, Field, inputClass } from "./ui";

type Api = (path: string, init?: RequestInit) => Promise<unknown>;
type Answer = {
  message: string; currency: string; start: string | null; end: string | null;
  previous_start: string | null; previous_end: string | null;
  figures: { label: string; amount: string; previous_amount: string | null }[];
};

export function WorkspaceQuestion({ api }: { api: Api }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function ask(text: string) {
    if (!text.trim() || pending) return;
    setQuestion(text); setPending(true); setError(""); setAnswer(null);
    try {
      setAnswer(await api("/api/assistant/query", { method: "POST", body: JSON.stringify({ text }) }) as Answer);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load an answer.");
    } finally {
      setPending(false);
    }
  }
  return <section className="card p-5 sm:p-6">
    <CardTitle title="Ask your ledger" subtitle="Explore recorded cash flow, revenue and spending by period." />
    <form className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end" onSubmit={event => { event.preventDefault(); void ask(question); }}>
      <Field label="Financial question"><input className={inputClass} value={question} onChange={event => setQuestion(event.target.value)}
        maxLength={400} minLength={2} required placeholder="How much did we spend last month?" /></Field>
      <Button type="submit" disabled={pending || question.trim().length < 2}>{pending ? "Calculating…" : "Ask question"}</Button>
    </form>
    <div className="mt-3 flex flex-wrap gap-2">{["Summarize cash flow this month", "Largest expense last month"].map(example =>
      <Button key={example} type="button" variant="secondary" disabled={pending} onClick={() => void ask(example)}>{example}</Button>)}</div>
    {error && <p role="alert" className="mt-4 text-sm text-red-600 dark:text-red-300">{error}</p>}
    <div aria-live="polite" aria-busy={pending}>{answer && <div className="mt-5 border-t border-[var(--line)] pt-4">
      <p className="text-sm">{answer.message}</p>
      {answer.start && <p className="mt-1 text-xs text-[var(--muted)]">{answer.start} – {answer.end}</p>}
      <dl className="mt-3 grid gap-3 sm:grid-cols-3">{answer.figures.map(row => <div key={row.label}>
        <dt className="text-xs text-[var(--muted)]">{row.label}</dt>
        <dd className="break-words text-lg font-semibold tabular-nums">{answer.currency} {row.amount}</dd>
        {row.previous_amount !== null && <dd className="text-xs text-[var(--muted)]">{answer.previous_start} – {answer.previous_end}<br />{answer.currency} {row.previous_amount}</dd>}
      </div>)}</dl>
    </div>}</div>
  </section>;
}

export function ProfileForm({ name, email, api, onSaved }: {
  name: string; email: string; api: Api; onSaved: (name: string) => void;
}) {
  const [draft, setDraft] = useState(name);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  return <form className="card grid max-w-3xl gap-4 p-5" onSubmit={async event => {
    event.preventDefault(); setPending(true); setNotice("");
    try {
      const updated = await api("/api/auth/me", { method: "PATCH", body: JSON.stringify({ name: draft }) }) as { name: string };
      onSaved(updated.name); setDraft(updated.name); setNotice("Profile saved.");
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not save your name.");
    } finally {
      setPending(false);
    }
  }}>
    <CardTitle title="Your profile" subtitle={email} />
    <Field label="Display name"><input className={inputClass} value={draft} onChange={event => setDraft(event.target.value)} required minLength={2} maxLength={120} autoComplete="name" /></Field>
    <div className="flex items-center gap-3"><Button disabled={pending || draft.trim().length < 2 || draft === name} type="submit">Save profile</Button>
      <span role="status" className="text-xs">{notice}</span></div>
  </form>;
}
