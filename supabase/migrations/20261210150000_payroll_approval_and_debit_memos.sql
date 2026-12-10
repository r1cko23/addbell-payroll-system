-- Weekly payroll: audit hours → build register and submit (HR) → approve and post (approver)
-- → debit memo queue. Same idea as GP-HRIS's organic cutoff + Debit Memo Queue, for one company.
--
-- payroll_runs.status: draft → processing (register built) → submitted → finalized (posted).
--   submitted → processing again when the approver returns it with a reason.
--   draft / processing → cancelled. finalized and cancelled are final.
-- A posted (finalized) run and its payslips can't change, even from SQL; fix later pay with a new run.
--
-- debit_memos: one per posted payroll run or posted payout run, with the BDO lines frozen at post.
--   queued → prepared (HR) → approved (approver) → awaiting_ref (BDO file made) → confirmed (BDO reference).
--   prepared → queued when the approver returns it; queued / prepared / approved → void.

-- Who may approve and post payroll: admin, upper management, or an operations manager with salary access.
create or replace function public.can_approve_payroll()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.is_active is true
        and (p.role in ('admin', 'upper_management')
             or (p.role = 'operations_manager' and coalesce(p.can_access_salary, false)))
       from public.profiles p
      where p.id = auth.uid()),
    false
  )
$$;
revoke execute on function public.can_approve_payroll() from anon, public;
grant execute on function public.can_approve_payroll() to authenticated;

alter table public.payroll_runs
  add column if not exists submitted_by uuid references public.profiles(id),
  add column if not exists submitted_at timestamptz,
  add column if not exists returned_by uuid references public.profiles(id),
  add column if not exists returned_at timestamptz,
  add column if not exists return_reason text,
  add column if not exists approved_by uuid references public.profiles(id),
  add column if not exists approved_at timestamptz;

alter table public.payroll_runs
  drop constraint if exists payroll_runs_status_check,
  add constraint payroll_runs_status_check
    check (status in ('draft', 'processing', 'submitted', 'finalized', 'cancelled'));

-- Approvers read the register they approve.
create policy payroll_runs_select_salary on public.payroll_runs
  for select to authenticated using (public.can_access_salary());
create policy payslips_select_salary on public.payslips
  for select to authenticated using (public.can_access_salary());

create or replace function public.payroll_runs_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.status not in ('draft', 'processing', 'cancelled') then
      raise exception 'A % payroll run can''t be deleted', old.status;
    end if;
    return old;
  end if;

  if old.status in ('finalized', 'cancelled') then
    raise exception 'This payroll run is % and can''t be changed', old.status;
  end if;
  if old.status = 'submitted' and current_setting('app.payroll_run_action', true) is distinct from 'on' then
    raise exception 'This payroll run is waiting for approval. The approver can approve it or return it.';
  end if;
  if new.status = 'submitted' and old.status <> 'submitted'
     and current_setting('app.payroll_run_action', true) is distinct from 'on' then
    raise exception 'Submit the run with Submit for approval';
  end if;
  if new.status = 'finalized' and current_setting('app.payroll_run_action', true) is distinct from 'on' then
    raise exception 'Only the approver can post a payroll run';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists payroll_runs_guard on public.payroll_runs;
create trigger payroll_runs_guard before update or delete on public.payroll_runs
  for each row execute function public.payroll_runs_guard();

create or replace function public.payslips_run_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_status text;
begin
  select status into v_status from public.payroll_runs
   where id = coalesce(new.payroll_run_id, old.payroll_run_id);
  if v_status = 'submitted' and current_setting('app.payroll_run_action', true) = 'on' then
    return coalesce(new, old);
  end if;
  if v_status in ('submitted', 'finalized', 'cancelled') then
    raise exception 'Payslips of a % payroll run can''t be changed', v_status;
  end if;
  return coalesce(new, old);
