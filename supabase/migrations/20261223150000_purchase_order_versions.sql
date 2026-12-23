-- Purchase orders (decided 2026-12-23): purchasing, admin and two named people create and manage; other staff view.
-- Every save keeps a version; only the newest one is printed. purchase_orders was empty when this was written.
-- Run right before deploying the matching app version: the old page inserts directly, which this closes.

-- 1. Permission defaults: must equal DEFAULT_PERMISSIONS (lib/__tests__/rls-module-permission-defaults.test.ts).
create or replace function public.has_module_permission(p_module text, p_action text)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select coalesce(
    (select case
       when p.role = 'admin' and p_module in ('clients', 'projects', 'vendors') then true
       else coalesce(
         (p.permissions -> p_module ->> p_action)::boolean,
         (d.defaults -> p.role -> p_module ->> p_action)::boolean,
         false
       )
     end
     from public.profiles p
     cross join (select
-- DEFAULTS:BEGIN
$defaults${"admin":{"dashboard":{"create":true,"read":true,"update":true,"delete":true},"employees":{"create":true,"read":true,"update":true,"delete":true},"loans":{"create":true,"read":true,"update":true,"delete":true},"payslips":{"create":true,"read":true,"update":true,"delete":true},"fund_requests":{"create":true,"read":true,"update":true,"delete":true},"purchase_orders":{"create":true,"read":true,"update":true,"delete":true},"timesheet":{"create":true,"read":true,"update":true,"delete":true},"time_entries":{"create":true,"read":true,"update":true,"delete":true},"leave_approval":{"create":true,"read":true,"update":true,"delete":true},"overtime_approval":{"create":true,"read":true,"update":true,"delete":true},"failure_to_log":{"create":true,"read":true,"update":true,"delete":true},"audit":{"create":true,"read":true,"update":true,"delete":true},"bir_reports":{"create":true,"read":true,"update":true,"delete":true},"reports":{"create":true,"read":true,"update":true,"delete":true},"settings":{"create":true,"read":true,"update":true,"delete":true},"user_management":{"create":true,"read":true,"update":true,"delete":true},"clients":{"create":true,"read":true,"update":true,"delete":true},"projects":{"create":true,"read":true,"update":true,"delete":true},"vendors":{"create":true,"read":true,"update":true,"delete":true}},"upper_management":{"dashboard":{"create":true,"read":true,"update":true,"delete":true},"employees":{"create":true,"read":true,"update":true,"delete":true},"loans":{"create":true,"read":true,"update":true,"delete":true},"payslips":{"create":true,"read":true,"update":true,"delete":true},"fund_requests":{"create":true,"read":true,"update":true,"delete":true},"purchase_orders":{"create":false,"read":true,"update":false,"delete":false},"timesheet":{"create":true,"read":true,"update":true,"delete":true},"time_entries":{"create":true,"read":true,"update":true,"delete":true},"leave_approval":{"create":true,"read":true,"update":true,"delete":true},"overtime_approval":{"create":true,"read":true,"update":true,"delete":true},"failure_to_log":{"create":true,"read":true,"update":true,"delete":true},"audit":{"create":true,"read":true,"update":true,"delete":true},"bir_reports":{"create":true,"read":true,"update":true,"delete":true},"reports":{"create":true,"read":true,"update":true,"delete":true},"settings":{"create":true,"read":true,"update":true,"delete":true},"user_management":{"create":false,"read":false,"update":false,"delete":false},"clients":{"create":false,"read":true,"update":false,"delete":false},"projects":{"create":false,"read":true,"update":false,"delete":false},"vendors":{"create":false,"read":true,"update":false,"delete":false}},"admin_assistant":{"dashboard":{"create":false,"read":false,"update":false,"delete":false},"employees":{"create":false,"read":false,"update":false,"delete":false},"loans":{"create":false,"read":false,"update":false,"delete":false},"payslips":{"create":false,"read":false,"update":false,"delete":false},"fund_requests":{"create":false,"read":true,"update":false,"delete":false},"purchase_orders":{"create":false,"read":true,"update":false,"delete":false},"timesheet":{"create":false,"read":false,"update":false,"delete":false},"time_entries":{"create":false,"read":false,"update":false,"delete":false},"leave_approval":{"create":false,"read":false,"update":false,"delete":false},"overtime_approval":{"create":false,"read":false,"update":false,"delete":false},"failure_to_log":{"create":false,"read":false,"update":false,"delete":false},"audit":{"create":false,"read":false,"update":false,"delete":false},"bir_reports":{"create":false,"read":false,"update":false,"delete":false},"reports":{"create":false,"read":false,"update":false,"delete":false},"settings":{"create":false,"read":false,"update":false,"delete":false},"user_management":{"create":false,"read":false,"update":false,"delete":false},"clients":{"create":false,"read":false,"update":false,"delete":false},"projects":{"create":false,"read":false,"update":false,"delete":false},"vendors":{"create":false,"read":false,"update":false,"delete":false}},"hr":{"dashboard":{"create":false,"read":true,"update":false,"delete":false},"employees":{"create":true,"read":true,"update":true,"delete":false},"loans":{"create":true,"read":true,"update":true,"delete":false},"payslips":{"create":true,"read":true,"update":true,"delete":false},"fund_requests":{"create":true,"read":true,"update":true,"delete":false},"purchase_orders":{"create":false,"read":true,"update":false,"delete":false},"timesheet":{"create":false,"read":true,"update":true,"delete":false},"time_entries":{"create":true,"read":true,"update":false,"delete":true},"leave_approval":{"create":false,"read":true,"update":true,"delete":false},"overtime_approval":{"create":false,"read":true,"update":true,"delete":false},"failure_to_log":{"create":false,"read":true,"update":true,"delete":false},"audit":{"create":false,"read":true,"update":false,"delete":false},"bir_reports":{"create":false,"read":true,"update":false,"delete":false},"reports":{"create":false,"read":true,"update":false,"delete":false},"settings":{"create":false,"read":true,"update":false,"delete":false},"user_management":{"create":false,"read":false,"update":false,"delete":false},"clients":{"create":false,"read":true,"update":false,"delete":false},"projects":{"create":false,"read":true,"update":false,"delete":false},"vendors":{"create":false,"read":true,"update":false,"delete":false}},"operations_manager":{"dashboard":{"create":false,"read":true,"update":false,"delete":false},"employees":{"create":false,"read":false,"update":false,"delete":false},"loans":{"create":false,"read":false,"update":false,"delete":false},"payslips":{"create":false,"read":false,"update":false,"delete":false},"fund_requests":{"create":true,"read":true,"update":false,"delete":false},"purchase_orders":{"create":false,"read":true,"update":false,"delete":false},"timesheet":{"create":false,"read":false,"update":false,"delete":false},"time_entries":{"create":false,"read":false,"update":false,"delete":false},"leave_approval":{"create":false,"read":true,"update":true,"delete":false},"overtime_approval":{"create":false,"read":true,"update":true,"delete":false},"failure_to_log":{"create":false,"read":true,"update":true,"delete":false},"audit":{"create":false,"read":false,"update":false,"delete":false},"bir_reports":{"create":false,"read":false,"update":false,"delete":false},"reports":{"create":false,"read":false,"update":false,"delete":false},"settings":{"create":false,"read":false,"update":false,"delete":false},"user_management":{"create":false,"read":false,"update":false,"delete":false},"clients":{"create":false,"read":true,"update":false,"delete":false},"projects":{"create":true,"read":true,"update":true,"delete":true},"vendors":{"create":false,"read":true,"update":false,"delete":false}},"purchasing_officer":{"dashboard":{"create":false,"read":true,"update":false,"delete":false},"employees":{"create":false,"read":false,"update":false,"delete":false},"loans":{"create":false,"read":false,"update":false,"delete":false},"payslips":{"create":false,"read":false,"update":false,"delete":false},"fund_requests":{"create":true,"read":true,"update":true,"delete":false},"purchase_orders":{"create":true,"read":true,"update":true,"delete":false},"timesheet":{"create":false,"read":false,"update":false,"delete":false},"time_entries":{"create":false,"read":false,"update":false,"delete":false},"leave_approval":{"create":false,"read":true,"update":true,"delete":false},"overtime_approval":{"create":false,"read":true,"update":true,"delete":false},"failure_to_log":{"create":false,"read":true,"update":true,"delete":false},"audit":{"create":false,"read":false,"update":false,"delete":false},"bir_reports":{"create":false,"read":false,"update":false,"delete":false},"reports":{"create":false,"read":false,"update":false,"delete":false},"settings":{"create":false,"read":false,"update":false,"delete":false},"user_management":{"create":false,"read":false,"update":false,"delete":false},"clients":{"create":false,"read":true,"update":false,"delete":false},"projects":{"create":false,"read":true,"update":false,"delete":false},"vendors":{"create":true,"read":true,"update":true,"delete":true}},"approver":{"dashboard":{"create":false,"read":false,"update":false,"delete":false},"employees":{"create":false,"read":false,"update":false,"delete":false},"loans":{"create":false,"read":false,"update":false,"delete":false},"payslips":{"create":false,"read":false,"update":false,"delete":false},"fund_requests":{"create":false,"read":false,"update":false,"delete":false},"purchase_orders":{"create":false,"read":true,"update":false,"delete":false},"timesheet":{"create":false,"read":true,"update":false,"delete":false},"time_entries":{"create":false,"read":true,"update":false,"delete":false},"leave_approval":{"create":false,"read":true,"update":true,"delete":false},"overtime_approval":{"create":false,"read":true,"update":true,"delete":false},"failure_to_log":{"create":false,"read":true,"update":true,"delete":false},"audit":{"create":false,"read":false,"update":false,"delete":false},"bir_reports":{"create":false,"read":false,"update":false,"delete":false},"reports":{"create":false,"read":false,"update":false,"delete":false},"settings":{"create":false,"read":false,"update":false,"delete":false},"user_management":{"create":false,"read":false,"update":false,"delete":false},"clients":{"create":false,"read":true,"update":false,"delete":false},"projects":{"create":false,"read":true,"update":false,"delete":false},"vendors":{"create":false,"read":true,"update":false,"delete":false}},"viewer":{"dashboard":{"create":false,"read":false,"update":false,"delete":false},"employees":{"create":false,"read":false,"update":false,"delete":false},"loans":{"create":false,"read":false,"update":false,"delete":false},"payslips":{"create":false,"read":false,"update":false,"delete":false},"fund_requests":{"create":false,"read":false,"update":false,"delete":false},"purchase_orders":{"create":false,"read":true,"update":false,"delete":false},"timesheet":{"create":false,"read":true,"update":false,"delete":false},"time_entries":{"create":false,"read":true,"update":false,"delete":false},"leave_approval":{"create":false,"read":true,"update":false,"delete":false},"overtime_approval":{"create":false,"read":true,"update":false,"delete":false},"failure_to_log":{"create":false,"read":true,"update":false,"delete":false},"audit":{"create":false,"read":false,"update":false,"delete":false},"bir_reports":{"create":false,"read":false,"update":false,"delete":false},"reports":{"create":false,"read":false,"update":false,"delete":false},"settings":{"create":false,"read":false,"update":false,"delete":false},"user_management":{"create":false,"read":false,"update":false,"delete":false},"clients":{"create":false,"read":true,"update":false,"delete":false},"projects":{"create":false,"read":true,"update":false,"delete":false},"vendors":{"create":false,"read":true,"update":false,"delete":false}},"project_manager":{"dashboard":{"create":false,"read":true,"update":false,"delete":false},"employees":{"create":false,"read":true,"update":true,"delete":false},"loans":{"create":false,"read":false,"update":false,"delete":false},"payslips":{"create":false,"read":true,"update":false,"delete":false},"fund_requests":{"create":true,"read":true,"update":true,"delete":false},"purchase_orders":{"create":false,"read":true,"update":false,"delete":false},"timesheet":{"create":false,"read":true,"update":true,"delete":false},"time_entries":{"create":true,"read":true,"update":true,"delete":true},"leave_approval":{"create":false,"read":true,"update":true,"delete":false},"overtime_approval":{"create":false,"read":true,"update":true,"delete":false},"failure_to_log":{"create":false,"read":true,"update":true,"delete":false},"audit":{"create":false,"read":true,"update":false,"delete":false},"bir_reports":{"create":false,"read":false,"update":false,"delete":false},"reports":{"create":false,"read":true,"update":false,"delete":false},"settings":{"create":false,"read":false,"update":false,"delete":false},"user_management":{"create":false,"read":false,"update":false,"delete":false},"clients":{"create":false,"read":true,"update":false,"delete":false},"projects":{"create":false,"read":true,"update":false,"delete":false},"vendors":{"create":false,"read":true,"update":false,"delete":false}}}$defaults$
-- DEFAULTS:END
       ::jsonb as defaults) d
     where p.id = auth.uid() and p.is_active is true),
    false
  )
