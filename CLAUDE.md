# Dragon Command
Personal life command center for one user (Taren). Full spec: docs/SPEC.md.

## Stack
Next.js (App Router) + TypeScript + Tailwind + shadcn/ui + Framer Motion
Supabase: Postgres, Auth, Storage, Realtime, Edge Functions, pg_cron
TanStack Query for data. web-push (VAPID) for notifications. grammY for the Telegram bot.
Claude API for parsing, planning and agents. Deployed on Vercel.

## Rules
- Build only the current phase in docs/SPEC.md section 13. Stop and list acceptance checks when done.
- Every table: id uuid, user_id, created_at, updated_at, archived_at; RLS on user_id.
- Times stored in UTC, displayed in America/New_York. Recurrence = RRULE strings.
- Mobile first. Bottom nav on phone, sidebar on desktop. Min tap target 44px.
- Theme tokens only (no raw hex in components). Respect prefers-reduced-motion.
- No Act-tier agent action without an approval record. Write a test for this.
- Never store card or bank account numbers.
- Unit-test recurrence, priority scoring and the daily planner.
- Keep secrets in env vars / Supabase Vault. Never commit .env.