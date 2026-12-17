-- ============================================================================
-- OJT Daily Time Record Management System - Database Schema
-- Run this file in the Supabase SQL Editor (Dashboard -> SQL Editor -> New query).
-- Safe to run once on a fresh project.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  student_id         text not null unique
                     check (student_id ~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$'),
  full_name          text not null check (length(trim(full_name)) between 3 and 120),
  school             text not null default '',
  course             text not null default '',
  company_name       text not null default '',
  supervisor_name    text not null default '',
  training_start_date date,
  training_end_date  date,
  required_hours     numeric(6,2) not null default 486
                     check (required_hours > 0 and required_hours <= 4000),
  created_at         timestamptz not null default now(),
  constraint training_dates_order check (
    training_start_date is null
    or training_end_date is null
    or training_start_date <= training_end_date
  )
);

create table if not exists public.attendance_records (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references auth.users (id) on delete cascade,
  attendance_date    date not null,
  morning_time_in    time,
  morning_time_out   time,
  afternoon_time_in  time,
  afternoon_time_out time,
  total_hours        numeric(5,2) not null default 0,
  status             text not null default 'partial'
                     check (status in ('complete', 'partial')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (user_id, attendance_date)
);

create table if not exists public.attendance_adjustments (
  id             uuid primary key default gen_random_uuid(),
  attendance_id  uuid not null references public.attendance_records (id) on delete cascade,
  previous_values jsonb not null,
  new_values      jsonb not null,
  reason          text not null check (length(trim(reason)) >= 3),
  adjusted_by     text not null,
  created_at      timestamptz not null default now()
);

create index if not exists idx_attendance_user_date
  on public.attendance_records (user_id, attendance_date desc);

create index if not exists idx_adjustments_attendance
  on public.attendance_adjustments (attendance_id);

-- ----------------------------------------------------------------------------
-- 2. ROW LEVEL SECURITY
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.attendance_records enable row level security;
alter table public.attendance_adjustments enable row level security;

-- Profiles: students may only read their own profile.
-- There are deliberately NO insert/update/delete policies for students:
-- profile management is performed by the administrator (service role).
drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

-- Attendance: students read only their own records.
drop policy if exists attendance_select_own on public.attendance_records;
create policy attendance_select_own
  on public.attendance_records
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Attendance: students insert only their own records, only for today (Manila).
drop policy if exists attendance_insert_own_today on public.attendance_records;
create policy attendance_insert_own_today
  on public.attendance_records
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and attendance_date = ((now() at time zone 'Asia/Manila')::date)
  );

-- Attendance: students update only their own record, and only while it is today.
-- Column-level protection (identity fields, computed fields, append-only times)
-- is enforced by the attendance guard trigger below.
drop policy if exists attendance_update_own_today on public.attendance_records;
create policy attendance_update_own_today
  on public.attendance_records
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and attendance_date = ((now() at time zone 'Asia/Manila')::date)
  )
  with check (
    (select auth.uid()) = user_id
    and attendance_date = ((now() at time zone 'Asia/Manila')::date)
  );

-- No DELETE policy for students: attendance is never removable by trainees.
-- Adjustments: RLS is enabled with no policies, so only the service role
-- (Edge Functions / SQL Editor) can read or write the audit trail.

-- ----------------------------------------------------------------------------
-- 3. ATTENDANCE GUARD TRIGGER
--    All calculations and validation run here, on the trusted database side.
-- ----------------------------------------------------------------------------

create or replace function public.tg_attendance_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_uid        uuid := auth.uid();
  v_is_self    boolean;
  v_now        timestamp; -- Asia/Manila wall clock
  v_morning    numeric := 0;
  v_afternoon  numeric := 0;
  v_total      numeric;