$fn$;

create or replace function public.staff_can(p_module text, p_action text)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select public.has_module_permission(p_module, p_action)
$fn$;

revoke execute on function public.has_module_permission(text, text) from public, anon;
revoke execute on function public.staff_can(text, text) from public, anon;
grant execute on function public.has_module_permission(text, text) to authenticated, service_role;
grant execute on function public.staff_can(text, text) to authenticated, service_role;

-- One HR login had purchase orders switched off by hand; it now follows the view-only default.
update public.profiles
   set permissions = permissions - 'purchase_orders', updated_at = now()
 where role = 'hr' and permissions -> 'purchase_orders' ->> 'read' = 'false';

-- 2. Versions: the full printed content of each save.
alter table public.purchase_orders add column if not exists current_version integer not null default 1;

create table if not exists public.purchase_order_versions (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  version_no integer not null check (version_no > 0),
  document jsonb not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  unique (purchase_order_id, version_no)
);
alter table public.purchase_order_versions enable row level security;
drop policy if exists purchase_order_versions_read on public.purchase_order_versions;
create policy purchase_order_versions_read on public.purchase_order_versions
  for select to authenticated using (public.staff_can('purchase_orders', 'read'));
revoke all on public.purchase_order_versions from anon, authenticated;
grant select on public.purchase_order_versions to authenticated;

