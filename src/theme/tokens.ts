/**
 * Theme tokens for places that need literal values (metadata, manifest, canvas).
 * Must match the --dc-* variables in src/app/globals.css.
 * Components use Tailwind token classes (bg-void, text-ember, ...) instead.
 */
export const palette = {
  void: "#07080d",
  nebula: "#1b1640",
  ember: "#ff6a1a",
  gold: "#f5b942",
  plasma: "#3de0ff",
  siege: "#ff3b4e",
  starlight: "#e8e6f0",
  dust: "#8b87a3",
} as const;

export type PaletteToken = keyof typeof palette;
