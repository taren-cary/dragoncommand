-- Weekly-target routines ("gym 4-6 times a week, mainly Mon-Thu").
--
-- A weekly_target routine has main days (task + reminder), bonus days (a task
-- only when useful: a make-up with a reminder if behind, a quiet bonus if on
-- track), and days off. One task per day, keyed by occurs_on. Missed days
-- expire to 'missed' instead of turning overdue. Scored per week.

-- Routines ---------------------------------------------------------------------
alter table public.routines
  add column weekly_min smallint check (weekly_min between 1 and 7),
  add column weekly_max smallint check (weekly_max between 1 and 7),
  add column main_days smallint[] check (main_days <@ array[0,1,2,3,4,5,6]::smallint[]),
  add column bonus_days smallint[] not null default '{}' check (bonus_days <@ array[0,1,2,3,4,5,6]::smallint[]),
  add column remind_time time,
  add column last_scored_week date;

alter table public.routines drop constraint routines_rule_type_check;
alter table public.routines add constraint routines_rule_type_check
  check (rule_type in ('rrule', 'interval_days', 'interval_miles', 'weekly_target'));

alter table public.routines drop constraint routines_rule_shape;
alter table public.routines add constraint routines_rule_shape check (
  (rule_type = 'rrule' and rrule is not null)
  or (rule_type = 'interval_days' and interval_days is not null)
  or (rule_type = 'interval_miles' and interval_miles is not null)
  or (rule_type = 'weekly_target' and weekly_min is not null and weekly_max >= weekly_min
      and cardinality(main_days) > 0 and not (main_days && bonus_days))
);

-- Tasks ------------------------------------------------------------------------
-- missed = the day passed; skipped = a rest day on purpose.
alter table public.tasks drop constraint tasks_status_check;
alter table public.tasks add constraint tasks_status_check
  check (status in ('todo', 'doing', 'done', 'dropped', 'missed', 'skipped'));

alter table public.tasks
  add column occurs_on date,
  add column day_role text check (day_role in ('main', 'bonus', 'makeup'));

-- One instance per routine per day (makes the sweep idempotent).
create unique index tasks_routine_day_uniq on public.tasks (routine_id, occurs_on)
  where routine_id is not null and occurs_on is not null;

-- Reminders --------------------------------------------------------------------
-- 'routine' = the fixed-time nudge for a weekly-target day (e.g. 2 PM).
alter table public.reminders drop constraint reminders_kind_check;
alter table public.reminders add constraint reminders_kind_check
  check (kind in ('due', 'lead', 'snooze', 'routine'));

-- Weekly-target instances carry their own reminder; skip the due-date ones.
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

  if not open or new.due_at is null or new.day_role is not null then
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

-- complete_task: the next routine instance keeps the date-only flag (was lost).
create or replace function public.complete_task(p_task_id uuid, p_next_due timestamptz default null)
returns uuid
language plpgsql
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
       set last_done_at = now(),
           next_due_at = case when rule_type = 'weekly_target' then next_due_at else p_next_due end
     where id = t.routine_id
    returning * into r;

    if p_next_due is not null and r.archived_at is null and r.rule_type <> 'weekly_target'
       and not exists (select 1 from public.tasks
                        where routine_id = t.routine_id and status in ('todo', 'doing')
                          and archived_at is null) then
      insert into public.tasks (user_id, world_id, mission_id, routine_id, title, notes, kind,
                                due_at, due_all_day, duration_min, energy, context, priority, miss_cost,
                                is_critical, agent_eligible, location)
      values (t.user_id, t.world_id, t.mission_id, t.routine_id, t.title, t.notes, t.kind,
              p_next_due, t.due_all_day, t.duration_min, t.energy, t.context, t.priority, t.miss_cost,
              t.is_critical, t.agent_eligible, t.location)
      returning id into next_id;
    end if;
  end if;

  return next_id;
end;
$$;