-- 3. Content is written only by save_purchase_order, so no change can skip the history. Status stays a plain update.
drop policy if exists purchase_orders_create on public.purchase_orders;
drop policy if exists purchase_order_items_create on public.purchase_order_items;
revoke insert, update, delete, truncate on public.purchase_orders, public.purchase_order_items from anon, authenticated;
grant update (status, updated_at) on public.purchase_orders to authenticated;
-- Unused by the app, and it let HR and upper management create POs.
revoke execute on function public.create_purchase_order_with_items from authenticated;

create or replace function public.save_purchase_order(
  p_id uuid,                -- null creates
  p_expected_version integer, -- version the editor opened; ignored on create
  p_header jsonb,           -- vendor_id, project_id, masterlist link, totals
  p_document jsonb          -- PurchaseOrder (types/purchase-order.ts)
) returns uuid
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_po public.purchase_orders%rowtype;
  v_version integer := 1;
begin
  if not public.staff_can('purchase_orders', case when p_id is null then 'create' else 'update' end) then
    raise exception 'You only have view access to purchase orders.';
  end if;
  if coalesce(btrim(p_document ->> 'poNumber'), '') = '' then
    raise exception 'PO number is required.';
  end if;
  if coalesce(jsonb_array_length(p_document -> 'items'), 0) = 0 then
    raise exception 'Add at least one item.';
  end if;

  if p_id is null then
    insert into public.purchase_orders (company_id, vendor_id, po_number, po_date, status, created_by)
    values (
      (select id from public.companies order by created_at limit 1),
      (p_header ->> 'vendor_id')::uuid,
      p_document ->> 'poNumber',
      (now() at time zone 'Asia/Manila')::date,
      'draft',
      auth.uid()
    )
    returning * into v_po;
  else
    select * into v_po from public.purchase_orders where id = p_id for update;
    if not found then
      raise exception 'Purchase order not found.';
    end if;
    if v_po.status = 'cancelled' then
      raise exception 'This purchase order is cancelled and can''t be changed.';
    end if;
    if v_po.current_version is distinct from p_expected_version then
      raise exception 'Someone else saved version % while you were editing. Open it again and redo your changes.', v_po.current_version;
    end if;
    if v_po.po_number is distinct from p_document ->> 'poNumber' then
      raise exception 'The PO number can''t change after the first save.';
    end if;
    v_version := v_po.current_version + 1;
    delete from public.purchase_order_items where purchase_order_id = p_id;
  end if;

  -- A changed PO goes back to draft: the approval was for the version it replaces.
  update public.purchase_orders set
    current_version = v_version,
    status = 'draft',
    vendor_id = (p_header ->> 'vendor_id')::uuid,
    project_id = (p_header ->> 'project_id')::uuid,
    po_masterlist_job_id = (p_header ->> 'po_masterlist_job_id')::uuid,
    masterlist_link_status = p_header ->> 'masterlist_link_status',
    masterlist_link_note = p_header ->> 'masterlist_link_note',
    subtotal = (p_header ->> 'subtotal')::numeric,
    vat_amount = (p_header ->> 'vat_amount')::numeric,
    total_amount = (p_header ->> 'total_amount')::numeric,
    po_date_text = p_document ->> 'date',
    requisitioner = p_document ->> 'requisitioner',
    prepared_by = p_document ->> 'preparedBy',
    approved_by = p_document ->> 'approvedBy',
    approved_by_title = p_document ->> 'approvedByTitle',
    project_title = p_document ->> 'projectTitle',
    deliver_to = p_document ->> 'deliverTo',
    payment_terms = array(select jsonb_array_elements_text(p_document -> 'paymentTerms')),
    vendor_snapshot = p_document -> 'vendor',
    company_snapshot = p_document -> 'company',
    print_timestamp = now(),
    updated_at = now()
  where id = v_po.id;

  insert into public.purchase_order_items
    (purchase_order_id, line_no, description, qty_text, quantity, unit_price, line_total)
  select v_po.id, t.n, coalesce(t.i ->> 'description', ''), coalesce(t.i ->> 'qty', ''),
         coalesce(substring(t.i ->> 'qty' from '^\s*(\d*\.?\d+)')::numeric, 0),
         coalesce((t.i ->> 'unitPrice')::numeric, 0), coalesce((t.i ->> 'totalAmount')::numeric, 0)
  from jsonb_array_elements(p_document -> 'items') with ordinality as t(i, n);

  insert into public.purchase_order_versions (purchase_order_id, version_no, document, created_by, created_by_name)
  values (v_po.id, v_version, p_document, auth.uid(),
          coalesce((select full_name from public.profiles where id = auth.uid()), ''));

  return v_po.id;
