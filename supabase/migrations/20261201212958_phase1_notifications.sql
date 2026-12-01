-- Phase 1: notifications
-- push_subscriptions, notification_rules, reminders, notifications
-- Reminders are generated in the database from each task's due time and the
-- matching rule, so they exist even if the app or the AI is down.

alter table public.tasks
  add column due_all_day boolean not null default false;
comment on column public.tasks.due_all_day is
  'Date-only due: due_at is 23:59 local that day; reminders fire at settings.all_day_reminder_time.';

alter table public.settings
  add column all_day_reminder_time time not null default '10:00';

-- push_subscriptions -------------------------------------------------------------
create table public.push_subscriptions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint         text not null unique,
  p256dh           text not null,
  auth             text not null,
  user_agent       text,
  last_success_at  timestamptz,
  failure_count    integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  archived_at      timestamptz
);

-- notification_rules -------------------------------------------------------------
create table public.notification_rules (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind         text not null check (kind in ('task', 'bill', 'errand', 'appointment', 'briefing')),
  -- How long before the due time to remind. '0' = at the due time.
  lead_times   interval[] not null default '{0}',
  channels     text[] not null default '{push,telegram}',
  quiet_hours  jsonb,          -- per-kind override; null = use settings.quiet_hours
  escalation   jsonb,          -- Phase 2+: push -> telegram -> sms ladder for critical items
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  archived_at  timestamptz,
  constraint notification_rules_user_kind_key unique (user_id, kind)
);

-- reminders ----------------------------------------------------------------------
create table public.reminders (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id     uuid not null,
  fire_at     timestamptz not null,
  kind        text not null default 'due' check (kind in ('due', 'lead', 'snooze')),
  status      text not null default 'pending'
                check (status in ('pending', 'sending', 'sent', 'skipped', 'cancelled')),
  attempt     integer not null default 0,
  claimed_at  timestamptz,
  sent_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz,
  constraint reminders_id_user_key unique (id, user_id),
  constraint reminders_task_fk foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete cascade
);

-- notifications (every alert sent, one row per channel) ---------------------------
create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  channel      text not null check (channel in ('push', 'telegram', 'sms', 'email')),
  kind         text not null check (kind in ('reminder', 'briefing', 'neglect', 'escalation', 'test', 'agent')),
  task_id      uuid,
  reminder_id  uuid,
  entity_ref   jsonb,
  title        text,
  body         text,
  is_critical  boolean not null default false,
  -- Retries never double-send: the sender inserts this key first and skips on conflict.
  dedupe_key   text not null unique,
  status       text not null default 'pending' check (status in ('pending', 'sent', 'failed', 'skipped')),
  sent_at      timestamptz,
  acted_at     timestamptz,
  action       text check (action in ('done', 'snooze', 'tomorrow', 'open')),
  error        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  archived_at  timestamptz,
  constraint notifications_task_fk foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete set null (task_id),
  constraint notifications_reminder_fk foreign key (reminder_id, user_id)
    references public.reminders (id, user_id) on delete set null (reminder_id)
);

create index push_subscriptions_user_idx  on public.push_subscriptions (user_id);
create index notification_rules_user_idx  on public.notification_rules (user_id);
create index reminders_due_idx            on public.reminders (status, fire_at);
create index reminders_task_idx           on public.reminders (task_id);
create index reminders_user_idx           on public.reminders (user_id);
create index notifications_user_sent_idx  on public.notifications (user_id, channel, sent_at);
create index notifications_task_idx       on public.notifications (task_id);
create index notifications_reminder_idx   on public.notifications (reminder_id);

