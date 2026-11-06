# Lumina — See the market clearly.

**Live site:** [https://lumina-production-d35f.up.railway.app/](https://lumina-production-d35f.up.railway.app/)

**This website is privately owned.** See `LICENSE` — all rights reserved. Copying or republishing it without permission is not allowed.

Deploy notes (Netlify, Fly.io, Railway, zip upload): `DEPLOY.md`.

## Pages

- `/` — introduction landing page
- `/markets` — browse and search symbols
- `/stock/[symbol]` — full chart, analysis, news, and tracking for one symbol
- `/signup` / `/signin` — create an account or sign in
- `/profile` — username, tracking, alerts, mail, and data export (`/account` redirects here)
- `/forgot-password` / `/reset-password` — recover a password (email when mail is configured)

## Auth-gated features

Sign in to:

- Save favorites
- Maintain a watchlist
- Create price / percent alerts
- Cloud-synced paper trading portfolios and order history
- Enable browser, in-app, and email-digest style notifications
- Download a JSON/CSV archive of your desk from Profile

Accounts, desks, alerts, sessions, and paper trading portfolios are persisted in an ACID-compliant, high-concurrency SQLite relational engine with WAL (Write-Ahead Logging) mode enabled (`data/lumina.sqlite`). The architecture includes two-tier caching (L1 In-Memory + L2 SQLite) and singleflight in-flight request coalescing to protect upstream financial providers from rate-limiting.

## Setup

```bash
npm install
npm run dev
```

Optional keys in `.env.local`:

```
FINNHUB_API_KEY=
ALPHA_VANTAGE_API_KEY=
NEXT_PUBLIC_SITE_URL=
RESEND_API_KEY=
MAIL_FROM=
# or SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS
```

## Disclaimer

Educational estimates only — not financial advice.

## License

Proprietary. Copyright © 2026 the Owner of Lumina. All rights reserved.
You may not copy or republish this website without written permission.
See the `LICENSE` file.
