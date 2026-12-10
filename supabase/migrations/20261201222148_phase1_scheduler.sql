-- Phase 1: scheduler, realtime, defaults
-- pg_cron calls the app's /api/cron/* routes through pg_net. The URL and the
-- bearer secret live in Supabase Vault (names: app_url, cron_secret); they are
-- created outside migrations so no secret is ever committed.

-- Helper: POST to an app cron route with the shared secret ---------------------
create or replace function public.call_app_cron(p_path text)
returns bigint
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'app_url') || p_path,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 25000
  );
$$;

revoke execute on function public.call_app_cron(text) from public, anon, authenticated;

select cron.schedule('dc-reminders',  '* * * * *',    $$select public.call_app_cron('/api/cron/reminders')$$);
select cron.schedule('dc-briefing',   '*/15 * * * *', $$select public.call_app_cron('/api/cron/briefing')$$);
select cron.schedule('dc-recurrence', '7 * * * *',    $$select public.call_app_cron('/api/cron/recurrence')$$);
-- Keep pg_net's response log small.
select cron.schedule('dc-net-cleanup', '23 4 * * *',  $$delete from net._http_response where created < now() - interval '2 days'$$);

-- Realtime: captures from Telegram / other devices appear live (RLS still applies).
alter publication supabase_realtime add table public.tasks, public.inbox_items, public.missions;

-- Default quiet hours: a late-night sleep window (editable in Settings).
alter table public.settings
  alter column quiet_hours set default '[{"start":"03:00","end":"10:00","label":"sleep"}]'::jsonb;
update public.settings
   set quiet_hours = '[{"start":"03:00","end":"10:00","label":"sleep"}]'::jsonb
 where quiet_hours = '[]'::jsonb;

-- Notion import upserts on (user_id, notion_id); ON CONFLICT needs a
-- non-partial unique index (NULLs stay distinct, so native rows are unaffected).
create unique index missions_user_notion_key on public.missions (user_id, notion_id);
create unique index tasks_user_notion_key    on public.tasks (user_id, notion_id);
create unique index notes_user_notion_key    on public.notes (user_id, notion_id);
