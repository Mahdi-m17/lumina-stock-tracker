# Deploy Lumina

This folder is a Next.js 15 app. **Node 20+** is required. Do not upload `.env` or `.env.local` — they can contain API keys.

Copy `.env.example` on the host and fill only what you need:

```
FINNHUB_API_KEY=
ALPHA_VANTAGE_API_KEY=
NEXT_PUBLIC_SITE_OWNER_EMAIL=
NEXT_PUBLIC_SITE_URL=
NEXT_PUBLIC_GOOGLE_CLIENT_ID=
```

`NEXT_PUBLIC_SITE_OWNER_EMAIL` is baked into the client bundle. It is an identity lock, not a secret.

`NEXT_PUBLIC_GOOGLE_CLIENT_ID` is also public. Prefer `GOOGLE_CLIENT_ID` on Railway so the Sign in button can turn on at runtime without a rebuild. Google sign-in stays off until this is set.

### Real email (forgot password, tracking letters)

Letters do not leave the server until **one** of these is set on the host:

- **Resend:** `RESEND_API_KEY` plus `MAIL_FROM` (a verified sender).
- **SMTP:** `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and optional `MAIL_FROM`. Gmail needs an [app password](https://support.google.com/accounts/answer/185833), not the normal login password.

Also set `NEXT_PUBLIC_SITE_URL` to the live origin so reset links in mail point at the real site.

Accounts (username, email, PBKDF2 password hashes, watchlist desks, sessions, and paper portfolios) are persisted in SQLite with WAL mode (`lumina.sqlite`) under `LUMINA_DATA_DIR` or `LUMINA_DB_PATH` (default `{cwd}/data/lumina.sqlite`). On Railway or Fly.io, attach a persistent volume at `/app/data` to retain your database across deploys. Legacy `users.json` files are automatically migrated on startup with zero data loss.

### Google sign-in

1. Open [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials).
2. Create an OAuth client ID of type **Web application**.
3. Under **Authorized JavaScript origins**, add `http://localhost:3000` and your live origin with no path (for example `https://your-app.up.railway.app`).
4. Set `GOOGLE_CLIENT_ID` (or `NEXT_PUBLIC_GOOGLE_CLIENT_ID`) on the host. The runtime-only `GOOGLE_CLIENT_ID` does not require a rebuild.

---

## Infrastructure & Configuration Security Checklist

Review and enforce these production hardening controls:

### 1. Default Passwords & Default Accounts
- **Zero Pre-Seeded Accounts:** Lumina contains no hardcoded credentials or pre-configured accounts in its database schema or code.
- **Owner Lock:** Set `NEXT_PUBLIC_SITE_OWNER_EMAIL` to your administrative email. Only that specific email address is granted the `owner` role.
- **Strong Passwords:** Weak passwords (e.g., `password123`, `admin123`) are rejected at registration and password reset. Minimum length is 8 characters.

### 2. Disable Directory Listing and Verbose Errors in Production
- **Next.js Error Boundaries:** Safe production error boundaries are implemented in `src/app/error.tsx` and `src/app/global-error.tsx`. Uncaught runtime errors render a sanitized error page without leaking stack traces, file paths, or internal queries.
- **Production Source Maps Disabled:** `productionBrowserSourceMaps: false` is configured in `next.config.ts` so raw TypeScript sources are never exposed to clients.
- **Middleware Guard:** `src/middleware.ts` blocks all attempts to probe dotfiles (`/.git`, `/.env`), internal directories (`/data/`, `/scripts/`, `/src/`), and database files (`.sqlite`, `.db`, `.sql`, `.bak`, `.log`).
- **Web Server Reverse Proxy (Nginx / Caddy / Apache):**
  - If deploying behind Nginx, enforce:
    ```nginx
    autoindex off;
    server_tokens off;
    ```
  - Block hidden files and databases:
    ```nginx
    location ~ /\.(?!well-known) {
      deny all;
    }
    location ~* \.(sqlite|db|sql|env|bak|log)$ {
      deny all;
    }
    ```

### 3. Remove Unused Features, Plugins, Themes, and Services
- **Container Hardening (`Dockerfile`):**
  - DevDependencies are pruned prior to shipping (`npm prune --omit=dev`).
  - Container executes under the unprivileged `node` user (`USER node`) instead of root.
  - `.dockerignore` excludes `data/`, `scripts/`, `src/__tests__/`, and local environment files.
- **No Extraneous Services:** Only required runtime services are active.

