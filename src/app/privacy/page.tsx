import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { FollowHeading } from "@/components/FollowHeading";

export const metadata = {
  title: "Privacy Policy & GDPR/CCPA Compliance | Lumina",
  description: "Lumina Data Protection, GDPR and CCPA Privacy Policy, data subject rights, and security safeguards.",
};

export default function PrivacyPage() {
  return (
    <AppShell>
      <main className="page-shell max-w-4xl py-10 sm:py-14">
        <header className="mb-10">
          <p className="eyebrow text-xs font-bold uppercase tracking-wider text-[var(--brand-deep)]">Data Governance</p>
          <FollowHeading className="brand-display mt-2 text-3xl font-bold sm:text-4xl">Privacy & Compliance Policy</FollowHeading>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Effective Date: November 6, 2026 · Compliant with GDPR (EU 2016/679) & CCPA / CPRA
          </p>
        </header>

        <article className="space-y-10 text-[var(--foreground)] leading-relaxed text-sm sm:text-base">
          {/* Section 1 */}
          <section className="panel space-y-4 p-6 sm:p-8">
            <h2 className="brand-display text-xl font-bold">1. Privacy Commitment & Architecture</h2>
            <p>
              Lumina (&ldquo;we&rdquo;, &ldquo;our&rdquo;, or &ldquo;the Platform&rdquo;) is architected under the principle of <strong>Privacy by Design and by Default</strong> (GDPR Article 25). We collect and process only the minimal personal data necessary to provide professional stock tracking, portfolio simulation, and market analytics services.
            </p>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] p-4 text-sm">
              <strong className="text-[var(--brand-deep)]">Core Guarantee:</strong> We do NOT sell personal data, do NOT share data with third parties for cross-context behavioral advertising, and do NOT embed third-party surveillance trackers.
            </div>
          </section>

          {/* Section 2 */}
          <section className="panel space-y-4 p-6 sm:p-8">
            <h2 className="brand-display text-xl font-bold">2. Data We Process & Lawful Bases (GDPR Art. 6)</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                    <th className="py-2.5 pr-4 font-semibold">Data Category</th>
                    <th className="py-2.5 pr-4 font-semibold">Elements Collected</th>
                    <th className="py-2.5 pr-4 font-semibold">Purpose</th>
                    <th className="py-2.5 font-semibold">Lawful Basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  <tr>
                    <td className="py-3 pr-4 font-medium">Account Identity</td>
                    <td className="py-3 pr-4">Email, username, name, PBKDF2 password hash, TOTP secret</td>
                    <td className="py-3 pr-4">User authentication & security</td>
                    <td className="py-3">Performance of Contract (Art. 6(1)(b))</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium">Trading & Watchlists</td>
                    <td className="py-3 pr-4">Watchlists, alerts, paper trades, portfolio orders</td>
                    <td className="py-3 pr-4">Stock tracking & simulation</td>
                    <td className="py-3">Performance of Contract (Art. 6(1)(b))</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium">Alert Delivery</td>
                    <td className="py-3 pr-4">Optional notification email, threshold values</td>
                    <td className="py-3 pr-4">Dispatching price notifications</td>
                    <td className="py-3">Consent (Art. 6(1)(a))</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium">Security Logs</td>
                    <td className="py-3 pr-4">IP address, user agent, timestamp, request status</td>
                    <td className="py-3 pr-4">Preventing brute force & intrusion</td>
                    <td className="py-3">Legitimate Interests (Art. 6(1)(f))</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* Section 3 */}
          <section className="panel space-y-4 p-6 sm:p-8">
            <h2 className="brand-display text-xl font-bold">3. Your Statutory Rights (GDPR & CCPA/CPRA)</h2>
            <p>
              Regardless of your geographical location, Lumina affords all users the full suite of European (GDPR) and Californian (CCPA/CPRA) statutory privacy rights:
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base">
              <li>
                <strong>Right to Access & Data Portability (GDPR Art. 15 & 20; CCPA § 1798.100):</strong> You can export a full, machine-readable JSON copy of all personal data held in your account at any time via <Link href="/account" className="font-semibold text-[var(--brand-deep)] underline">Account Settings</Link> or by calling our automated endpoint <code className="text-xs bg-[var(--surface-strong)] px-1.5 py-0.5 rounded">GET /api/account/export</code>.
              </li>
              <li>
                <strong>Right to Erasure / &ldquo;Right to be Forgotten&rdquo; (GDPR Art. 17; CCPA § 1798.105):</strong> You have the right to permanently purge your account and all associated personal records (watchlists, alerts, paper trades, sessions) using our self-service deletion tool in Account Settings or <code className="text-xs bg-[var(--surface-strong)] px-1.5 py-0.5 rounded">POST /api/account/delete</code>.
              </li>
              <li>
                <strong>Right to Rectification (GDPR Art. 16):</strong> You can update your display name, handle, or contact email at any time from your profile.
              </li>
              <li>
                <strong>Right to Restrict or Object (GDPR Art. 18 & 21):</strong> You may opt out of automated notifications or revoke active browser sessions at any time.
              </li>
            </ul>
          </section>

          {/* Section 4 */}
          <section className="panel space-y-4 p-6 sm:p-8">
            <h2 className="brand-display text-xl font-bold">4. Data Retention & Cryptographic Safeguards</h2>
            <ul className="list-disc pl-5 space-y-2 text-sm sm:text-base">
              <li>
                <strong>Account & Activity Data:</strong> Stored securely in our relational SQLite engine until you initiate account erasure.
              </li>
              <li>
                <strong>Security Audit Logs:</strong> Access logs and rate limit telemetry are automatically pruned after <strong>90 days</strong>. When an account is erased, historical audit logs are cryptographically severed and anonymized.
              </li>
              <li>
                <strong>Encryption in Transit:</strong> TLS 1.3 with strict HTTP Strict Transport Security (HSTS) and Content Security Policy (CSP).
              </li>
              <li>
                <strong>Encryption at Rest:</strong> Database backups and encrypted blobs are protected using AES-256-GCM authenticated encryption. Passwords are hashed with salted PBKDF2 (150,000 rounds).
              </li>
            </ul>
          </section>

          {/* Section 5 */}
          <section className="panel space-y-4 p-6 sm:p-8">
            <h2 className="brand-display text-xl font-bold">5. Cookies & Tracking Disclosure (GDPR & CCPA Compliant)</h2>
            <p>
              Lumina is committed to transparent, privacy-first cookie management in compliance with the ePrivacy Directive, GDPR (EU 2016/679), and CCPA/CPRA (§ 1798.135):
            </p>
            <ul className="list-disc pl-5 space-y-2 text-sm">
              <li>
                <strong>Equal Visual Prominence:</strong> Our consent interface presents &ldquo;Reject All&rdquo; and &ldquo;Accept All&rdquo; with equal visual weight, styling, and accessibility.
              </li>
              <li>
                <strong>No Pre-Ticked Boxes:</strong> In accordance with CJEU Planet49 rulings, optional cookie categories (Functional, Analytics, Marketing) are never pre-checked by default. Consent is active and affirmative.
              </li>
              <li>
                <strong>No Cookie Walls:</strong> Lumina does not restrict access to market quotes, articles, or dashboard tools behind a forced cookie barrier. You are free to browse without providing optional consent.
              </li>
              <li>
                <strong>Persistent Withdrawal:</strong> You may modify or withdraw your cookie consent at any time using the persistent &ldquo;Cookie Preferences&rdquo; link in the website footer.
              </li>
              <li>
                <strong>CCPA &ldquo;Do Not Sell or Share My Personal Information&rdquo;:</strong> Lumina does not sell personal data for monetary value. We honor consumer opt-out requests directly through our footer link and automatically recognize browser-level <strong>Global Privacy Control (GPC)</strong> signals.
              </li>
            </ul>
          </section>

          {/* Section 6 */}
          <section className="panel space-y-4 p-6 sm:p-8">
            <h2 className="brand-display text-xl font-bold">6. Data Protection Officer (DPO) & Contact</h2>
            <p>
              For privacy inquiries, formal Data Subject Access Requests (DSARs), or to contact our Data Protection Officer:
            </p>
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] p-4 text-sm space-y-1">
              <p><strong>DPO Email:</strong> <a href="mailto:dpo@lumina.local" className="text-[var(--brand-deep)] font-semibold">dpo@lumina.local</a></p>
              <p><strong>Privacy Inquiries:</strong> <a href="mailto:privacy@lumina.local" className="text-[var(--brand-deep)] font-semibold">privacy@lumina.local</a></p>
              <p><strong>Response SLA:</strong> Maximum 30 calendar days</p>
            </div>
          </section>
        </article>
      </main>
    </AppShell>
  );
}
