-- One person handles the debit memo queue, so the prepare step is gone: the approver approves a
-- queued memo directly. Memos already marked prepared can be approved by the approver, including
-- the one who prepared them. Still only can_approve_payroll() may approve, and payroll itself still
-- needs a different person to submit and to approve (approve_payroll_run).
-- Same function as 20261211170000 except the "approved" branch. queued → prepared and the return
-- stay allowed so the previously deployed page keeps working until the new one is live.
-- Rollback: re-run the function in 20261211170000_debit_memo_admin_um_self_approve.sql.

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
  new.prepared_by := old.prepared_by;  new.prepared_at := old.prepared_at;
  new.returned_by := old.returned_by;  new.returned_at := old.returned_at;
  new.approved_by := old.approved_by;  new.approved_at := old.approved_at;
  new.file_by := old.file_by;          new.file_at := old.file_at;
  new.confirmed_by := old.confirmed_by; new.confirmed_at := old.confirmed_at;
  new.voided_by := old.voided_by;      new.voided_at := old.voided_at;

  if new.status = old.status then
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
  elsif old.status in ('queued', 'prepared') and new.status = 'approved' then
    if not public.can_approve_payroll() then
      raise exception 'Only the approver can approve a debit memo';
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
