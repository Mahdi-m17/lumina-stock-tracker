import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/components/AuthProvider";
import { WorkspaceProvider } from "@/components/WorkspaceProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { TradingProvider } from "@/components/TradingProvider";
import { CommandPalette } from "@/components/CommandPalette";
import { SmartAlertEngine } from "@/components/SmartAlertEngine";
import { NotificationCenter } from "@/components/NotificationCenter";
import { GlassShatter } from "@/components/GlassShatter";
import { Flashlight } from "@/components/Flashlight";
import { PourScroll } from "@/components/PourScroll";
import { PondRipple } from "@/components/PondRipple";
import { PhotoTrail } from "@/components/PhotoTrail";
import { SunsetScroll } from "@/components/SunsetScroll";
import { LiquidGlass } from "@/components/LiquidGlass";
import { CookieConsentProvider } from "@/components/CookieConsentProvider";
import { COPYRIGHT_NOTICE, SITE_NAME, SITE_STATEMENT, SITE_TAGLINE } from "@/lib/brand";
import "./globals.css";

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
      <body className="antialiased">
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
                  <GlassShatter />
                  <Flashlight />
                  <PourScroll />
                  <PondRipple />
                  <PhotoTrail />
                  <SunsetScroll />
                  <LiquidGlass />
                </CookieConsentProvider>
              </WorkspaceProvider>
            </TradingProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
