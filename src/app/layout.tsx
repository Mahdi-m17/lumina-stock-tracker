import type { Metadata, Viewport } from "next";
import { Figtree, Fraunces, IBM_Plex_Mono } from "next/font/google";
import { AuthProvider } from "@/components/AuthProvider";
import { WorkspaceProvider } from "@/components/WorkspaceProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { TradingProvider } from "@/components/TradingProvider";
import { CommandPalette } from "@/components/CommandPalette";
import { SmartAlertEngine } from "@/components/SmartAlertEngine";
import { NotificationCenter } from "@/components/NotificationCenter";
import { CookieConsentProvider } from "@/components/CookieConsentProvider";
import { COPYRIGHT_NOTICE, SITE_NAME, SITE_STATEMENT, SITE_TAGLINE } from "@/lib/brand";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["500", "600", "700"],
  display: "swap",
});

const body = Figtree({
  subsets: ["latin"],
  variable: "--font-body",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const ops = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-ops",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: `${SITE_NAME} — ${SITE_TAGLINE.replace(/\.$/, "")}`,
  description: SITE_STATEMENT,
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME }],
  other: { copyright: COPYRIGHT_NOTICE },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#dce7e4" },
    { media: "(prefers-color-scheme: dark)", color: "#080d10" },
  ],
};

const THEME_BOOTSTRAP = `(function(){try{var t=localStorage.getItem("lumina-theme-v1");if(t!=="dark"&&t!=="light"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.setAttribute("data-theme",t);document.documentElement.style.colorScheme=t}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${display.variable} ${body.variable} ${ops.variable} antialiased`}>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP }} />
        <ThemeProvider>
          <AuthProvider>
            <TradingProvider>
              <WorkspaceProvider>
                <CookieConsentProvider>
                  {children}
                  <CommandPalette />
                  <SmartAlertEngine />
                  <NotificationCenter />
                </CookieConsentProvider>
              </WorkspaceProvider>
            </TradingProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
