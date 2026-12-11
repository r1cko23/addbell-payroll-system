-- Debit memo lines (and the BDO file made from them) use the employee's bank account name
-- when one is set, so the name matches what BDO has on the account; otherwise the legal name.
-- Same functions as 20261210150000 except the line name.
-- Rollback: use e.full_name (payroll) and l.name (payout) for the line name again.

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
    select ps.employee_id,
           coalesce(nullif(trim(e.bank_account_name), ''), e.full_name) as full_name,
           e.employee_id as code,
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

create or replace function public.payout_run_debit_memo()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  with pay as (
    select l.employee_id,
           coalesce(nullif(trim(e.bank_account_name), ''), l.name) as name,
           l.code, e.bank_account_number as account,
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
