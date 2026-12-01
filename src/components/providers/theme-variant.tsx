"use client";

import { useCallback, useSyncExternalStore } from "react";

const KEY = "dc-theme-variant";
const listeners = new Set<() => void>();

function read(): "default" | "dim" {
  try {
    return localStorage.getItem(KEY) === "dim" ? "dim" : "default";
  } catch {
    return "default";
  }
}

function apply(variant: "default" | "dim") {
  document.documentElement.classList.toggle("dim", variant === "dim");
}

/** Late-night "dim" theme toggle. Stored per device. */
export function useThemeVariant() {
  const variant = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => "default" as const,
  );

  const setVariant = useCallback((next: "default" | "dim") => {
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* storage unavailable: still apply for this session */
    }
    apply(next);
    listeners.forEach((l) => l());
  }, []);

  return { variant, setVariant };
}

/** Inline script that applies the saved variant before first paint (no flash). */
export const themeVariantScript = `try{if(localStorage.getItem("${KEY}")==="dim")document.documentElement.classList.add("dim")}catch(e){}`;
