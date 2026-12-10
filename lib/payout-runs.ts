/**
 * Payout runs outside the weekly payroll (like GP-HRIS's 13th month and SIL runs), plus bonuses.
 * One 13th month and one SIL run per year; bonus runs can be many, each named.
 * Lifecycle: draft (rebuildable) → posted (locked, BDO file) or → void.
 * Stored in payout_runs / payout_run_lines (migration 20261210120000_payout_runs.sql).
 */

import { computeSilBalance, type SilLeaveRow } from "@/lib/sil-balance";
import { ratePerDayAndHourFromProfile } from "@/lib/payslip-display";
import { matchAppEmployee, type AppEmployee, type SheetEmployee } from "@/lib/year-end-payout";
import type { BdoAtmCreditRow } from "@/lib/bdo-atm-credit-file";

export type PayoutRunKind = "thirteenth_month" | "sil_conversion" | "bonus";
export type PayoutRunStatus = "draft" | "posted" | "void";

export const PAYOUT_RUN_KIND_LABELS: Record<PayoutRunKind, string> = {
  thirteenth_month: "13th month",
  sil_conversion: "SIL conversion",
  bonus: "Bonus",
};

export type PayoutRun = {
  id: string;
  kind: PayoutRunKind;
  year: number;
  name: string | null;
  status: PayoutRunStatus;
  source_file: string | null;
  record_count: number;
  total_amount: number;
  created_at: string;
  posted_at: string | null;
  voided_at: string | null;
};

/** A run line; `basis` is basic pay for the 13th month and unused SIL days for SIL conversion. */
export type PayoutRunLine = {
  employee_id: string | null;
  name: string;
  code: string | null;
  sheet: string | null;
  basis: number;
  daily_rate: number | null;
  amount: number;
  notes: string[];
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export const canRebuildPayoutRun = (status: PayoutRunStatus) => status === "draft";
export const canPostPayoutRun = (run: Pick<PayoutRun, "status" | "record_count">) =>
  run.status === "draft" && run.record_count > 0;
export const canVoidPayoutRun = (status: PayoutRunStatus) => status === "draft";
/** The bank file comes only from a posted run, so a draft can't be paid and then changed. */
export const canDownloadPayoutRunBdoFile = (status: PayoutRunStatus) => status === "posted";

/** 13th month = basic in HR's sheet ÷ 12, matched to app employees for their bank accounts. */
export function thirteenthMonthLines(sheetRows: SheetEmployee[], employees: AppEmployee[]): PayoutRunLine[] {
  return sheetRows.map((s) => {
    const e = matchAppEmployee(s, employees);
    const notes = s.skipped.map((cell) => `Skipped ${cell} (not a week's days)`);
    if (!e) notes.push("Not found in the app");
    return {
      employee_id: e?.id ?? null,
      name: s.name,
      code: e?.employee_id ?? (s.code || null),
      sheet: s.sheet,
      basis: s.basic,
      daily_rate: s.rate || null,
      amount: round2(s.basic / 12),
      notes,
    };
  });
}

/** Unused SIL days this year × daily rate, for active employees with days left. */
export function silConversionLines(
  employees: AppEmployee[],
  leaves: SilLeaveRow[],
  year: number
): PayoutRunLine[] {
  const byEmployee = new Map<string, SilLeaveRow[]>();
  for (const l of leaves) byEmployee.set(l.employee_id, [...(byEmployee.get(l.employee_id) ?? []), l]);

  return employees
    .filter((e) => e.is_active !== false)
    .map((e) => {
      const days = computeSilBalance(byEmployee.get(e.id) ?? [], String(year)).remaining;
      const rate = round2(
        ratePerDayAndHourFromProfile({
          employee_id: e.employee_id ?? "",
          full_name: e.full_name ?? "",
          salary_basis: e.salary_basis ?? null,
          base_rate: e.base_rate ?? null,
        }).perDay
      );
      return {
        employee_id: e.id,
        name: e.full_name ?? e.employee_id ?? e.id,
        code: e.employee_id,
        sheet: null,
        basis: days,
        daily_rate: rate || null,
        amount: round2(days * rate),
        notes: rate ? [] : ["No daily rate in the app"],
      };
    })
    .filter((l) => l.basis > 0);
}

/** "2026 13th month", or a bonus run's own name. */
export function payoutRunTitle(run: Pick<PayoutRun, "kind" | "year" | "name">): string {
  if (run.kind === "bonus") return run.name?.trim() || `${run.year} bonus`;
  return `${run.year} ${PAYOUT_RUN_KIND_LABELS[run.kind]}`;
}

/** Bonus lines from typed amounts (blank or 0 = not in this bonus). */
export function bonusLines(
  employees: AppEmployee[],
  amounts: Record<string, string>
): { lines: PayoutRunLine[]; errors: string[] } {
  const lines: PayoutRunLine[] = [];
  const errors: string[] = [];
  for (const e of employees) {
    const raw = (amounts[e.id] ?? "").trim();
    if (!raw) continue;
    const amount = round2(Number(raw));
    const name = e.full_name ?? e.employee_id ?? e.id;
    if (!Number.isFinite(amount)) errors.push(`${name}: amount is not a number`);
    else if (amount < 0) errors.push(`${name}: amount can't be negative`);
    else if (amount > 0)
      lines.push({ employee_id: e.id, name, code: e.employee_id, sheet: null, basis: 0, daily_rate: null, amount, notes: [] });
  }
  return { lines, errors };
}

/**
 * Splits a run's payable lines into BDO file rows and people to pay another way
 * (no app match or no BDO account number), so one missing account doesn't block the file.
 */
export function bdoRowsForRun(
  lines: PayoutRunLine[],
  accountByEmployeeId: Map<string, string | null>
): { rows: BdoAtmCreditRow[]; payOtherWay: PayoutRunLine[] } {
  const rows: BdoAtmCreditRow[] = [];
  const payOtherWay: PayoutRunLine[] = [];
  for (const l of lines) {
    if (l.amount <= 0) continue;
    const account = l.employee_id ? accountByEmployeeId.get(l.employee_id) : null;
    if (account && account.replace(/\D/g, "")) rows.push({ name: l.name, accountNo: account, amount: l.amount });
    else payOtherWay.push(l);
  }
  return { rows, payOtherWay };
}
