-- Bonus payout runs and their debit memos: admin and upper management only.
-- HR and operations managers keep salary access to payroll, 13th month and SIL conversion runs,
-- but bonus amounts (their own included) are hidden from them, in the runs, lines and memos.
-- Rollback: put back can_access_salary() as the using / with check of the four policies below.

create or replace function public.can_see_payout_kind(p_kind text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_access_salary()
     and (
       p_kind is distinct from 'bonus'
       or exists (
         select 1 from public.profiles p
          where p.id = auth.uid() and p.is_active is true
            and p.role in ('admin', 'upper_management')
       )
     )
$$;
revoke execute on function public.can_see_payout_kind(text) from anon, public;
grant execute on function public.can_see_payout_kind(text) to authenticated;

drop policy if exists payout_runs_salary on public.payout_runs;
create policy payout_runs_salary on public.payout_runs
  for all to authenticated
  using (public.can_see_payout_kind(kind))
  with check (public.can_see_payout_kind(kind));

drop policy if exists payout_run_lines_salary on public.payout_run_lines;
create policy payout_run_lines_salary on public.payout_run_lines
  for all to authenticated
  using (exists (select 1 from public.payout_runs r where r.id = run_id and public.can_see_payout_kind(r.kind)))
  with check (exists (select 1 from public.payout_runs r where r.id = run_id and public.can_see_payout_kind(r.kind)));

drop policy if exists debit_memos_select on public.debit_memos;
create policy debit_memos_select on public.debit_memos
  for select to authenticated
  using (
    public.can_access_salary()
    and (payout_run_id is null
         or exists (select 1 from public.payout_runs r where r.id = payout_run_id and public.can_see_payout_kind(r.kind)))
  );

drop policy if exists debit_memos_update on public.debit_memos;
create policy debit_memos_update on public.debit_memos
  for update to authenticated
  using (
    public.can_access_salary()
    and (payout_run_id is null
         or exists (select 1 from public.payout_runs r where r.id = payout_run_id and public.can_see_payout_kind(r.kind)))
  )
  with check (
    public.can_access_salary()
    and (payout_run_id is null
         or exists (select 1 from public.payout_runs r where r.id = payout_run_id and public.can_see_payout_kind(r.kind)))
  );
