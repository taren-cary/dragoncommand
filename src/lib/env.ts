import "server-only";

/** Server env with clear errors when something isn't configured yet. */
export function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const appUrl = () => (process.env.APP_URL ?? "https://dragon-command-eight.vercel.app").replace(/\/$/, "");

/** Constant-time check of a bearer secret (cron + setup routes). */
export function checkBearer(header: string | null, secretName: string): boolean {
  const secret = process.env[secretName];
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const given = header.slice(7);
  if (given.length !== secret.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ secret.charCodeAt(i);
  return diff === 0;
}