begin
  v_now := (now() at time zone 'Asia/Manila');

  -- Students always own their row: fill in a missing user_id, and reject
  -- attempts to write a record for someone else. Service role (v_uid null)
  -- is unaffected and may set any user_id.
  if tg_op = 'INSERT' and v_uid is not null then
    if new.user_id is null then
      new.user_id := v_uid;
    elsif new.user_id <> v_uid then
      raise exception 'Cannot create attendance records for another user';
    end if;
  end if;

  v_is_self := v_uid is not null and v_uid = new.user_id;

  -- ---------------------------------------------------------------------
  -- Student-specific protections (service role bypasses these)
  -- ---------------------------------------------------------------------
  if v_is_self then
    if tg_op = 'INSERT' then
      if new.attendance_date <> v_now::date then
        raise exception 'Attendance can only be recorded for the current day';
      end if;
      if exists (
        select 1 from public.attendance_records a
        where a.user_id = new.user_id and a.attendance_date = new.attendance_date
      ) then
        raise exception 'An attendance record for today already exists';
      end if;
      new.created_at := now();
    else
      if new.id <> old.id
         or new.user_id <> old.user_id
         or new.attendance_date <> old.attendance_date
         or new.created_at is distinct from old.created_at then
        raise exception 'Record identity fields cannot be modified';
      end if;
      if old.attendance_date <> v_now::date then
        raise exception 'Past records can only be adjusted by the administrator';
      end if;
      -- Append-only: an already recorded time can never be changed or cleared.
      if (old.morning_time_in    is not null and new.morning_time_in    is distinct from old.morning_time_in)
      or (old.morning_time_out   is not null and new.morning_time_out   is distinct from old.morning_time_out)
      or (old.afternoon_time_in  is not null and new.afternoon_time_in  is distinct from old.afternoon_time_in)
      or (old.afternoon_time_out is not null and new.afternoon_time_out is distinct from old.afternoon_time_out) then
        raise exception 'Recorded times are locked. Contact your administrator for corrections.';
      end if;
    end if;
  end if;

  -- ---------------------------------------------------------------------
  -- Sequence validation (everyone, including administrators)
  -- ---------------------------------------------------------------------
  if new.morning_time_out is not null and new.morning_time_in is null then
    raise exception 'Morning time out requires a morning time in';
  end if;
  if new.afternoon_time_in is not null and new.morning_time_out is null then
    raise exception 'Afternoon session requires the morning session to be completed first';
  end if;
  if new.afternoon_time_out is not null and new.afternoon_time_in is null then
    raise exception 'Afternoon time out requires an afternoon time in';
  end if;

  if new.morning_time_in is not null and new.morning_time_out is not null then
    if new.morning_time_out <= new.morning_time_in then
      raise exception 'Morning time out must be after morning time in';
    end if;
  end if;

  if new.morning_time_out is not null and new.afternoon_time_in is not null then
    if new.afternoon_time_in < new.morning_time_out then
      raise exception 'Afternoon time in overlaps the morning session';
    end if;
  end if;

  if new.afternoon_time_in is not null and new.afternoon_time_out is not null then
    if new.afternoon_time_out <= new.afternoon_time_in then
      raise exception 'Afternoon time out must be after afternoon time in';
    end if;
  end if;

  -- ---------------------------------------------------------------------
  -- Always recompute hours and status on the server (never trust client)
  -- ---------------------------------------------------------------------
  if new.morning_time_in is not null and new.morning_time_out is not null then
    v_morning := extract(epoch from (new.morning_time_out - new.morning_time_in)) / 3600;
  end if;
  if new.afternoon_time_in is not null and new.afternoon_time_out is not null then
    v_afternoon := extract(epoch from (new.afternoon_time_out - new.afternoon_time_in)) / 3600;
  end if;

  v_total := round(coalesce(v_morning, 0) + coalesce(v_afternoon, 0), 2);

  if v_total < 0 or v_total > 16 then
    raise exception 'Total rendered hours must be between 0 and 16 hours per day';
  end if;

  -- No future punches on today's record.
  if new.attendance_date = v_now::date then
    if (new.morning_time_in    is not null and new.morning_time_in    > (v_now + interval '2 minutes')::time)
    or (new.morning_time_out   is not null and new.morning_time_out   > (v_now + interval '2 minutes')::time)
    or (new.afternoon_time_in  is not null and new.afternoon_time_in  > (v_now + interval '2 minutes')::time)
    or (new.afternoon_time_out is not null and new.afternoon_time_out > (v_now + interval '2 minutes')::time) then
      raise exception 'Attendance times cannot be in the future';
    end if;
  end if;

  new.total_hours := v_total;
  new.status := case
    when new.morning_time_in is not null
     and new.morning_time_out is not null
     and new.afternoon_time_in is not null
     and new.afternoon_time_out is not null
      then 'complete'
    else 'partial'
  end;
  new.updated_at := now();

  return new;
end;
$$;

drop trigger if exists attendance_guard on public.attendance_records;
create trigger attendance_guard
  before insert or update on public.attendance_records
  for each row
  execute function public.tg_attendance_guard();

-- ----------------------------------------------------------------------------
-- 4. ADMIN ADJUSTMENT RPC (called by the adjust-attendance Edge Function)
--    SECURITY INVOKER: the role check below runs as the calling DB role, so
--    students (authenticated) are rejected while service_role is allowed.
--    The audit row and the record update happen in one atomic transaction.
-- ----------------------------------------------------------------------------

create or replace function public.admin_adjust_attendance(
  p_attendance_id  uuid,
  p_morning_time_in    time,
  p_morning_time_out   time,
  p_afternoon_time_in  time,
  p_afternoon_time_out time,
  p_reason             text
)
returns public.attendance_records
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_old      public.attendance_records%rowtype;
  v_new      public.attendance_records%rowtype;
