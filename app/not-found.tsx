import Link from "next/link";

export default function NotFound() {
  return <main className="mx-auto grid min-h-screen max-w-lg content-center gap-4 px-6">
    <h1 className="text-2xl font-semibold">Page not found</h1>
    <p className="text-[var(--muted)]">This address does not match a FinSight page.</p>
    <Link className="font-semibold text-[var(--green)] underline" href="/">Return to workspace</Link>
  </main>;
}
