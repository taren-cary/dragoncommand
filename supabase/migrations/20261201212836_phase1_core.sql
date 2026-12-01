-- Phase 1: core objects
-- worlds, missions, routines, tasks, task_links, checklist_items, inbox_items, notes
--
-- Ownership: every table has user_id + RLS. Cross-table references use
-- composite foreign keys (child.ref_id, child.user_id) -> parent(id, user_id),
-- so a row can never point at another user's world/mission/task, even via the
-- service role.

-- Shared RLS helper: owner policies for a table ---------------------------------
-- (Policies are written out per table below; this comment documents the shape.)
--   select/insert/update/delete to authenticated using/with check
--     ((select auth.uid()) = user_id)
--   plus a restrictive "require mfa" policy for all commands.

-- worlds -------------------------------------------------------------------------
create table public.worlds (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name                 text not null check (length(name) between 1 and 60),
  slug                 text not null check (slug ~ '^[a-z0-9-]{1,40}$'),
  tier                 text not null default 'active'
                         check (tier in ('core', 'active', 'maintenance', 'dormant')),
  color_token          text not null default 'planet-ember',
  icon                 text not null default 'globe',
  weekly_hours_budget  numeric(5,1) check (weekly_hours_budget >= 0),
  neglect_days         integer not null default 14 check (neglect_days > 0),
  sort_order           integer not null default 0,
  last_touched_at      timestamptz not null default now(),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  archived_at          timestamptz,
  constraint worlds_user_slug_key unique (user_id, slug),
  constraint worlds_id_user_key unique (id, user_id)
);

-- missions -----------------------------------------------------------------------
create table public.missions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  world_id         uuid not null,
  title            text not null check (length(title) between 1 and 200),
  status           text not null default 'in_progress'
                     check (status in ('idea', 'in_progress', 'ongoing', 'paused', 'done', 'killed')),
  objective        text,
  done_definition  text,
  next_task_id     uuid,
  target_date      date,
  kill_criteria    text,
  notion_id        text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  archived_at      timestamptz,
  constraint missions_id_user_key unique (id, user_id),
  constraint missions_world_fk foreign key (world_id, user_id)
    references public.worlds (id, user_id) on delete cascade
);

-- routines -----------------------------------------------------------------------
create table public.routines (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  world_id        uuid,
  title           text not null check (length(title) between 1 and 200),
  rule_type       text not null check (rule_type in ('rrule', 'interval_days', 'interval_miles')),
  rrule           text,
  interval_days   integer check (interval_days > 0),
  interval_miles  integer check (interval_miles > 0),
  anchor          text not null default 'fixed' check (anchor in ('fixed', 'after_completion')),
  -- Defaults copied onto each generated task: kind, duration_min, energy, context,
  -- priority, miss_cost, is_critical, mission_id, location, notes.
  template        jsonb not null default '{}'::jsonb,
  stability_score numeric(5,2) not null default 50 check (stability_score between 0 and 100),
  last_done_at    timestamptz,
  next_due_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  archived_at     timestamptz,
  constraint routines_id_user_key unique (id, user_id),
  constraint routines_world_fk foreign key (world_id, user_id)
    references public.worlds (id, user_id) on delete set null (world_id),
  constraint routines_rule_shape check (
    (rule_type = 'rrule' and rrule is not null) or
    (rule_type = 'interval_days' and interval_days is not null) or
    (rule_type = 'interval_miles' and interval_miles is not null)
  )
);

-- inbox_items (raw captures) -----------------------------------------------------
create table public.inbox_items (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source            text not null
                      check (source in ('quick_add', 'text', 'voice', 'photo', 'email', 'share', 'telegram')),
  raw_content       text,
  file_url          text,
  parsed_json       jsonb,
  parse_confidence  numeric(3,2) check (parse_confidence between 0 and 1),
  status            text not null default 'new'
                      check (status in ('new', 'needs_confirm', 'accepted', 'dismissed')),
  task_id           uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  archived_at       timestamptz,
  constraint inbox_items_id_user_key unique (id, user_id)
);