begin
  if current_user in ('anon', 'authenticated') then
    raise exception 'Only administrators may adjust attendance records';
  end if;

  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'A valid adjustment reason is required';
  end if;

  select * into v_old
  from public.attendance_records
  where id = p_attendance_id
  for update;

  if not found then
    raise exception 'Attendance record not found';
  end if;

  update public.attendance_records
  set morning_time_in    = p_morning_time_in,
      morning_time_out   = p_morning_time_out,
      afternoon_time_in  = p_afternoon_time_in,
      afternoon_time_out = p_afternoon_time_out,
      updated_at         = now()
  where id = p_attendance_id
  returning * into v_new;

  insert into public.attendance_adjustments (
    attendance_id, previous_values, new_values, reason, adjusted_by
  ) values (
    p_attendance_id,
    jsonb_build_object(
      'morning_time_in',    v_old.morning_time_in,
      'morning_time_out',   v_old.morning_time_out,
      'afternoon_time_in',  v_old.afternoon_time_in,
      'afternoon_time_out', v_old.afternoon_time_out,
      'total_hours',        v_old.total_hours,
      'status',             v_old.status
    ),
    jsonb_build_object(
      'morning_time_in',    v_new.morning_time_in,
      'morning_time_out',   v_new.morning_time_out,
      'afternoon_time_in',  v_new.afternoon_time_in,
      'afternoon_time_out', v_new.afternoon_time_out,
      'total_hours',        v_new.total_hours,
      'status',             v_new.status
    ),
    trim(p_reason),
    current_user
  );

  return v_new;
end;
$$;

revoke execute on function public.admin_adjust_attendance(uuid, time, time, time, time, text) from public;
grant execute on function public.admin_adjust_attendance(uuid, time, time, time, time, text)
  to postgres, service_role;

-- ----------------------------------------------------------------------------
-- 5. ATTENDANCE HISTORY RPC (running accumulated hours across full history)
-- ----------------------------------------------------------------------------

create or replace function public.attendance_history(
  p_from date,
  p_to   date
)
returns table (
  id                 uuid,
  attendance_date    date,
  morning_time_in    time,
  morning_time_out   time,
  afternoon_time_in  time,
  afternoon_time_out time,
  total_hours        numeric,
  status             text,
  accumulated_hours  numeric
)
language plpgsql
stable
set search_path = public, pg_temp
as $$
begin
  if p_from is null or p_to is null or p_from > p_to then
    raise exception 'Invalid date range';
  end if;

  return query
  with running as (
    select
      a.id,
      a.attendance_date,
      a.morning_time_in,
      a.morning_time_out,
      a.afternoon_time_in,
      a.afternoon_time_out,
      a.total_hours,
      a.status,
      sum(a.total_hours) over (
        order by a.attendance_date, a.created_at
        rows unbounded preceding
      ) as accumulated_hours
    from public.attendance_records a
    where a.user_id = auth.uid()
  )
  select
    r.id,
    r.attendance_date,
    r.morning_time_in,
    r.morning_time_out,
    r.afternoon_time_in,
    r.afternoon_time_out,
    r.total_hours,
    r.status,
    r.accumulated_hours
  from running r
  where r.attendance_date between p_from and p_to
  order by r.attendance_date asc;
end;
$$;

revoke execute on function public.attendance_history(date, date) from public;
grant execute on function public.attendance_history(date, date) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. EXPLICIT GRANTS (defense in depth alongside default privileges)
-- ----------------------------------------------------------------------------

grant select on public.profiles to authenticated;
grant select, insert, update on public.attendance_records to authenticated;
grant select on public.attendance_adjustments to authenticated;
-- NOTE: attendance_adjustments has RLS enabled with NO policies, so the
-- SELECT grant above still returns zero rows for students.

-- ----------------------------------------------------------------------------
-- 7. SUMMARY VIEW (convenience for dashboards / reporting)
-- ----------------------------------------------------------------------------

create or replace view public.my_attendance_summary
with (security_invoker = true) as
select
  a.user_id,
  count(*)                                   as attendance_days,
  coalesce(sum(a.total_hours), 0)            as accumulated_hours,
  coalesce(max(a.attendance_date), null)     as last_attendance_date
from public.attendance_records a
where a.user_id = auth.uid()
group by a.user_id;

grant select on public.my_attendance_summary to authenticated;

-- ----------------------------------------------------------------------------
-- 8. Reload the PostgREST schema cache so RPCs are available immediately
-- ----------------------------------------------------------------------------

notify pgrst, 'reload schema';