end;
$$;
drop trigger if exists payslips_run_guard on public.payslips;
create trigger payslips_run_guard before insert or update or delete on public.payslips
  for each row execute function public.payslips_run_guard();

revoke execute on function public.payroll_runs_guard() from anon, authenticated, public;
revoke execute on function public.payslips_run_guard() from anon, authenticated, public;

-- ── Debit memo queue ──────────────────────────────────────────────────────────

create table public.debit_memos (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('payroll', 'payout')),
  payroll_run_id uuid unique references public.payroll_runs(id),
  payout_run_id uuid unique references public.payout_runs(id),
  title text not null,
  status text not null default 'queued'
    check (status in ('queued', 'prepared', 'approved', 'awaiting_ref', 'confirmed', 'void')),
  -- People paid by BDO ATM, frozen at post: [{employee_id, name, code, account, amount}]
  lines jsonb not null default '[]',
  record_count int not null,
  total_amount numeric(14, 2) not null,
  -- People with pay but no BDO account; paid another way, not in the BDO file.
  other_count int not null default 0,
  other_amount numeric(14, 2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  prepared_by uuid references public.profiles(id),
  prepared_at timestamptz,
  returned_by uuid references public.profiles(id),
  returned_at timestamptz,
  return_reason text,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  file_name text,
  upload_date date,
  batch_no int check (batch_no between 1 and 99),
  file_by uuid references public.profiles(id),
  file_at timestamptz,
  bdo_reference text,
  confirmed_by uuid references public.profiles(id),
  confirmed_at timestamptz,
  voided_by uuid references public.profiles(id),
  voided_at timestamptz,
  void_reason text,
  check ((source = 'payroll') = (payroll_run_id is not null)),
  check ((source = 'payout') = (payout_run_id is not null))
);
create index debit_memos_status on public.debit_memos (status, created_at desc);

alter table public.debit_memos enable row level security;
create policy debit_memos_select on public.debit_memos
  for select to authenticated using (public.can_access_salary());
create policy debit_memos_update on public.debit_memos
  for update to authenticated using (public.can_access_salary()) with check (public.can_access_salary());
-- No insert or delete policy: memos are created only when a run posts.

create or replace function public.debit_memos_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if new.lines is distinct from old.lines or new.record_count <> old.record_count
     or new.total_amount <> old.total_amount or new.other_count <> old.other_count
     or new.other_amount <> old.other_amount or new.source <> old.source
     or new.payroll_run_id is distinct from old.payroll_run_id
     or new.payout_run_id is distinct from old.payout_run_id then
    raise exception 'A debit memo''s people and amounts can''t change';
  end if;
  if old.status in ('confirmed', 'void') then
    raise exception 'This debit memo is % and can''t be changed', old.status;
  end if;
  new.updated_at := now();
  -- Who did each step is set here only; keep the old values whatever the update sent.
  new.prepared_by := old.prepared_by;  new.prepared_at := old.prepared_at;
  new.returned_by := old.returned_by;  new.returned_at := old.returned_at;
  new.approved_by := old.approved_by;  new.approved_at := old.approved_at;
  new.file_by := old.file_by;          new.file_at := old.file_at;
  new.confirmed_by := old.confirmed_by; new.confirmed_at := old.confirmed_at;
  new.voided_by := old.voided_by;      new.voided_at := old.voided_at;

  if new.status = old.status then
    -- Making the BDO file again (new upload date or batch) is allowed until it's confirmed.
    if old.status = 'awaiting_ref' then
      new.file_by := v_me;
      new.file_at := now();
      return new;
    end if;
    raise exception 'Nothing to change';
  end if;

  if old.status = 'queued' and new.status = 'prepared' then
    new.prepared_by := v_me;
    new.prepared_at := now();
  elsif old.status = 'prepared' and new.status = 'queued' then
    if not public.can_approve_payroll() then
      raise exception 'Only the approver can return a debit memo';
    end if;
    if nullif(trim(new.return_reason), '') is null then
      raise exception 'Give a reason for returning it';
    end if;
    new.returned_by := v_me;
    new.returned_at := now();
  elsif old.status = 'prepared' and new.status = 'approved' then
    if not public.can_approve_payroll() then
      raise exception 'Only the approver can approve a debit memo';
    end if;
    if v_me is not distinct from old.prepared_by then
      raise exception 'The person who prepared a debit memo can''t also approve it';
    end if;
    new.approved_by := v_me;
    new.approved_at := now();
  elsif old.status = 'approved' and new.status = 'awaiting_ref' then
    if new.file_name is null or new.upload_date is null or new.batch_no is null then
      raise exception 'The BDO file needs a file name, upload date and batch';
    end if;
    new.file_by := v_me;
    new.file_at := now();
  elsif old.status = 'awaiting_ref' and new.status = 'confirmed' then
    if nullif(trim(new.bdo_reference), '') is null then
      raise exception 'Paste BDO''s reference number to confirm';
    end if;
    new.confirmed_by := v_me;
    new.confirmed_at := now();
  elsif new.status = 'void' and old.status in ('queued', 'prepared', 'approved') then
    if not public.can_approve_payroll() then
      raise exception 'Only the approver can void a debit memo';
    end if;
    if nullif(trim(new.void_reason), '') is null then
      raise exception 'Give a reason for voiding it';
    end if;
    new.voided_by := v_me;
    new.voided_at := now();
  else
    raise exception 'A debit memo can''t go from % to %', old.status, new.status;
  end if;
  return new;
