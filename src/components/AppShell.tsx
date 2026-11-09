import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell flex min-h-dvh w-full min-w-0 max-w-full flex-col">
      <a href="#main-content" className="skip-to-content">
        Skip to main content
      </a>
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="app-main w-full min-w-0 max-w-full flex-1 outline-none">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