do $$
declare t text;
begin
  foreach t in array array['push_subscriptions','notification_rules','reminders','notifications']
  loop
    execute format('create trigger %1$s_set_updated_at before update on public.%1$I
                    for each row execute function public.set_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s: owner can read" on public.%1$I for select to authenticated
                    using ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: owner can insert" on public.%1$I for insert to authenticated
                    with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: owner can update" on public.%1$I for update to authenticated
                    using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: owner can delete" on public.%1$I for delete to authenticated
                    using ((select auth.uid()) = user_id)', t);
    execute format('create policy "%1$s: require mfa" on public.%1$I as restrictive for all to authenticated
                    using ((select public.is_mfa_verified())) with check ((select public.is_mfa_verified()))', t);
  end loop;
end;
$$;

-- Reminder generation ------------------------------------------------------------
-- Rebuilds a task's pending due/lead reminders whenever its due time, status,
-- kind or archive state changes. Snoozes are kept unless the task is closed.
create or replace function public.tasks_sync_reminders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  leads interval[];
  tz text;
  all_day_at time;
  open boolean := new.status in ('todo', 'doing') and new.archived_at is null;
begin
  delete from public.reminders
   where task_id = new.id and status = 'pending'
     and (kind in ('due', 'lead') or not open);

  if not open or new.due_at is null then
    return new;
  end if;

  select coalesce(
           (select r.lead_times from public.notification_rules r
             where r.user_id = new.user_id and r.kind = new.kind and r.archived_at is null),
           (select r.lead_times from public.notification_rules r
             where r.user_id = new.user_id and r.kind = 'task' and r.archived_at is null),
           '{0}'::interval[])
    into leads;

  select s.timezone, s.all_day_reminder_time into tz, all_day_at
    from public.settings s where s.user_id = new.user_id;
  tz := coalesce(tz, 'America/New_York');
  all_day_at := coalesce(all_day_at, '10:00'::time);

  insert into public.reminders (user_id, task_id, fire_at, kind)
  select new.user_id, new.id, f.fire_at, case when f.lead = interval '0' then 'due' else 'lead' end
    from (
      select lt as lead,
             case when new.due_all_day
                  then (((new.due_at at time zone tz)::date + all_day_at) - lt) at time zone tz
                  else new.due_at - lt
             end as fire_at
        from unnest(leads) as lt
    ) f
   where f.fire_at > now();

  return new;
end;
$$;

revoke execute on function public.tasks_sync_reminders() from public, anon, authenticated;

create trigger tasks_sync_reminders
  after insert or update of due_at, due_all_day, status, kind, archived_at on public.tasks
  for each row execute function public.tasks_sync_reminders();

-- Sender support (server only) ---------------------------------------------------
-- Claims due reminders for the cron sender. Rows stuck in 'sending' for 5+
-- minutes (a crashed run) are reclaimed, so nothing is lost; notifications'
-- dedupe_key stops a reclaimed reminder from being sent twice.
create or replace function public.claim_due_reminders(p_limit integer default 50)
returns setof public.reminders
language sql
security invoker
set search_path = ''
as $$
  update public.reminders r
     set status = 'sending', claimed_at = now(), attempt = r.attempt + 1
   where r.id in (
     select id from public.reminders
      where (status = 'pending' and fire_at <= now())
         or (status = 'sending' and claimed_at < now() - interval '5 minutes')
      order by fire_at
      limit p_limit
      for update skip locked)
  returning r.*;
$$;

revoke execute on function public.claim_due_reminders(integer) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(integer) to service_role;

-- Default rules ------------------------------------------------------------------
create or replace function public.seed_default_notification_rules(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notification_rules (user_id, kind, lead_times)
  values
    (p_user_id, 'task',        '{0}'),
    (p_user_id, 'errand',      '{0}'),
    (p_user_id, 'appointment', '{1 hour}'),
    (p_user_id, 'bill',        '{3 days, 0}'),
    (p_user_id, 'briefing',    '{0}')
  on conflict (user_id, kind) do nothing;
$$;

revoke execute on function public.seed_default_notification_rules(uuid) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.settings (user_id) values (new.id);
  perform public.seed_default_worlds(new.id);
  perform public.seed_default_notification_rules(new.id);
  return new;
end;
$$;

select public.seed_default_notification_rules(id) from auth.users;
