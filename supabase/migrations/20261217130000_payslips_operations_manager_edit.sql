-- Operations managers with salary access can edit payslips like HR (decided 2026-12-17).
-- Before this they could open the payslip editor and Build register, but Save changed 0 rows
-- ("Cannot coerce the result to a single JSON object"). Submit/approve still needs two people.
-- Rollback: drop policy payslips_write_operations_manager on public.payslips.

drop policy if exists payslips_write_operations_manager on public.payslips;
create policy payslips_write_operations_manager on public.payslips
  for all to authenticated
  using (exists (select 1 from public.profiles p
                  where p.id = auth.uid() and p.is_active is true
                    and p.role = 'operations_manager' and coalesce(p.can_access_salary, false)))
  with check (exists (select 1 from public.profiles p
                       where p.id = auth.uid() and p.is_active is true
                         and p.role = 'operations_manager' and coalesce(p.can_access_salary, false)));
