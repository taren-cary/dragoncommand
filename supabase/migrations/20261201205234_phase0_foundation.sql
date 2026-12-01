-- Phase 0: foundation
-- Extensions, shared helpers, per-user settings, new-user bootstrap.
-- Conventions (apply to every table from here on):
--   id uuid pk, user_id -> auth.users, created_at, updated_at, archived_at
--   RLS on, policies scoped to (select auth.uid()) = user_id
--   restrictive policy requiring MFA (aal2) for all app data
--   set_updated_at trigger

-- Extensions --------------------------------------------------------------
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Helpers -----------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- True when the current session passed two-factor (TOTP) verification.
create or replace function public.is_mfa_verified()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2';
$$;

-- Settings ----------------------------------------------------------------
create table public.settings (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid()
                        references auth.users (id) on delete cascade,
  timezone            text not null default 'America/New_York',
  wake_time           time not null default '09:00',
  briefing_time       time not null default '09:15',
  plan_built          text not null default 'morning'
                        check (plan_built in ('night_before', 'morning')),
  game_layer_on       boolean not null default true,
  ai_monthly_cap_usd  numeric(8,2) not null default 20 check (ai_monthly_cap_usd >= 0),
  push_daily_cap      integer not null default 6 check (push_daily_cap >= 0),
  quiet_hours         jsonb not null default '[]'::jsonb,
  theme_variant       text not null default 'default'
                        check (theme_variant in ('default', 'dim')),
  telegram_chat_id    bigint unique,
  telegram_link_code  text unique,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  archived_at         timestamptz,
  constraint settings_user_id_key unique (user_id)
);

comment on table public.settings is 'One row per user: preferences, caps, integration links.';

create trigger settings_set_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

alter table public.settings enable row level security;

create policy "settings: owner can read"
  on public.settings for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "settings: owner can update"
  on public.settings for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Rows are created by handle_new_user(); no client insert/delete.

create policy "settings: require mfa"
  on public.settings as restrictive for all to authenticated
  using ((select public.is_mfa_verified()))
  with check ((select public.is_mfa_verified()));

-- New-user bootstrap ------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.settings (user_id) values (new.id);
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
