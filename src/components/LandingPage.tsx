"use client";

import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { MARKET_CATALOG } from "@/lib/catalog";

const FEATURES = [
  {
    title: "Live multi-source prices",
    body: "We blend Yahoo, Stooq, CoinGecko, Binance and more so one feed never tells the whole story alone.",
  },
  {
    title: "A page for every symbol",
    body: "Open any stock for full charts, ensemble forecasts, indicators, news, and source consensus.",
  },
  {
    title: "Personal tracking",
    body: "Sign in to save favorites, track watchlists, and set price or percent-move alerts.",
  },
  {
    title: "Gentle notifications",
    body: "Choose browser alerts, in-app reminders, email digests, and daily summaries that fit how you invest.",
  },
];

const STEPS = [
  { n: "01", title: "Explore markets", body: "Browse 190+ equities, ETFs, crypto, and indices." },
  { n: "02", title: "Open a stock page", body: "Review charts, analysis, and headlines in one place." },
  { n: "03", title: "Track what matters", body: "Sign up, save favorites, and turn on notifications." },
];

export function LandingPage() {
  return (
    <div className="min-h-screen">
      <SiteHeader />

      <main>
        <section className="hero-shell mx-5 mt-6 max-w-[1400px] sm:mx-8 lg:mx-auto">
          <div className="relative z-10 grid gap-10 px-6 py-14 sm:px-12 lg:grid-cols-[1.2fr_0.8fr] lg:items-end lg:py-20">
            <div className="animate-rise max-w-2xl">
              <p className="eyebrow text-amber-100/85">Meridian</p>
              <h1 className="brand-display mt-4 text-[clamp(2.8rem,7vw,5rem)] font-semibold leading-[0.94]">
                Markets,
                <br />
                made clearer.
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-relaxed text-white/78">
                Meridian helps everyday investors follow prices, understand forecasts, and stay
                notified — without drowning in terminals.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/markets" className="btn-primary inline-flex !bg-[var(--foam)] !text-[var(--brand-deep)]">
                  Explore markets
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex rounded-xl border border-amber-200/40 bg-white/10 px-4 py-2.5 text-sm font-bold text-[#fff8ec] backdrop-blur"
                >
                  Create free account
                </Link>
              </div>
            </div>

            <div className="hero-quote animate-rise-delay-1 p-6 sm:p-8">
              <p className="text-sm font-semibold text-white/70">What you get</p>
              <ul className="mt-4 space-y-4">
                <li className="flex justify-between gap-4 border-b border-white/15 pb-3">
                  <span>Browsable symbols</span>
                  <span className="font-bold">{MARKET_CATALOG.length}+</span>
                </li>
                <li className="flex justify-between gap-4 border-b border-white/15 pb-3">
                  <span>Market data sources</span>
                  <span className="font-bold">Up to 7</span>
                </li>
                <li className="flex justify-between gap-4 border-b border-white/15 pb-3">
                  <span>Forecast models</span>
                  <span className="font-bold">4 ensemble</span>
                </li>
                <li className="flex justify-between gap-4">
                  <span>Tracking tools</span>
                  <span className="font-bold">Favorites · Alerts · Digests</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1400px] px-5 py-16 sm:px-8">
          <p className="eyebrow">Why Meridian</p>
          <h2 className="brand-display mt-2 max-w-xl text-3xl font-semibold sm:text-4xl">
            Everything you need after you pick a symbol.
          </h2>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {FEATURES.map((f) => (
              <article key={f.title} className="tip-card">
                <h3 className="brand-display text-xl font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{f.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="border-y border-[var(--line)] bg-[rgba(255,250,243,0.55)] py-16">
          <div className="mx-auto max-w-[1400px] px-5 sm:px-8">
            <p className="eyebrow">How it works</p>
            <h2 className="brand-display mt-2 text-3xl font-semibold">Three calm steps</h2>
            <div className="mt-10 grid gap-6 md:grid-cols-3">
              {STEPS.map((s) => (
                <div key={s.n} className="panel p-6">
                  <p className="brand-display text-3xl font-semibold text-[var(--brand)]">{s.n}</p>
                  <h3 className="mt-3 text-lg font-bold">{s.title}</h3>
                  <p className="mt-2 text-sm text-[var(--muted)]">{s.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1400px] px-5 py-16 sm:px-8">
          <div className="panel overflow-hidden p-8 sm:p-12">
            <div className="max-w-2xl">
              <p className="eyebrow">Start tracking</p>
              <h2 className="brand-display mt-2 text-3xl font-semibold sm:text-4xl">
                Create an account when you&apos;re ready to save and get notified.
              </h2>
              <p className="mt-4 text-[var(--muted)]">
                Browsing markets is open to everyone. Favorites, tracking lists, browser alerts,
                and digests unlock after you sign up.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/signup" className="btn-primary inline-flex">
                  Sign up free
                </Link>
                <Link href="/markets" className="btn-ghost inline-flex">
                  Browse without an account
                </Link>
              </div>
            </div>
          </div>
        </section>

        <footer className="mx-auto max-w-[1400px] border-t border-[var(--line)] px-5 py-8 text-sm text-[var(--muted)] sm:px-8">
          <p className="brand-display text-base font-semibold text-[var(--ink)]">Meridian</p>
          <p className="mt-1">Educational market companion — not financial advice.</p>
        </footer>
      </main>
    </div>
  );
}
