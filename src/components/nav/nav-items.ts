import { Flame, Globe, Inbox, Orbit, Settings, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

/** Themed names for places (spec section 10). */
export const NAV_ITEMS: NavItem[] = [
  { href: "/bridge", label: "Bridge", icon: Flame },
  { href: "/signals", label: "Signals", icon: Inbox },
  { href: "/star-map", label: "Star Map", icon: Orbit },
  { href: "/worlds", label: "Worlds", icon: Globe },
  { href: "/settings", label: "Settings", icon: Settings },
];
