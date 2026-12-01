-- RLS isolation test for public.settings.
-- Runs against any Supabase database and leaves no trace: the block always
-- ends by raising, which rolls back the fake users and their settings rows.
--   Result 'RLS_OK ...'   -> all checks passed
--   Result 'RLS_FAIL ...' -> a check failed (message says which)
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  n int;
  failures text := '';
begin
  insert into auth.users (id, instance_id, aud, role, email)
  values (a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-a@test.invalid'),
         (b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'rls-b@test.invalid');

  -- 1. New-user trigger created a settings row for each user.
  select count(*) into n from public.settings where user_id in (a, b);
  if n <> 2 then failures := failures || ' bootstrap:' || n; end if;

  -- 2. User A with MFA sees only their own row.
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', a, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  select count(*) into n from public.settings;
  if n <> 1 then failures := failures || ' own_rows:' || n; end if;
  select count(*) into n from public.settings where user_id = b;
  if n <> 0 then failures := failures || ' sees_other:' || n; end if;

  -- 3. User A cannot update user B's row.
  update public.settings set push_daily_cap = 99 where user_id = b;
  get diagnostics n = row_count;
  if n <> 0 then failures := failures || ' updates_other:' || n; end if;

  -- 4. User A without MFA (aal1) sees nothing.
  perform set_config('request.jwt.claims',
    json_build_object('sub', a, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  select count(*) into n from public.settings;
  if n <> 0 then failures := failures || ' no_mfa_reads:' || n; end if;

  -- 5. Anonymous sees nothing.
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.settings;
  if n <> 0 then failures := failures || ' anon_reads:' || n; end if;

  if failures = '' then
    raise exception 'RLS_OK settings: bootstrap, own-row, cross-user read/update, mfa gate, anon';
  else
    raise exception 'RLS_FAIL settings:%', failures;
  end if;
end;
$$;