end;
$fn$;
revoke execute on function public.save_purchase_order(uuid, integer, jsonb, jsonb) from public, anon;
grant execute on function public.save_purchase_order(uuid, integer, jsonb, jsonb) to authenticated;

-- 4. Names for the Requisitioner list, as "Carizza C. Leonardo": active employees with a department. Names only,
--    and only for people who write purchase orders, because one of them can't read other employee records.
create or replace function public.purchase_order_requisitioners()
returns text[]
language sql
stable
security definer
set search_path = public
as $fn$
  select coalesce(array_agg(n.short order by n.short), '{}')
  from (
    select concat_ws(' ', nullif(trim(e.first_name), ''),
      -- A middle name that already ends in an initial ("JACOB A.") holds a second first name, so keep it.
      case when trim(e.middle_name) ~ '(^|\s)[[:alpha:]]\.?$' then rtrim(trim(e.middle_name), '.') || '.'
           else left(nullif(trim(e.middle_name), ''), 1) || '.' end,
      nullif(trim(e.last_name), ''), nullif(trim(e.suffix), '')) as short
    from public.employees e
    where e.is_active and e.department_id is not null
      and (public.staff_can('purchase_orders', 'create') or public.staff_can('purchase_orders', 'update'))
  ) n;
$fn$;
revoke execute on function public.purchase_order_requisitioners() from public, anon;
grant execute on function public.purchase_order_requisitioners() to authenticated;
