/**
 * Debit memo queue (GP-HRIS's Debit Memo Queue, one company): every posted payroll run and
 * posted 13th month / SIL / bonus run gets a memo with its BDO lines frozen at post.
 * queued → prepared (HR) → approved (approver; not the preparer unless admin or upper management) → awaiting_ref (BDO file made)
 * → confirmed (BDO reference pasted). The approver can return a prepared memo or void it before
 * the file. The database enforces all of this (debit_memos_guard); these gates only drive the UI.
 */

import * as XLSX from "xlsx-js-style";
import { BRAND, BRAND_XLSX_STYLES } from "@/lib/brand";
import { buildBdoAtmCreditTxt, type BdoAtmCreditResult } from "@/lib/bdo-atm-credit-file";

export type DebitMemoStatus = "queued" | "prepared" | "approved" | "awaiting_ref" | "confirmed" | "void";

export type DebitMemoLine = { employee_id: string | null; name: string; code: string | null; account: string; amount: number };

export type DebitMemo = {
  id: string;
  source: "payroll" | "payout";
  payroll_run_id: string | null;
  payout_run_id: string | null;
  title: string;
  status: DebitMemoStatus;
  lines: DebitMemoLine[];
  record_count: number;
  total_amount: number;
  other_count: number;
  other_amount: number;
  created_at: string;
  prepared_by: string | null;
  prepared_at: string | null;
  returned_at: string | null;
  return_reason: string | null;
  approved_by: string | null;
  approved_at: string | null;
  file_name: string | null;
  upload_date: string | null;
  batch_no: number | null;
  file_at: string | null;
  bdo_reference: string | null;
  confirmed_by: string | null;
  confirmed_at: string | null;
  voided_at: string | null;
  void_reason: string | null;
};

export const DEBIT_MEMO_STATUS_LABELS: Record<DebitMemoStatus, string> = {
  queued: "To prepare",
  prepared: "To approve",
  approved: "Make BDO file",
  awaiting_ref: "Waiting for BDO reference",
  confirmed: "Paid",
  void: "Void",
};

/** canApproveOwn: admin and upper management may approve a memo they prepared. */
export type DebitMemoActor = { userId: string; canAccessSalary: boolean; canApprove: boolean; canApproveOwn?: boolean };

export const canPrepareDebitMemo = (m: Pick<DebitMemo, "status">, a: DebitMemoActor) =>
  a.canAccessSalary && m.status === "queued";

export const canApproveDebitMemo = (m: Pick<DebitMemo, "status" | "prepared_by">, a: DebitMemoActor) =>
  a.canApprove && m.status === "prepared" && (m.prepared_by !== a.userId || Boolean(a.canApproveOwn));

export const canReturnDebitMemo = (m: Pick<DebitMemo, "status">, a: DebitMemoActor) =>
  a.canApprove && m.status === "prepared";

export const canVoidDebitMemo = (m: Pick<DebitMemo, "status">, a: DebitMemoActor) =>
  a.canApprove && (m.status === "queued" || m.status === "prepared" || m.status === "approved");

/** The BDO file is made after approval and can be made again (new date or batch) until confirmed. */
export const canMakeDebitMemoFile = (m: Pick<DebitMemo, "status" | "record_count">, a: DebitMemoActor) =>
  a.canAccessSalary && (m.status === "approved" || m.status === "awaiting_ref") && m.record_count > 0;

export const canConfirmDebitMemo = (m: Pick<DebitMemo, "status">, a: DebitMemoActor) =>
  a.canAccessSalary && m.status === "awaiting_ref";

export function debitMemoBdoFile(
  memo: Pick<DebitMemo, "lines">,
  input: { uploadDate: string; batchNo: number; today: string }
): BdoAtmCreditResult {
  return buildBdoAtmCreditTxt({
    ...input,
    rows: memo.lines.map((l) => ({ name: l.name, accountNo: l.account, amount: Number(l.amount) })),
  });
}

const MONEY = { numFmt: "#,##0.00", alignment: { horizontal: "right" } };

function style(sheet: XLSX.WorkSheet, addr: string, s: Record<string, unknown>) {
  const cell = sheet[addr];
  if (cell) cell.s = { ...(cell.s || {}), ...s };
}

/** Debit memo workbook: SUMMARY (what the company account is debited) and ATM (one row per person). */
export function debitMemoWorkbook(
  memo: DebitMemo,
  names: { preparedBy?: string | null; approvedBy?: string | null }
): XLSX.WorkBook {
  const summary = [
    [BRAND.legalName],
    ["Debit memo", memo.title],
    [],
    ["BDO ATM credit", memo.record_count, Number(memo.total_amount)],
    ["Not in the BDO file (no BDO account)", memo.other_count, Number(memo.other_amount)],
    ["Total", memo.record_count + memo.other_count, Number(memo.total_amount) + Number(memo.other_amount)],
    [],
    ["BDO file", memo.file_name ?? ""],
    ["Upload date", memo.upload_date ?? ""],
    ["BDO reference", memo.bdo_reference ?? ""],
    [],
    ["Prepared by", names.preparedBy ?? "", memo.prepared_at?.slice(0, 10) ?? ""],
    ["Approved by", names.approvedBy ?? "", memo.approved_at?.slice(0, 10) ?? ""],
  ];
  const atm = [
    ["Employee ID", "Name", "BDO account", "Amount"],
    ...memo.lines.map((l) => [l.code ?? "", l.name, l.account, Number(l.amount)]),
    ["", "Total", "", Number(memo.total_amount)],
  ];
  const summarySheet = XLSX.utils.aoa_to_sheet(summary);
  style(summarySheet, "A1", BRAND_XLSX_STYLES.company);
  style(summarySheet, "A2", BRAND_XLSX_STYLES.title);
  style(summarySheet, "B2", BRAND_XLSX_STYLES.title);
  for (const c of ["A6", "B6", "C6"]) style(summarySheet, c, BRAND_XLSX_STYLES.total);
  for (const r of [4, 5, 6]) style(summarySheet, `C${r}`, MONEY);
  summarySheet["!cols"] = [{ wch: 38 }, { wch: 28 }, { wch: 16 }];

  const atmSheet = XLSX.utils.aoa_to_sheet(atm);
  for (const c of ["A1", "B1", "C1", "D1"]) style(atmSheet, c, BRAND_XLSX_STYLES.header);
  for (let r = 2; r <= atm.length; r++) style(atmSheet, `D${r}`, MONEY);
  for (const c of ["B", "D"]) style(atmSheet, `${c}${atm.length}`, BRAND_XLSX_STYLES.total);
  atmSheet["!cols"] = [{ wch: 14 }, { wch: 34 }, { wch: 20 }, { wch: 14 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, summarySheet, "SUMMARY");
  XLSX.utils.book_append_sheet(wb, atmSheet, "ATM");
  return wb;
}
