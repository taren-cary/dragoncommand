-- Phase 1 database test: RLS on every table, cross-user references, recurring
-- bill completion, reminder generation. Leaves no trace (always ends by raising,
-- which rolls everything back).
--   'P1_OK ...'   -> all checks passed
--   'P1_FAIL ...' -> lists the failed checks
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  a_world uuid; b_world uuid;
  a_routine uuid; a_bill uuid; next_bill uuid; again uuid;
  n int;
  due timestamptz := date_trunc('day', now()) + interval '10 days' + interval '13 hours';
  next_due timestamptz := date_trunc('day', now()) + interval '40 days' + interval '13 hours';
  t text;
  failures text := '';
begin
  insert into auth.users (id, instance_id, aud, role, email)
  values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'p1-a@test.invalid'),
         (b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'p1-b@test.invalid');

  -- Bootstrap: worlds + rules seeded for each new user.
  select count(*) into n from public.worlds where user_id = a;
  if n <> 14 then failures := failures || ' seed_worlds:' || n; end if;
  select count(*) into n from public.notification_rules where user_id = a;
  if n <> 5 then failures := failures || ' seed_rules:' || n; end if;
  select id into b_world from public.worlds where user_id = b and slug = 'treasury';

  -- Act as user A with two-factor.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', a, 'role', 'authenticated', 'aal', 'aal2')::text, true);

  select count(*) into n from public.worlds;
  if n <> 14 then failures := failures || ' own_worlds:' || n; end if;
  select id into a_world from public.worlds where slug = 'treasury';

  -- Cannot attach a task to another user's world (composite FK).
  begin
    insert into public.tasks (title, world_id) values ('sneaky', b_world);
    failures := failures || ' cross_user_fk_allowed';
  exception when foreign_key_violation then null;
  end;

  -- Cannot write rows owned by someone else.
  begin
    insert into public.tasks (user_id, title) values (b, 'forged owner');
    failures := failures || ' forged_owner_allowed';
  exception when insufficient_privilege then null;
  end;

  -- Recurring bill: routine + first instance.
  insert into public.routines (world_id, title, rule_type, rrule, template)
  values (a_world, 'Pay Pepco', 'rrule', 'FREQ=MONTHLY;BYMONTHDAY=11', '{"kind":"bill"}')
  returning id into a_routine;
  insert into public.tasks (world_id, routine_id, title, kind, due_at, miss_cost)
  values (a_world, a_routine, 'Pay Pepco', 'bill', due, 'fee')
  returning id into a_bill;

  -- Bill rule = 3 days before + at due time.
  select count(*) into n from public.reminders where task_id = a_bill and status = 'pending';
  if n <> 2 then failures := failures || ' bill_reminders:' || n; end if;

  -- Completing it creates the next one and clears the old reminders.
  select public.complete_task(a_bill, next_due) into next_bill;
  if next_bill is null then failures := failures || ' no_next_bill'; end if;
  select count(*) into n from public.tasks
   where id = next_bill and title = 'Pay Pepco' and kind = 'bill' and due_at = next_due
     and status = 'todo' and routine_id = a_routine and miss_cost = 'fee';
  if n <> 1 then failures := failures || ' next_bill_shape'; end if;
  select count(*) into n from public.tasks where id = a_bill and status = 'done' and completed_at is not null;
  if n <> 1 then failures := failures || ' old_not_done'; end if;
  select count(*) into n from public.reminders where task_id = a_bill and status = 'pending';
  if n <> 0 then failures := failures || ' old_reminders_left:' || n; end if;
  select count(*) into n from public.reminders where task_id = next_bill and status = 'pending';
  if n <> 2 then failures := failures || ' next_reminders:' || n; end if;
  select count(*) into n from public.routines where id = a_routine and last_done_at is not null and next_due_at = next_due;
  if n <> 1 then failures := failures || ' routine_not_updated'; end if;

  -- A second Done (double tap, retried push action) is a no-op.
  select public.complete_task(a_bill, next_due) into again;
  if again is not null then failures := failures || ' double_complete'; end if;
  select count(*) into n from public.tasks where routine_id = a_routine;
  if n <> 2 then failures := failures || ' duplicate_instances:' || n; end if;

  -- Worldless task lands in Signals (allowed, world_id null).
  insert into public.tasks (title) values ('inbox thing');

  -- Mission without next action is flagged.
  insert into public.missions (world_id, title) values (a_world, 'Flag me');
  select count(*) into n from public.v_missions_flagged where title = 'Flag me';
  if n <> 1 then failures := failures || ' flag_view:' || n; end if;

  -- Sender function is server-only.
  begin
    perform public.claim_due_reminders(1);
    failures := failures || ' claim_callable_by_user';
  exception when insufficient_privilege then null;
  end;

  -- User B sees none of A's rows in any table.
  perform set_config('request.jwt.claims',
    json_build_object('sub', b, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  foreach t in array array['missions','routines','tasks','inbox_items','notes','task_links',
                           'checklist_items','reminders','notifications','push_subscriptions']
  loop
    execute format('select count(*) from public.%I where user_id = $1', t) into n using a;
    if n <> 0 then failures := failures || ' b_sees_a_' || t || ':' || n; end if;
  end loop;
  select count(*) into n from public.worlds;
  if n <> 14 then failures := failures || ' b_worlds:' || n; end if;
  update public.tasks set title = 'hijack' where user_id = a;
  get diagnostics n = row_count;
  if n <> 0 then failures := failures || ' b_updates_a:' || n; end if;

  -- A without two-factor sees nothing.
  perform set_config('request.jwt.claims',
    json_build_object('sub', a, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  select count(*) into n from public.tasks;
  if n <> 0 then failures := failures || ' aal1_reads:' || n; end if;

  -- Anonymous sees nothing.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.worlds;
  if n <> 0 then failures := failures || ' anon_reads:' || n; end if;

  if failures = '' then
    raise exception 'P1_OK seeds, own-rows, cross-user FK, forged owner, bill recurrence, reminders, idempotent done, flag view, server-only claim, B isolation (10 tables), mfa gate, anon';
  else
    raise exception 'P1_FAIL%', failures;
  end if;
end;
$$;
