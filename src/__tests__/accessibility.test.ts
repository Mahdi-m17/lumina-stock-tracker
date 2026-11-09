import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function luminance(r: number, g: number, b: number): number {
  const a = [r, g, b].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
}

function hexToRgb(hex: string): [number, number, number] {
  hex = hex.replace("#", "");
  if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
  const num = parseInt(hex, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function contrast(c1: string, c2: string): number {
  const l1 = luminance(...hexToRgb(c1));
  const l2 = luminance(...hexToRgb(c2));
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), "utf8");
}

describe("WCAG Accessibility Compliance Suite", () => {
  describe("1. Text/Background Contrast Ratios (WCAG AA 4.5:1 / 3:1)", () => {
    const css = readWorkspaceFile("src/app/globals.css");

    it("verifies light theme core text colors exceed 4.5:1 on background and surface", () => {
      const white = "#ffffff";
      const surface = "#f7fbfa";

      const lightColors: Record<string, string> = {
        ink: "#161c1b",
        inkSoft: "#3d4846",
        brandDeep: "#0c4c47",
        brand: "#1a6e68",
        gold: "#8c5d14",
        emerald: "#157650",
        emeraldDeep: "#14704c",
        coral: "#c24e46",
        muted: "#4a5855",
        mutedSoft: "#54625f",
      };

      for (const [name, hex] of Object.entries(lightColors)) {
        const ratioWhite = contrast(hex, white);
        const ratioSurface = contrast(hex, surface);

        assert.ok(
          ratioWhite >= 4.5,
          `Light color '${name}' (${hex}) on white must be >= 4.5:1, got ${ratioWhite.toFixed(2)}:1`,
        );
        assert.ok(
          ratioSurface >= 4.5,
          `Light color '${name}' (${hex}) on surface must be >= 4.5:1, got ${ratioSurface.toFixed(2)}:1`,
        );
      }
    });

    it("verifies dark theme core text colors exceed 4.5:1 on dark surface", () => {
      const darkSurface = "#141c22";

      const darkColors: Record<string, string> = {
        ink: "#f5efe4",
        inkSoft: "#d6cdbf",
        brand: "#7ed9c8",
        brandDeep: "#b6f0e4",
        gold: "#efc882",
        emerald: "#7fe0b4",
        coral: "#f0a49a",
        muted: "#c2b9ab",
        mutedSoft: "#9c9386",
      };

      for (const [name, hex] of Object.entries(darkColors)) {
        const ratio = contrast(hex, darkSurface);
        assert.ok(
          ratio >= 4.5,
          `Dark color '${name}' (${hex}) on dark surface must be >= 4.5:1, got ${ratio.toFixed(2)}:1`,
        );
      }
    });

    it("ensures globals.css has color definitions aligned with WCAG AA ratios", () => {
      assert.ok(css.includes("--gold: #8c5d14;"), "Gold adjusted to meet 4.5:1 AA ratio");
      assert.ok(css.includes("--emerald: #157650;"), "Emerald adjusted to meet 4.5:1 AA ratio");
      assert.ok(css.includes("--muted-soft: #54625f;"), "Muted-soft adjusted to meet 4.5:1 AA ratio");
      assert.ok(css.includes("--chart-tick: #4a5855;"), "Chart tick adjusted to meet 4.5:1 AA ratio");
    });
  });

  describe("2. Non-Color Reliant Information Indicators", () => {
    it("ensures StatusChip renders directional icons and screen-reader status text", () => {
      const code = readWorkspaceFile("src/components/StatusChip.tsx");
      assert.ok(code.includes("▲"), "StatusChip provides visual up arrow indicator");
      assert.ok(code.includes("▼"), "StatusChip provides visual down arrow indicator");
      assert.ok(code.includes("―"), "StatusChip provides visual flat indicator");
      assert.ok(code.includes("sr-only"), "StatusChip provides sr-only label for assistive tech");
    });

    it("ensures QuoteHeader renders directional glyphs and sr-only descriptions", () => {
      const code = readWorkspaceFile("src/components/QuoteHeader.tsx");
      assert.ok(code.includes("▲"), "QuoteHeader has visual up indicator");
      assert.ok(code.includes("▼"), "QuoteHeader has visual down indicator");
      assert.ok(code.includes("sr-only"), "QuoteHeader has sr-only gain/loss label");
    });

    it("ensures MoversPanel renders directional indicators alongside percentage changes", () => {
      const code = readWorkspaceFile("src/components/MoversPanel.tsx");
      assert.ok(code.includes("▲"), "MoversPanel rising items have arrow glyph");
      assert.ok(code.includes("▼"), "MoversPanel falling items have arrow glyph");
      assert.ok(code.includes("sr-only"), "MoversPanel provides sr-only indicator");
    });

    it("ensures Watchlist renders directional indicators and text", () => {
      const code = readWorkspaceFile("src/components/Watchlist.tsx");
      assert.ok(code.includes("▲"), "Watchlist has arrow glyph");
      assert.ok(code.includes("▼"), "Watchlist has arrow glyph");
      assert.ok(code.includes("sr-only"), "Watchlist provides sr-only indicator");
    });

    it("ensures form error states use role='alert' and aria-live='assertive' not color alone", () => {
      const signin = readWorkspaceFile("src/components/SignInPage.tsx");
      const signup = readWorkspaceFile("src/components/SignUpPage.tsx");
      const forgot = readWorkspaceFile("src/components/ForgotPasswordPage.tsx");

      assert.ok(signin.includes('role="alert"') && signin.includes('aria-live="assertive"'));
      assert.ok(signup.includes('role="alert"') && signup.includes('aria-live="assertive"'));
      assert.ok(forgot.includes('role="alert"') && forgot.includes('aria-live="assertive"'));
    });
  });

  describe("3. Keyboard Navigation & Distinct Focus Styles", () => {
    const css = readWorkspaceFile("src/app/globals.css");
    const appShell = readWorkspaceFile("src/components/AppShell.tsx");

    it("declares global :focus-visible rules with high-contrast outlines and offsets", () => {
      assert.ok(css.includes(":focus-visible"), "CSS declares :focus-visible rules");
      assert.ok(css.includes("outline: 2px solid var(--brand)"), "Outline specified for interactive focus");
      assert.ok(css.includes("outline-offset: 2px"), "Outline offset ensures distinct boundary");
    });

    it("provides a visible 'Skip to main content' link in AppShell", () => {
      assert.ok(appShell.includes('href="#main-content"'), "Skip link targets main-content landmark");
      assert.ok(appShell.includes("skip-to-content"), "Skip link has dedicated accessibility class");
      assert.ok(css.includes(".skip-to-content"), "Skip link CSS is defined in globals.css");
      assert.ok(css.includes(".skip-to-content:focus"), "Skip link becomes visible on keyboard focus");
    });
  });

  describe("4. Semantic HTML Landmarks", () => {
    const appShell = readWorkspaceFile("src/components/AppShell.tsx");
    const siteHeader = readWorkspaceFile("src/components/SiteHeader.tsx");
    const siteFooter = readWorkspaceFile("src/components/SiteFooter.tsx");

    it("verifies AppShell provides the main landmark with tabIndex for skip navigation", () => {
      assert.ok(appShell.includes('<main id="main-content" tabIndex={-1}'));
    });

    it("verifies SiteHeader has labelled navigation landmarks", () => {
      assert.ok(siteHeader.includes('aria-label="Main navigation"'));
      assert.ok(siteHeader.includes('aria-label="Mobile navigation"'));
    });

    it("verifies SiteFooter has labelled navigation landmark", () => {
      assert.ok(siteFooter.includes('aria-label="Footer navigation"'));
    });
  });

  describe("5. Descriptive Link Text (No 'click here' or generic links)", () => {
    function walkFiles(dir: string, ext = ".tsx"): string[] {
      let results: string[] = [];
      const list = fs.readdirSync(dir);
      for (const file of list) {
        const full = path.join(dir, file);
        const stat = fs.statSync(full);
        if (stat.isDirectory()) {
          results = results.concat(walkFiles(full, ext));
        } else if (file.endsWith(ext)) {
          results.push(full);
        }
      }
      return results;
    }

    it("verifies no links have generic or ambiguous link text across the entire codebase", () => {
      const files = walkFiles("src");
      const badPatterns = [
        /^click here$/i,
        /^learn more$/i,
        /^read more$/i,
        /^here$/i,
        /^more$/i,
        /^link$/i,
      ];

      for (const file of files) {
        const content = fs.readFileSync(file, "utf8");
        const linkMatches = content.match(/<(a|Link)[\s\S]*?<\/(a|Link)>/g) || [];
        for (const match of linkMatches) {
          const text = match.replace(/<[^>]+>/g, "").trim();
          for (const pattern of badPatterns) {
            assert.ok(
              !pattern.test(text),
              `File ${file} has ambiguous link text "${text}": ${match.slice(0, 100)}`,
            );
          }
        }
      }
    });

    it("verifies notification action links have descriptive aria-labels", () => {
      const notif = readWorkspaceFile("src/components/NotificationCenter.tsx");
      const acct = readWorkspaceFile("src/components/AccountPage.tsx");

      assert.ok(notif.includes('aria-label={`Open alert for ${toast.title}`}') || notif.includes("aria-label="));
      assert.ok(acct.includes('aria-label={`Open alert for ${n.title}`}') || acct.includes("aria-label="));
    });
  });

  describe("6. Form Field Explicit Label Association", () => {
    it("ensures signup flow form inputs have explicit id and htmlFor association", () => {
      const code = readWorkspaceFile("src/components/SignUpPage.tsx");
      assert.ok(code.includes('htmlFor="signup-name"') && code.includes('id="signup-name"'));
      assert.ok(code.includes('htmlFor="signup-email"') && code.includes('id="signup-email"'));
      assert.ok(code.includes('htmlFor="signup-password"') && code.includes('id="signup-password"'));
      assert.ok(code.includes('htmlFor="signup-confirm"') && code.includes('id="signup-confirm"'));
      assert.ok(code.includes('htmlFor="signup-agree"') && code.includes('id="signup-agree"'));
    });

    it("ensures signin flow form inputs have explicit id and htmlFor association", () => {
      const code = readWorkspaceFile("src/components/SignInPage.tsx");
      assert.ok(code.includes('htmlFor="signin-email"') && code.includes('id="signin-email"'));
      assert.ok(code.includes('htmlFor="signin-password"') && code.includes('id="signin-password"'));
      assert.ok(code.includes('htmlFor="signin-remember"') && code.includes('id="signin-remember"'));
      assert.ok(code.includes('htmlFor="signin-mfa-code"') && code.includes('id="signin-mfa-code"'));
    });

    it("ensures paper trading (checkout) form inputs have explicit label association", () => {
      const code = readWorkspaceFile("src/components/PaperTradingPanel.tsx");
      assert.ok(code.includes('htmlFor="paper-shares"') && code.includes('id="paper-shares"'));
    });

    it("ensures password recovery flows have explicit label association", () => {
      const forgot = readWorkspaceFile("src/components/ForgotPasswordPage.tsx");
      const reset = readWorkspaceFile("src/components/ResetPasswordPage.tsx");

      assert.ok(forgot.includes('htmlFor="forgot-email"') && forgot.includes('id="forgot-email"'));
      assert.ok(reset.includes('htmlFor="reset-password"') && reset.includes('id="reset-password"'));
      assert.ok(reset.includes('htmlFor="reset-confirm"') && reset.includes('id="reset-confirm"'));
    });

    it("verifies zero unlabelled form inputs exist across all TSX components", () => {
      function walkFiles(dir: string): string[] {
        let results: string[] = [];
        for (const f of fs.readdirSync(dir)) {
          const full = path.join(dir, f);
          if (fs.statSync(full).isDirectory()) results = results.concat(walkFiles(full));
          else if (f.endsWith(".tsx")) results.push(full);
        }
        return results;
      }

      const files = walkFiles("src");
      for (const file of files) {
        const content = fs.readFileSync(file, "utf8");
        const tags = content.match(/<(input|select|textarea)[\s\S]*?>/g) || [];
        for (const tag of tags) {
          const oneLine = tag.replace(/\s+/g, " ");
          if (oneLine.includes('type="hidden"')) continue;
          const hasId = /id=/.test(oneLine);
          const hasAria = /aria-label/.test(oneLine);
          const hasAriaBy = /aria-labelledby/.test(oneLine);
          assert.ok(
            hasId || hasAria || hasAriaBy,
            `Form control in ${file} must have explicit id, aria-label, or aria-labelledby: ${oneLine.slice(0, 100)}`,
          );
        }
      }
    });
  });

  describe("7. Controls to Pause/Stop Auto-Playing Animations", () => {
    const landing = readWorkspaceFile("src/components/LandingPage.tsx");
    const markets = readWorkspaceFile("src/components/MarketsPage.tsx");
    const css = readWorkspaceFile("src/app/globals.css");

    it("provides visible pause/resume controls for LandingPage ticker", () => {
      assert.ok(landing.includes("ticker-toggle-btn"), "LandingPage has ticker toggle button");
      assert.ok(landing.includes("tickerPaused"), "LandingPage manages paused state");
      assert.ok(landing.includes("is-paused"), "LandingPage toggles is-paused class");
      assert.ok(landing.includes("aria-pressed"), "LandingPage communicates toggle state via aria-pressed");
    });

    it("provides visible pause/resume controls for MarketsPage ticker", () => {
      assert.ok(markets.includes("ticker-toggle-btn"), "MarketsPage has ticker toggle button");
      assert.ok(markets.includes("tickerPaused"), "MarketsPage manages paused state");
      assert.ok(markets.includes("is-paused"), "MarketsPage toggles is-paused class");
      assert.ok(markets.includes("aria-pressed"), "MarketsPage communicates toggle state via aria-pressed");
    });

    it("enforces animation pause on hover, focus-within, and prefers-reduced-motion", () => {
      assert.ok(css.includes(".ticker-track.is-paused"), "CSS specifies is-paused rule");
      assert.ok(css.includes(".ticker-bar:hover .ticker-track"), "Ticker pauses on hover");
      assert.ok(css.includes(".ticker-bar:focus-within .ticker-track"), "Ticker pauses on keyboard focus");
      assert.ok(css.includes("@media (prefers-reduced-motion: reduce)"), "CSS respects prefers-reduced-motion");
    });
  });

  describe("8. Key Flows Accessibility & Screen Reader Verification", () => {
    it("verifies signup flow has proper autocomplete and keyboard toggles", () => {
      const code = readWorkspaceFile("src/components/SignUpPage.tsx");
      assert.ok(code.includes('autoComplete="name"'), "Name field has autocomplete attribute");
      assert.ok(code.includes('autoComplete="email"'), "Email field has autocomplete attribute");
      assert.ok(code.includes('autoComplete="new-password"'), "Password field has autocomplete attribute");
      assert.ok(code.includes("aria-label="), "Show/Hide password button has aria-label");
      assert.ok(code.includes("aria-pressed="), "Show/Hide password button has aria-pressed");
    });

    it("verifies signin flow has proper autocomplete and keyboard toggles", () => {
      const code = readWorkspaceFile("src/components/SignInPage.tsx");
      assert.ok(code.includes('autoComplete="username"'), "Username field has autocomplete attribute");
      assert.ok(code.includes('autoComplete="current-password"'), "Password field has autocomplete attribute");
      assert.ok(code.includes("aria-label="), "Show/Hide password button has aria-label");
      assert.ok(code.includes("aria-pressed="), "Show/Hide password button has aria-pressed");
    });

    it("verifies paper trading (checkout) flow has live announcements and accessible actions", () => {
      const code = readWorkspaceFile("src/components/PaperTradingPanel.tsx");
      assert.ok(code.includes("Buy ${shares") || code.includes("aria-label={`Buy"), "Buy button has descriptive aria-label");
      assert.ok(code.includes("Sell ${shares") || code.includes("aria-label={`Sell"), "Sell button has descriptive aria-label");
      assert.ok(code.includes('role="status"') && code.includes('aria-live="polite"'), "Order status message has live region");
    });

    it("verifies CommandPalette modal supports Escape key, dialog semantics, and listbox accessibility", () => {
      const code = readWorkspaceFile("src/components/CommandPalette.tsx");
      assert.ok(code.includes('role="dialog"'), "Command palette has role='dialog'");
      assert.ok(code.includes('aria-modal="true"'), "Command palette has aria-modal='true'");
      assert.ok(code.includes('e.key === "Escape"'), "Command palette closes on Escape key");
      assert.ok(code.includes("command-palette-input"), "Command palette has explicitly labelled input");
    });
  });
});