end;
$$;
create trigger debit_memos_guard before update on public.debit_memos
  for each row execute function public.debit_memos_guard();
revoke execute on function public.debit_memos_guard() from anon, authenticated, public;

-- ── Payroll run actions ───────────────────────────────────────────────────────

create or replace function public.submit_payroll_run(p_run_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_run public.payroll_runs;
begin
  if not public.can_access_salary() then
    raise exception 'You don''t have access to payroll';
  end if;
  select * into v_run from public.payroll_runs where id = p_run_id for update;
  if not found then raise exception 'Payroll run not found'; end if;
  if v_run.status <> 'processing' then
    raise exception 'Build the register before submitting (this run is %)', v_run.status;
  end if;
  if not exists (select 1 from public.payslips where payroll_run_id = p_run_id) then
    raise exception 'The register has no payslips yet';
  end if;
  perform set_config('app.payroll_run_action', 'on', true);
  update public.payroll_runs
     set status = 'submitted', submitted_by = auth.uid(), submitted_at = now()
   where id = p_run_id;
  perform set_config('app.payroll_run_action', 'off', true);
end;
$$;

create or replace function public.return_payroll_run(p_run_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_approve_payroll() then
    raise exception 'Only the approver can return a payroll run';
  end if;
  if nullif(trim(p_reason), '') is null then
    raise exception 'Give a reason for returning it';
  end if;
  perform 1 from public.payroll_runs where id = p_run_id and status = 'submitted' for update;
  if not found then raise exception 'This run isn''t waiting for approval'; end if;
  perform set_config('app.payroll_run_action', 'on', true);
  update public.payroll_runs
     set status = 'processing', returned_by = auth.uid(), returned_at = now(), return_reason = trim(p_reason)
   where id = p_run_id;
  perform set_config('app.payroll_run_action', 'off', true);
end;
$$;

-- Approve and post in one step: lock the run, mark payslips paid, queue the debit memo.
create or replace function public.approve_payroll_run(p_run_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_run public.payroll_runs;
  v_memo uuid;
begin
  if not public.can_approve_payroll() then
    raise exception 'Only the approver can approve payroll';
  end if;
  select * into v_run from public.payroll_runs where id = p_run_id for update;
  if not found then raise exception 'Payroll run not found'; end if;
  if v_run.status <> 'submitted' then
    raise exception 'This run isn''t waiting for approval (it is %)', v_run.status;
  end if;
  if auth.uid() is not distinct from v_run.submitted_by then
    raise exception 'The person who submitted a payroll run can''t also approve it';
  end if;

  perform set_config('app.payroll_run_action', 'on', true);
  update public.payslips set status = 'paid' where payroll_run_id = p_run_id;
  update public.payroll_runs
     set status = 'finalized', approved_by = auth.uid(), approved_at = now()
   where id = p_run_id;
  perform set_config('app.payroll_run_action', 'off', true);

  with pay as (
    select ps.employee_id, e.full_name, e.employee_id as code,
           nullif(regexp_replace(coalesce(e.bank_account_number, ''), '\D', '', 'g'), '') as digits,
           e.bank_account_number as account, round(ps.net_pay, 2) as amount
      from public.payslips ps
      join public.employees e on e.id = ps.employee_id
     where ps.payroll_run_id = p_run_id and ps.net_pay > 0
  )
  insert into public.debit_memos (source, payroll_run_id, title, lines, record_count, total_amount, other_count, other_amount)
  select 'payroll', p_run_id,
         'Payroll ' || to_char(v_run.cutoff_start, 'Mon FMDD') || ' – ' || to_char(v_run.cutoff_end, 'Mon FMDD, YYYY'),
         coalesce(jsonb_agg(jsonb_build_object('employee_id', employee_id, 'name', full_name, 'code', code,
                                               'account', account, 'amount', amount) order by full_name)
                    filter (where digits is not null), '[]'),
         count(*) filter (where digits is not null),
         coalesce(sum(amount) filter (where digits is not null), 0),
         count(*) filter (where digits is null),
         coalesce(sum(amount) filter (where digits is null), 0)
    from pay
  returning id into v_memo;
  return v_memo;
end;
$$;

revoke execute on function public.submit_payroll_run(uuid) from anon, public;
revoke execute on function public.return_payroll_run(uuid, text) from anon, public;
revoke execute on function public.approve_payroll_run(uuid) from anon, public;
grant execute on function public.submit_payroll_run(uuid) to authenticated;
grant execute on function public.return_payroll_run(uuid, text) to authenticated;
grant execute on function public.approve_payroll_run(uuid) to authenticated;

-- Posted 13th month / SIL / bonus runs join the same queue.
create or replace function public.payout_run_debit_memo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  with pay as (
    select l.employee_id, l.name, l.code, e.bank_account_number as account,
           nullif(regexp_replace(coalesce(e.bank_account_number, ''), '\D', '', 'g'), '') as digits,
           round(l.amount, 2) as amount
      from public.payout_run_lines l
      left join public.employees e on e.id = l.employee_id
     where l.run_id = new.id and l.amount > 0
  )
  insert into public.debit_memos (source, payout_run_id, title, lines, record_count, total_amount, other_count, other_amount)
  select 'payout', new.id,
         case when new.kind = 'bonus' then coalesce(nullif(trim(new.name), ''), new.year || ' bonus')
              when new.kind = 'thirteenth_month' then new.year || ' 13th month'
              else new.year || ' SIL conversion' end,
         coalesce(jsonb_agg(jsonb_build_object('employee_id', employee_id, 'name', name, 'code', code,
                                               'account', account, 'amount', amount) order by name)
                    filter (where digits is not null), '[]'),
         count(*) filter (where digits is not null),
         coalesce(sum(amount) filter (where digits is not null), 0),
         count(*) filter (where digits is null),
         coalesce(sum(amount) filter (where digits is null), 0)
    from pay;
  return new;
end;
$$;
create trigger payout_run_debit_memo after update of status on public.payout_runs
  for each row when (old.status = 'draft' and new.status = 'posted')
  execute function public.payout_run_debit_memo();
revoke execute on function public.payout_run_debit_memo() from anon, authenticated, public;
