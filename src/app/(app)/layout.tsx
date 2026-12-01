import { Suspense } from "react";
import { BottomNav, SideNav } from "@/components/nav/app-nav";
import { ShellProviders } from "@/components/providers/shell-providers";

/** Authed shell. The proxy has already gated access (signed in + two-factor). */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <ShellProviders>
      <div className="flex min-h-dvh">
        <Suspense>
          <SideNav />
        </Suspense>
        <main className="min-w-0 flex-1 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-36 md:px-10 md:pb-10">
          {children}
        </main>
        <Suspense>
          <BottomNav />
        </Suspense>
      </div>
    </ShellProviders>
  );
}
