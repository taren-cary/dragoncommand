-- Weekly-target routines: rule shape, one task per day, no auto due-reminders,
-- no next-instance spawn on completion, and the date-only flag carried over by
-- complete_task for ordinary routines. Always rolls back.
--   'WT_OK ...' / 'WT_FAIL ...'
do $$
declare
  a uuid := gen_random_uuid();
  a_world uuid;
  r_weekly uuid; r_daily uuid;
  t1 uuid; t_daily uuid; spawned uuid;
  n int;
  flag boolean;
  failures text := '';
  today date := (now() at time zone 'America/New_York')::date;
begin
  insert into auth.users (id, instance_id, aud, role, email)
  values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'wt-a@test.invalid');

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  select id into a_world from public.worlds where slug = 'body';

  -- Shape: weekly_target needs min, max >= min, main days, no day both main and bonus.
  begin
    insert into public.routines (world_id, title, rule_type) values (a_world, 'bad', 'weekly_target');
    failures := failures || ' shape_missing_allowed';
  exception when check_violation then null;
  end;
  begin
    insert into public.routines (world_id, title, rule_type, weekly_min, weekly_max, main_days, bonus_days)
    values (a_world, 'bad', 'weekly_target', 4, 6, '{1,2}', '{2,5}');
    failures := failures || ' overlap_allowed';
  exception when check_violation then null;
  end;
  begin
    insert into public.routines (world_id, title, rule_type, weekly_min, weekly_max, main_days)
    values (a_world, 'bad', 'weekly_target', 5, 3, '{1}');
    failures := failures || ' max_below_min_allowed';
  exception when check_violation then null;
  end;

  insert into public.routines (world_id, title, rule_type, weekly_min, weekly_max, main_days, bonus_days, remind_time)
  values (a_world, 'Gym', 'weekly_target', 4, 6, '{1,2,3,4}', '{5,6}', '14:00')
  returning id into r_weekly;

  -- Today's instance: due end of day, date-only. No automatic due reminder.
  insert into public.tasks (world_id, routine_id, title, occurs_on, day_role, due_at, due_all_day)
  values (a_world, r_weekly, 'Gym', today, 'main', ((today + time '23:59') at time zone 'America/New_York') + interval '1 day', true)
  returning id into t1;
  select count(*) into n from public.reminders where task_id = t1;
  if n <> 0 then failures := failures || ' auto_reminders:' || n; end if;

  -- One per routine per day.
  begin
    insert into public.tasks (world_id, routine_id, title, occurs_on, day_role)
    values (a_world, r_weekly, 'Gym again', today, 'main');
    failures := failures || ' duplicate_day_allowed';
  exception when unique_violation then null;
  end;

  -- The fixed-time 'routine' reminder survives updates while open, goes when closed.
  insert into public.reminders (task_id, fire_at, kind) values (t1, now() + interval '1 hour', 'routine');
  update public.tasks set title = 'Gym!' where id = t1;
  select count(*) into n from public.reminders where task_id = t1 and status = 'pending';
  if n <> 1 then failures := failures || ' routine_reminder_kept:' || n; end if;

  -- Completing it spawns nothing (the sweep plans each day) even if a next due is passed.
  select public.complete_task(t1, now() + interval '1 day') into spawned;
  if spawned is not null then failures := failures || ' weekly_spawned_next'; end if;
  select count(*) into n from public.reminders where task_id = t1 and status = 'pending';
  if n <> 0 then failures := failures || ' reminder_after_done:' || n; end if;

  -- New statuses accepted.
  insert into public.tasks (world_id, routine_id, title, occurs_on, day_role, status)
  values (a_world, r_weekly, 'Gym', today - 1, 'main', 'missed'),
         (a_world, r_weekly, 'Gym', today - 2, 'main', 'skipped');

  -- Ordinary daily routine: the next instance keeps the date-only flag.
  insert into public.routines (world_id, title, rule_type, rrule) values (a_world, 'Stretch', 'rrule', 'FREQ=DAILY')
  returning id into r_daily;
  insert into public.tasks (world_id, routine_id, title, due_at, due_all_day)
  values (a_world, r_daily, 'Stretch', now() + interval '1 hour', true)
  returning id into t_daily;
  select public.complete_task(t_daily, now() + interval '1 day') into spawned;
  select due_all_day into flag from public.tasks where id = spawned;
  if spawned is null or flag is distinct from true then failures := failures || ' all_day_lost'; end if;

  if failures = '' then
    raise exception 'WT_OK shape, no auto reminders, one per day, routine reminder lifecycle, no spawn, statuses, all-day carried';
  else
    raise exception 'WT_FAIL%', failures;
  end if;
end;
$$;