### 4. Security Headers Configured
Both `next.config.ts` (Next.js server) and `netlify.toml` (Netlify edge headers) enforce:
- **Content-Security-Policy (CSP):** Restricts scripts, styles, objects, and connect endpoints to self and Google OAuth.
- **Strict-Transport-Security (HSTS):** `max-age=63072000; includeSubDomains; preload`
- **X-Content-Type-Options:** `nosniff`
- **X-Frame-Options:** `DENY`
- **Referrer-Policy:** `strict-origin-when-cross-origin`
- **Permissions-Policy:** Restricts camera, microphone, geolocation, payment, and usb.
- **Cross-Origin-Opener-Policy:** `same-origin-allow-popups`

### 5. MFA and Registrar Lock on Domain / DNS Accounts
- **Registrar Lock:** Log into your domain registrar (e.g., Cloudflare, Namecheap, GoDaddy, Squarespace) and turn on **Registrar Lock / Transfer Lock (`ClientTransferProhibited`)**. For high-value domains, enable **Registry Lock**.
- **DNSSEC:** Enable DNSSEC on your DNS manager to prevent DNS spoofing / cache poisoning.
- **Multi-Factor Authentication (MFA):** Enforce hardware security keys (FIDO2 / WebAuthn) or TOTP authenticator apps on your domain registrar, DNS provider, GitHub account, and cloud host (Railway / Fly.io / Netlify / Google Cloud Console).
- **Disable SMS 2FA:** Never use SMS for domain or infrastructure account verification due to SIM swapping risks.

### 6. Strong Unique Passwords for Admin & Infra Accounts
- Generate high-entropy unique passwords (at least 20+ characters) using a password manager (1Password, Bitwarden, KeePass) for all infrastructure consoles:
  - Domain registrar & DNS dashboard
  - Cloud provider accounts (Railway, Fly.io, Netlify)
  - GitHub / GitLab account
  - Email provider (Resend, SMTP / Google Workspace)
  - Lumina owner / admin accounts
- Regularly rotate API keys (Finnhub, Alpha Vantage, Resend API key) and revoke inactive sessions in the Foundry ops console (`/ops`).

---

## Netlify (zip or Git)

1. Create a site at [app.netlify.com](https://app.netlify.com).
2. **Zip upload:** Site settings → **Deploys** → upload `lumina-stock-tracker-deploy.zip` (Desktop, or the project folder). You can also unzip first and drag the folder. Netlify will run `npm run build` using `netlify.toml`.

   The zip does **not** include `node_modules`, `.next`, `.git`, or `.env` files. After unzip, run `npm install` only if a host asks you to build locally. Netlify / Railway / Fly install dependencies themselves.
3. **Git:** Add this repo, then set the same build command. The `@netlify/plugin-nextjs` plugin is already listed in `netlify.toml`.
4. Set environment variables under **Site configuration → Environment variables**.
5. Confirm Node is 22 (already set in `netlify.toml`).

Publish directory stays `.next` — do not change it to `out`. This app is not a static export.

---

## Fly.io

From the unzipped folder (Fly CLI installed and logged in):

```bash
fly auth login
fly launch --copy-config --no-deploy
fly secrets set FINNHUB_API_KEY=... ALPHA_VANTAGE_API_KEY=...
fly deploy
```

`fly.toml` still uses the app name `meridian-stock-tracker`. Change `app = '...'` if that name is taken, then `fly apps create <new-name>`.

---

## Railway

1. New project → **Deploy from GitHub** (preferred) or **Empty project** then `railway up` from this folder.
2. Railway reads `railway.json`: build `npm run build`, start `npm run start`.
3. Add the same environment variables in the service **Variables** tab.
4. Set the public HTTP port to **3000** if Railway does not detect it.

---

## GitHub (for Git deploys)

Keep the repo **private** if you do not want the source easy to copy. The `LICENSE` file is proprietary (all rights reserved). When you create the GitHub repo, do **not** add a second license from GitHub’s template list.

From this folder, commit the project (`.env` files are already ignored), then create a **private** repo:

```bash
git add .
git status
git commit -m "Publish Lumina with proprietary license."
gh repo create lumina-stock-tracker --private --source=. --remote=origin
git push -u origin HEAD
```

Or on github.com: **New repository** → name it → choose **Private** → do not add a README or license (this folder already has both). Then:

```bash
git add .
git status
git commit -m "Publish Lumina with proprietary license."
git remote add origin https://github.com/YOUR_USERNAME/lumina-stock-tracker.git
git branch -M main
git push -u origin main
```

Connect that repo in Netlify, Railway, or Fly. Confirm `.env` and `.env.local` are **not** in `git status` before you commit.

---

## After deploy

- The first visit should show the Lumina landing page.
- Accounts (username, email, password hash, desk) live in SQLite under `LUMINA_DATA_DIR` (`lumina.sqlite`). Attach a volume at `/app/data` on Railway if you want them to survive redeploys.
- Forgot-password and tracking letters send from the server when Resend or SMTP is configured. Until then, Lumina opens a mail-app draft.
