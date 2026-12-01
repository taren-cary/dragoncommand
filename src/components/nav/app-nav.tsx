"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Sigil } from "@/components/brand/sigil";
import { NAV_ITEMS } from "./nav-items";
import { Plus } from "lucide-react";
import { useQuickAdd } from "@/components/quick-add/quick-add";

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
}

/** Phone: fixed bottom bar, thumb reachable, 44px+ targets, clears the home indicator. */
export function BottomNav() {
  const isActive = useIsActive();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-sidebar/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  active ? "text-ember" : "text-dust hover:text-starlight",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Desktop: left sidebar. */
export function SideNav() {
  const isActive = useIsActive();
  return (
    <nav
      aria-label="Main"
      className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-sidebar-border bg-sidebar px-3 py-6 md:flex"
    >
      <Link href="/bridge" className="flex items-center gap-3 px-2">
        <Sigil size={36} className="rounded-lg" />
        <span className="font-heading text-sm text-starlight">Dragon Command</span>
      </Link>
      <SideQuickAdd />
      <ul className="flex flex-col gap-1">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-tap items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-ember"
                    : "text-dust hover:bg-sidebar-accent/60 hover:text-starlight",
                )}
              >
                <Icon className="size-5" aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function SideQuickAdd() {
  const { open } = useQuickAdd();
  return (
    <button
      type="button"
      onClick={() => open()}
      className="flex min-h-tap items-center justify-between gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground"
    >
      <span className="flex items-center gap-2">
        <Plus className="size-4" aria-hidden /> Add task
      </span>
      <kbd className="font-mono text-[10px] opacity-70">Ctrl K</kbd>
    </button>
  );
}