-- tasks --------------------------------------------------------------------------
create table public.tasks (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  world_id         uuid,           -- null = lives in Signals (the Inbox)
  mission_id       uuid,
  routine_id       uuid,
  source_inbox_id  uuid,
  title            text not null check (length(title) between 1 and 300),
  notes            text,
  kind             text not null default 'task' check (kind in ('task', 'bill', 'errand', 'appointment')),
  status           text not null default 'todo' check (status in ('todo', 'doing', 'done', 'dropped')),
  due_at           timestamptz,
  scheduled_start  timestamptz,
  duration_min     integer check (duration_min > 0 and duration_min <= 1440),
  energy           text check (energy in ('high', 'low')),
  context          text check (context in ('phone', 'laptop', 'errand', 'home', 'bar')),
  priority         text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  miss_cost        text not null default 'none'
                     check (miss_cost in ('none', 'low', 'fee', 'penalty', 'lead')),
  is_critical      boolean not null default false,
  agent_eligible   boolean not null default false,
  location         text,
  completed_at     timestamptz,
  snoozed_until    timestamptz,
  notion_id        text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  archived_at      timestamptz,
  constraint tasks_id_user_key unique (id, user_id),
  constraint tasks_world_fk foreign key (world_id, user_id)
    references public.worlds (id, user_id) on delete set null (world_id),
  constraint tasks_mission_fk foreign key (mission_id, user_id)
    references public.missions (id, user_id) on delete set null (mission_id),
  constraint tasks_routine_fk foreign key (routine_id, user_id)
    references public.routines (id, user_id) on delete set null (routine_id),
  constraint tasks_inbox_fk foreign key (source_inbox_id, user_id)
    references public.inbox_items (id, user_id) on delete set null (source_inbox_id),
  constraint tasks_done_has_time check (status <> 'done' or completed_at is not null)
);

alter table public.missions
  add constraint missions_next_task_fk foreign key (next_task_id, user_id)
    references public.tasks (id, user_id) on delete set null (next_task_id);

alter table public.inbox_items
  add constraint inbox_items_task_fk foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete set null (task_id);

-- task_links (dependencies: task_id blocks blocks_task_id) ------------------------
create table public.task_links (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id         uuid not null,
  blocks_task_id  uuid not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  archived_at     timestamptz,
  constraint task_links_pair_key unique (task_id, blocks_task_id),
  constraint task_links_not_self check (task_id <> blocks_task_id),
  constraint task_links_task_fk foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete cascade,
  constraint task_links_blocks_fk foreign key (blocks_task_id, user_id)
    references public.tasks (id, user_id) on delete cascade
);

-- checklist_items ----------------------------------------------------------------
create table public.checklist_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id     uuid not null,
  text        text not null check (length(text) between 1 and 300),
  done        boolean not null default false,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz,
  constraint checklist_items_task_fk foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete cascade
);

-- notes --------------------------------------------------------------------------
create table public.notes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  world_id    uuid,
  mission_id  uuid,
  title       text not null default '' check (length(title) <= 200),
  body        jsonb not null default '{}'::jsonb,
  kind        text not null default 'brainstorm'
                check (kind in ('brainstorm', 'journal', 'meeting', 'imported')),
  notion_id   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz,
  constraint notes_world_fk foreign key (world_id, user_id)
    references public.worlds (id, user_id) on delete set null (world_id),
  constraint notes_mission_fk foreign key (mission_id, user_id)
    references public.missions (id, user_id) on delete set null (mission_id)
);

-- Indexes (user_id first: every query is per user) --------------------------------
create index worlds_user_idx            on public.worlds (user_id, sort_order);
create index missions_user_world_idx    on public.missions (user_id, world_id, status);
create index missions_next_task_idx     on public.missions (next_task_id);
create index routines_user_idx          on public.routines (user_id);
create index routines_world_idx         on public.routines (world_id);
create index inbox_items_user_status_idx on public.inbox_items (user_id, status);
create index inbox_items_task_idx       on public.inbox_items (task_id);
create index tasks_user_status_due_idx  on public.tasks (user_id, status, due_at);
create index tasks_world_idx            on public.tasks (world_id);
create index tasks_mission_idx          on public.tasks (mission_id);
create index tasks_routine_idx          on public.tasks (routine_id);
create index tasks_inbox_idx            on public.tasks (source_inbox_id);
create index task_links_user_idx        on public.task_links (user_id);
create index task_links_blocks_idx      on public.task_links (blocks_task_id);
create index checklist_items_task_idx   on public.checklist_items (task_id);
create index checklist_items_user_idx   on public.checklist_items (user_id);
create index notes_user_idx             on public.notes (user_id);
create index notes_world_idx            on public.notes (world_id);
create index notes_mission_idx          on public.notes (mission_id);

-- Notion import is re-runnable: one row per Notion id per user.
create unique index missions_notion_key on public.missions (user_id, notion_id) where notion_id is not null;
create unique index tasks_notion_key    on public.tasks (user_id, notion_id) where notion_id is not null;
create unique index notes_notion_key    on public.notes (user_id, notion_id) where notion_id is not null;

-- updated_at triggers, RLS, policies (same shape for every table) ----------------
do $$
declare t text;
begin
  foreach t in array array['worlds','missions','routines','inbox_items','tasks','task_links','checklist_items','notes']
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

