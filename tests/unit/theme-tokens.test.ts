import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { palette } from "@/theme/tokens";

const css = readFileSync(new URL("../../src/app/globals.css", import.meta.url), "utf8");
const rootBlock = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("theme tokens", () => {
  it("src/theme/tokens.ts matches the --dc-* CSS variables", () => {
    for (const [name, hex] of Object.entries(palette)) {
      expect(rootBlock).toContain(`--dc-${name}: ${hex};`);
    }
  });

  it.each(["starlight", "dust", "ember", "gold", "plasma", "siege"] as const)(
    "%s text meets WCAG AA on void and nebula",
    (fg) => {
      expect(contrast(palette[fg], palette.void)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(palette[fg], palette.nebula)).toBeGreaterThanOrEqual(4.5);
    },
  );
});
