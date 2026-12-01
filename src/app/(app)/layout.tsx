import { Suspense } from "react";
import { BottomNav, SideNav } from "@/components/nav/app-nav";

/** Authed shell. The proxy has already gated access (signed in + two-factor). */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh">
      <Suspense>
        <SideNav />
      </Suspense>
      <main className="flex-1 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-28 md:px-10 md:pb-10">
        {children}
      </main>
      <Suspense>
        <BottomNav />
      </Suspense>
    </div>
  );
}
