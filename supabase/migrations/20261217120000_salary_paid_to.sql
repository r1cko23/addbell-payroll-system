-- Some employees are paid through another employee's BDO account (HR, 2026-12-17: 2023-001 through 2025-004).
-- employees.salary_paid_to: on Submit for approval, this employee's net pay is added to the payee's payslip
-- as an adjustment line tagged paid_for (rebuilt on every submit, so it follows edits), and the debit memo
-- leaves this employee out (the money is in the payee's line). If the payee has no payslip in the run,
-- nothing moves and the memo lists this employee under "pay another way" as before.
-- Rollback: restore submit_payroll_run / approve_payroll_run from 20261210150000 and 20261211190000, drop the column.

alter table public.employees
  add column if not exists salary_paid_to uuid references public.employees(id);

update public.employees
   set salary_paid_to = (select id from public.employees where employee_id = '2025-004')
 where employee_id = '2023-001';

create or replace function public.submit_payroll_run(p_run_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_run public.payroll_runs;
  r record;
  v_old numeric;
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

  -- Salary paid through another employee's account: (re)write the payee's tagged adjustment line.
  for r in
    select src.employee_id as src_emp, e.full_name, round(greatest(src.net_pay, 0), 2) as amount, pay.id as payee_slip
      from public.payslips src
      join public.employees e on e.id = src.employee_id
      join public.payslips pay on pay.payroll_run_id = src.payroll_run_id and pay.employee_id = e.salary_paid_to
     where src.payroll_run_id = p_run_id
  loop
    select coalesce(sum((l->>'amount')::numeric), 0) into v_old
      from public.payslips p, jsonb_array_elements(coalesce(p.deductions_breakdown->'adjustment_lines', '[]')) l
     where p.id = r.payee_slip and l->>'paid_for' = r.src_emp::text;

    update public.payslips p
       set deductions_breakdown = jsonb_set(
             coalesce(p.deductions_breakdown, '{}'),
             '{adjustment_lines}',
             coalesce((select jsonb_agg(l)
                         from jsonb_array_elements(coalesce(p.deductions_breakdown->'adjustment_lines', '[]')) l
                        where l->>'paid_for' is distinct from r.src_emp::text), '[]')
             || case when r.amount > 0
                     then jsonb_build_array(jsonb_build_object('amount', r.amount, 'description',
                            'Salary of ' || initcap(r.full_name), 'paid_for', r.src_emp))
                     else '[]'::jsonb end),
           adjustment_amount = coalesce(p.adjustment_amount, 0) - v_old + r.amount,
           net_pay = p.net_pay - v_old + r.amount
     where p.id = r.payee_slip;
  end loop;

  perform set_config('app.payroll_run_action', 'on', true);
  update public.payroll_runs
     set status = 'submitted', submitted_by = auth.uid(), submitted_at = now()
   where id = p_run_id;
  perform set_config('app.payroll_run_action', 'off', true);
end;
$$;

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
       -- Paid inside the payee's line (see submit_payroll_run).
       and not exists (select 1 from public.payslips pay
                        where pay.payroll_run_id = p_run_id and pay.employee_id = e.salary_paid_to)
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

-- Dec 9–15 run (still processing): HR typed this line by hand; tag it so submit replaces it instead of adding a second one.
update public.payslips p
   set deductions_breakdown = jsonb_set(p.deductions_breakdown, '{adjustment_lines}',
         (select jsonb_agg(case when l->>'description' ilike '%phen%'
                                then l || jsonb_build_object('paid_for', (select id from public.employees where employee_id = '2023-001'))
                                else l end)
            from jsonb_array_elements(p.deductions_breakdown->'adjustment_lines') l))
 where p.payroll_run_id = 'b6f36f9c-6523-45a9-9ee6-010bb295beaf'
   and p.employee_id = (select id from public.employees where employee_id = '2025-004')
   and (select status from public.payroll_runs where id = p.payroll_run_id) = 'processing';
