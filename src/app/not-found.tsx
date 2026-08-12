import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-6 text-center">
      <p className="eyebrow">404</p>
      <h1 className="brand-display mt-2 text-4xl font-semibold">Page not found</h1>
      <p className="mt-3 text-[var(--muted)]">That link doesn’t lead anywhere in Meridian.</p>
      <Link href="/" className="btn-primary mt-6 inline-flex">
        Back to markets
      </Link>
    </main>
  );
}
