-- Payout runs: 13th month, SIL cash conversion and bonuses, outside the weekly payroll
-- (same idea as GP-HRIS's 13th month / SIL runs). One active 13th month and SIL run per year;
-- bonus runs can be many per year, each with a name (e.g. "Christmas bonus 2026").
-- Lifecycle: draft (lines can be rebuilt) → posted (locked, BDO file) or draft → void.
-- Only people who can see salaries (admin, upper management, or profiles.can_access_salary)
-- can read or change them; this matches canAccessSalaryInfo in lib/hooks/useUserRole.ts.
--
-- Rollback:
--   drop function if exists public.save_payout_run_draft(text, int, text, jsonb, uuid, text);
--   drop table if exists public.payout_run_lines;
--   drop table if exists public.payout_runs;
--   drop function if exists public.payout_runs_guard();
--   drop function if exists public.payout_run_lines_guard();
--   drop function if exists public.can_access_salary();

create or replace function public.can_access_salary()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.is_active is true
        and (p.role in ('admin', 'upper_management') or coalesce(p.can_access_salary, false))
       from public.profiles p
      where p.id = auth.uid()),
    false
  )
$$;
revoke execute on function public.can_access_salary() from anon, public;
grant execute on function public.can_access_salary() to authenticated;

create table public.payout_runs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('thirteenth_month', 'sil_conversion', 'bonus')),
  year int not null check (year between 2020 and 2100),
  name text check (kind <> 'bonus' or nullif(trim(name), '') is not null),
  status text not null default 'draft' check (status in ('draft', 'posted', 'void')),
  source_file text,
  record_count int not null default 0,
  total_amount numeric(14, 2) not null default 0,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  posted_by uuid references public.profiles(id),
  posted_at timestamptz,
  voided_by uuid references public.profiles(id),
  voided_at timestamptz,
  void_reason text
);
create unique index payout_runs_one_active_per_year
  on public.payout_runs (kind, year) where status <> 'void' and kind <> 'bonus';

create table public.payout_run_lines (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.payout_runs(id) on delete cascade,
  employee_id uuid references public.employees(id),
  name text not null,
  code text,
  sheet text,
  -- 13th month: basic pay for the year; SIL conversion: unused SIL days; bonus: 0.
  basis numeric(14, 2) not null default 0,
  daily_rate numeric(12, 2),
  amount numeric(14, 2) not null check (amount >= 0),
  notes text[] not null default '{}'
);
create index payout_run_lines_run_id on public.payout_run_lines (run_id);

-- Posted and void runs are final; lines change only while the run is a draft.
create or replace function public.payout_runs_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status = 'posted' then
    raise exception 'This run is posted and can''t be changed';
  end if;
  if old.status = 'void' then
    raise exception 'This run is void and can''t be changed';
  end if;
  if new.kind <> old.kind or new.year <> old.year then
    raise exception 'A run''s kind and year can''t change';
  end if;
  new.updated_at := now();
  if new.status = 'posted' then
    if new.record_count = 0 then
      raise exception 'A run with no one to pay can''t be posted';
    end if;
    new.posted_at := now();
    new.posted_by := auth.uid();
  elsif new.status = 'void' then
    new.voided_at := now();
    new.voided_by := auth.uid();
  end if;
  return new;
end;
$$;
create trigger payout_runs_guard before update on public.payout_runs
  for each row execute function public.payout_runs_guard();

create or replace function public.payout_run_lines_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_status text;
begin
  select status into v_status from public.payout_runs
   where id = coalesce(new.run_id, old.run_id);
  if v_status is distinct from 'draft' then
    raise exception 'Lines can only change while the run is a draft';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger payout_run_lines_guard before insert or update or delete on public.payout_run_lines
  for each row execute function public.payout_run_lines_guard();
revoke execute on function public.payout_runs_guard() from anon, authenticated, public;
revoke execute on function public.payout_run_lines_guard() from anon, authenticated, public;

alter table public.payout_runs enable row level security;
alter table public.payout_run_lines enable row level security;
create policy payout_runs_salary on public.payout_runs
  for all to authenticated
  using (public.can_access_salary()) with check (public.can_access_salary());
create policy payout_run_lines_salary on public.payout_run_lines
  for all to authenticated
  using (public.can_access_salary()) with check (public.can_access_salary());

-- Create or rebuild a draft with its lines in one transaction. p_run_id picks the draft to
-- rebuild (needed for bonus runs, which can be many per year); without it 13th month and SIL
-- reuse their year's draft and a bonus run is created.
-- Runs as the caller, so RLS and the guards above still apply.
create or replace function public.save_payout_run_draft(
  p_kind text, p_year int, p_source_file text, p_lines jsonb,
  p_run_id uuid default null, p_name text default null
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_run public.payout_runs;
  v_id uuid;
begin
  if p_run_id is not null then
    select * into v_run from public.payout_runs where id = p_run_id for update;
    if not found then
      raise exception 'Run not found';
    end if;
    if v_run.kind <> p_kind or v_run.year <> p_year then
      raise exception 'Run kind or year doesn''t match';
    end if;
  elsif p_kind <> 'bonus' then
    select * into v_run from public.payout_runs
     where kind = p_kind and year = p_year and status <> 'void'
     for update;
  end if;
  if found and v_run.status <> 'draft' then
    raise exception 'This run is % and can''t be rebuilt', v_run.status;
  end if;
  if found then
    v_id := v_run.id;
    delete from public.payout_run_lines where run_id = v_id;
  else
    insert into public.payout_runs (kind, year, name, created_by)
    values (p_kind, p_year, nullif(trim(p_name), ''), auth.uid()) returning id into v_id;
  end if;

  insert into public.payout_run_lines (run_id, employee_id, name, code, sheet, basis, daily_rate, amount, notes)
  select v_id,
         nullif(l->>'employee_id', '')::uuid,
         l->>'name',
         nullif(l->>'code', ''),
         nullif(l->>'sheet', ''),
         coalesce((l->>'basis')::numeric, 0),
         nullif(l->>'daily_rate', '')::numeric,
         (l->>'amount')::numeric,
         coalesce(array(select jsonb_array_elements_text(l->'notes')), '{}')
    from jsonb_array_elements(p_lines) l;

  update public.payout_runs r
     set source_file = p_source_file,
         name = coalesce(nullif(trim(p_name), ''), r.name),
         record_count = (select count(*) from public.payout_run_lines where run_id = v_id and amount > 0),
         total_amount = coalesce((select sum(amount) from public.payout_run_lines where run_id = v_id), 0)
   where r.id = v_id;
  return v_id;
end;
$$;
revoke execute on function public.save_payout_run_draft(text, int, text, jsonb, uuid, text) from anon, public;
grant execute on function public.save_payout_run_draft(text, int, text, jsonb, uuid, text) to authenticated;
