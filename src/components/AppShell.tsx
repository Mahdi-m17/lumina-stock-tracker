import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell flex min-h-dvh w-full min-w-0 max-w-full flex-col">
      <SiteHeader />
      <div className="app-main w-full min-w-0 max-w-full flex-1">{children}</div>
      <SiteFooter />
    </div>
  );
}