-- Keep completed_at in step with status, whichever path changed it.
create or replace function public.tasks_track_completion()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'done' and new.completed_at is null then
    new.completed_at := now();
  elsif new.status <> 'done' then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger tasks_track_completion
  before insert or update of status on public.tasks
  for each row execute function public.tasks_track_completion();

-- Completing a task --------------------------------------------------------------
-- Marks the task done (idempotent: a second Done tap is a no-op), touches the
-- world, and for routine tasks records completion and creates the next
-- instance at p_next_due (computed in app code by lib/recurrence, unit-tested).
-- security invoker: RLS applies to signed-in users; the service role (Telegram,
-- push actions) passes through, and user_id always comes from the task itself.
create or replace function public.complete_task(p_task_id uuid, p_next_due timestamptz default null)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  t public.tasks;
  r public.routines;
  next_id uuid;
begin
  update public.tasks
     set status = 'done', completed_at = now()
   where id = p_task_id and status in ('todo', 'doing') and archived_at is null
  returning * into t;

  if not found then
    return null;
  end if;

  if t.world_id is not null then
    update public.worlds set last_touched_at = now() where id = t.world_id;
  end if;

  if t.routine_id is not null then
    update public.routines
       set last_done_at = now(), next_due_at = p_next_due
     where id = t.routine_id
    returning * into r;

    if p_next_due is not null and r.archived_at is null
       and not exists (select 1 from public.tasks
                        where routine_id = t.routine_id and status in ('todo', 'doing')
                          and archived_at is null) then
      insert into public.tasks (user_id, world_id, mission_id, routine_id, title, notes, kind,
                                due_at, duration_min, energy, context, priority, miss_cost,
                                is_critical, agent_eligible, location)
      values (t.user_id, t.world_id, t.mission_id, t.routine_id, t.title, t.notes, t.kind,
              p_next_due, t.duration_min, t.energy, t.context, t.priority, t.miss_cost,
              t.is_critical, t.agent_eligible, t.location)
      returning id into next_id;
    end if;
  end if;

  return next_id;
end;
$$;

revoke execute on function public.complete_task(uuid, timestamptz) from public, anon;
grant execute on function public.complete_task(uuid, timestamptz) to authenticated, service_role;

-- Bridge flag: In Progress missions without a live next action ------------------
create view public.v_missions_flagged
with (security_invoker = true) as
select m.*
  from public.missions m
  left join public.tasks t on t.id = m.next_task_id
 where m.status = 'in_progress'
   and m.archived_at is null
   and (m.next_task_id is null or t.status in ('done', 'dropped') or t.archived_at is not null);

-- Starting worlds ----------------------------------------------------------------
create or replace function public.seed_default_worlds(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.worlds (user_id, name, slug, tier, color_token, icon, sort_order, neglect_days)
  values
    (p_user_id, 'Body',        'body',        'core',   'planet-jade',   'dumbbell',    10, 7),
    (p_user_id, 'Fuel',        'fuel',        'core',   'planet-sand',   'utensils',    20, 7),
    (p_user_id, 'Treasury',    'treasury',    'core',   'planet-gold',   'landmark',    30, 7),
    (p_user_id, 'The Bar',     'the-bar',     'core',   'planet-violet', 'martini',     40, 14),
    (p_user_id, 'Ride',        'ride',        'core',   'planet-plasma', 'car',         50, 21),
    (p_user_id, 'Home Base',   'home-base',   'core',   'planet-sky',    'house',       60, 7),
    (p_user_id, 'Life Admin',  'life-admin',  'core',   'planet-dust',   'folder',      70, 14),
    (p_user_id, 'Pets',        'pets',        'active', 'planet-rose',   'paw-print',   80, 14),
    (p_user_id, 'People',      'people',      'active', 'planet-rose',   'users',       90, 14),
    (p_user_id, 'Materialize', 'materialize', 'active', 'planet-ember',  'rocket',     100, 14),
    (p_user_id, 'TikTok Shop', 'tiktok-shop', 'active', 'planet-ember',  'shopping-bag', 110, 14),
    (p_user_id, 'RRR',         'rrr',         'active', 'planet-ember',  'rocket',     120, 14),
    (p_user_id, 'Sauma',       'sauma',       'active', 'planet-ember',  'sparkles',   130, 30),
    (p_user_id, 'Idea Search', 'idea-search', 'active', 'planet-gold',   'lightbulb',  140, 30)
  on conflict (user_id, slug) do nothing;
$$;

revoke execute on function public.seed_default_worlds(uuid) from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.settings (user_id) values (new.id);
  perform public.seed_default_worlds(new.id);
  return new;
end;
$$;

-- Existing users (created in Phase 0) get the starting worlds too.
select public.seed_default_worlds(id) from auth.users;
