# Google Sign-In & OAuth 2.0 Setup Guide for Lumina

This document provides step-by-step instructions to configure **Google Sign-In** for both local development and production deployment (Netlify / Railway).

---

## 1. Overview

Lumina supports dual-mode Google Authentication:
1. **Google Identity Services (GIS)**: Modern one-tap and pop-up credential buttons rendered directly in the UI.
2. **OAuth 2.0 Authorization Code Flow**: Redirect-based sign-in (`/api/auth/google?action=redirect`) with anti-CSRF state cookies and server-side token exchange at `/api/auth/google/callback`.

Both flows include **server-side JWT validation**, **two-factor authentication (MFA) enforcement**, **automatic user provisioning**, and **security audit logging**.

---

## 2. Step-by-Step Google Cloud Console Setup

### Step A: Create or Select a Google Cloud Project
1. Navigate to the [Google Cloud Console](https://console.cloud.google.com/).
2. Click the project dropdown at the top and select **New Project**.
3. Name it **Lumina Stock Tracker** and click **Create**.

---

### Step B: Configure the OAuth Consent Screen
1. Go to **APIs & Services** &rarr; **OAuth consent screen** ([direct link](https://console.cloud.google.com/apis/credentials/consent)).
2. Select **External** (unless you are using Google Workspace internal only) and click **Create**.
3. Fill in the required application details:
   - **App name**: `Lumina`
   - **User support email**: Your email address
   - **App logo**: (Optional)
   - **Application home page**: `https://lumina-stock-tracker.netlify.app`
   - **Application privacy policy link**: `https://lumina-stock-tracker.netlify.app/privacy`
   - **Application terms of service link**: `https://lumina-stock-tracker.netlify.app/terms`
   - **Authorized domains**:
     - `netlify.app`
     - `up.railway.app` (if using Railway)
   - **Developer contact information**: Your email address
4. Click **Save and Continue**.
5. In **Scopes**, click **Add or Remove Scopes** and select:
   - `.../auth/userinfo.email`
   - `.../auth/userinfo.profile`
   - `openid`
6. Click **Save and Continue**, then finish the wizard.
7. *(Optional)* In testing mode, add your personal Gmail address under **Test users**.

---

### Step C: Create OAuth 2.0 Credentials
1. Go to **APIs & Services** &rarr; **Credentials** ([direct link](https://console.cloud.google.com/apis/credentials)).
2. Click **Create Credentials** at the top &rarr; **OAuth client ID**.
3. Select **Application type**: `Web application`.
4. Name: `Lumina Web Client`.
5. Under **Authorized JavaScript origins**, click **Add URI** and enter:
   - `http://localhost:3000` *(for local development)*
   - `http://127.0.0.1:3000` *(optional local alternative)*
   - `https://lumina-stock-tracker.netlify.app` *(production)*
6. Under **Authorized redirect URIs**, click **Add URI** and enter:
   - `http://localhost:3000/api/auth/google/callback` *(local development)*
   - `https://lumina-stock-tracker.netlify.app/api/auth/google/callback` *(production)*
7. Click **Create**.
8. A modal will display your **Client ID** and **Client Secret**. Copy both.

---

## 3. Configuring Environment Variables

### Local Development (`.env.local`)
Add the credentials to your local `.env.local` file:

```env
# Google OAuth 2.0 Client Credentials
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret
NEXT_PUBLIC_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
```

Restart your development server:
```bash
npm run dev
```

### Production Deployment (Netlify)
1. Go to your site in [Netlify Dashboard](https://app.netlify.com/).
2. Navigate to **Site configuration** &rarr; **Environment variables**.
3. Add the following variables:
   - `GOOGLE_CLIENT_ID`: `your-client-id.apps.googleusercontent.com`
   - `GOOGLE_CLIENT_SECRET`: `your-client-secret`
   - `NEXT_PUBLIC_GOOGLE_CLIENT_ID`: `your-client-id.apps.googleusercontent.com`
4. Trigger a new deploy (or push a commit) so Netlify rebuilds with the new environment variables.

---

## 4. Security Architecture

1. **Anti-CSRF State Parameter**: The redirect flow uses a 24-byte cryptographically secure random `state` token stored in an `HttpOnly`, `SameSite=Lax`, `Secure` cookie to prevent cross-site request forgery attacks.
2. **Server-Side Token Verification**: Google ID tokens (JWTs) are validated on the server verifying the `aud` (audience matches Client ID), `iss` (`accounts.google.com`), and `exp` timestamp.
3. **MFA Protection**: If an existing account has enabled Two-Factor Authentication (TOTP), Google Sign-In requires and verifies the 6-digit authenticator code before issuing a session cookie.
4. **Rate Limiting**: IP-based rate limiting safeguards `/api/auth/google` and `/api/auth/google/callback` against brute-force attacks.
5. **Audit Logging**: Successful and failed Google authentication attempts are recorded in `security_audit_logs`.
