"use client";

import { Button } from "@/components/ui";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return <main className="mx-auto grid min-h-screen max-w-lg content-center gap-4 px-6">
    <h1 className="text-2xl font-semibold">Your workspace could not be displayed</h1>
    <p className="text-[var(--muted)]">Try loading this view again.</p>
    <div><Button onClick={retry}>Try again</Button></div>
  </main>;
}
