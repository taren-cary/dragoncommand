import { createElement } from "react";
import {
  Car, Dumbbell, Folder, Globe, House, Landmark, Lightbulb, Martini, PawPrint, Rocket,
  ShoppingBag, Sparkles, Users, Utensils, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  car: Car, dumbbell: Dumbbell, folder: Folder, globe: Globe, house: House, landmark: Landmark,
  lightbulb: Lightbulb, martini: Martini, "paw-print": PawPrint, rocket: Rocket,
  "shopping-bag": ShoppingBag, sparkles: Sparkles, users: Users, utensils: Utensils,
};

export const WORLD_ICON_NAMES = Object.keys(ICONS);
export const PLANET_TOKENS = [
  "planet-ember", "planet-gold", "planet-plasma", "planet-violet", "planet-jade",
  "planet-rose", "planet-sky", "planet-sand", "planet-dust",
] as const;

export function worldIcon(name: string): LucideIcon {
  return ICONS[name] ?? Globe;
}

/** CSS color for a world's planet token (theme variable, never raw hex). */
export function planetColor(token: string) {
  return `var(--dc-${PLANET_TOKENS.includes(token as never) ? token : "planet-dust"})`;
}

export function WorldDot({ token, className }: { token: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2.5 shrink-0 rounded-full", className)}
      style={{ background: planetColor(token) }}
    />
  );
}

export function WorldIcon({ icon, token, className }: { icon: string; token: string; className?: string }) {
  return createElement(worldIcon(icon), {
    "aria-hidden": true,
    className: cn("size-4 shrink-0", className),
    style: { color: planetColor(token) },
  });
}
