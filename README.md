# Meridian — Friendly stock tracker

## Pages

- `/` — introduction landing page
- `/markets` — browse and search symbols
- `/stock/[symbol]` — full chart, analysis, news, and tracking for one symbol
- `/signup` / `/signin` — create an account or sign in
- `/account` — favorites, watchlist, alerts, notification preferences

## Auth-gated features

Sign in to:

- Save favorites
- Maintain a watchlist
- Create price / percent alerts
- Enable browser, in-app, and email-digest style notifications
- Configure daily summary + move thresholds

Accounts for this demo are stored in your browser (hashed passwords).

## Setup

```bash
npm install
npm run dev
```

Optional keys in `.env.local`:

```
FINNHUB_API_KEY=
ALPHA_VANTAGE_API_KEY=
```

## Disclaimer

Educational estimates only — not financial advice.
