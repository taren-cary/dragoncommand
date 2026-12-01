// Fails if raw colors appear in app code. Theme tokens only (CLAUDE.md).
// Allowed homes for literal colors: src/app/globals.css and src/theme/.
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const ROOT = new URL("..", import.meta.url);
const SRC = join(ROOT.pathname.replace(/^\/([A-Za-z]:)/, "$1"), "src");
const ALLOWED = [join("src", "app", "globals.css"), join("src", "theme") + sep];
const PATTERNS = [/#[0-9a-fA-F]{3,8}\b(?![\w-])/g, /\b(?:rgb|rgba|hsl|hsla|oklch)\(\s*\d/g];

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(p);
    else if (/\.(tsx?|css)$/.test(entry.name)) yield p;
  }
}

const problems = [];
for await (const file of walk(decodeURIComponent(SRC))) {
  const rel = relative(join(decodeURIComponent(SRC), ".."), file);
  if (ALLOWED.some((a) => rel === a || rel.startsWith(a))) continue;
  const lines = (await readFile(file, "utf8")).split("\n");
  lines.forEach((line, i) => {
    for (const re of PATTERNS) {
      for (const m of line.matchAll(re)) problems.push(`${rel}:${i + 1}  ${m[0]}`);
    }
  });
}

if (problems.length) {
  console.error("Raw colors found (use theme tokens instead):\n" + problems.join("\n"));
  process.exit(1);
}
console.log("check:tokens ok");
