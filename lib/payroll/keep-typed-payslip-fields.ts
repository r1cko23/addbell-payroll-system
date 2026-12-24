import { computePayslipNetPay } from "@/lib/payslip-net";

/**
 * Build register deletes and recreates a run's payslips. What HR typed in the payslip editor
 * (vale, loans, government overrides, adjustment lines, allowances) must survive that; only the
 * hours and gross are recomputed.
 */
export const TYPED_PAYSLIP_COLUMNS =
  "employee_id, deductions_breakdown, total_deductions, sss_amount, philhealth_amount, pagibig_amount, apply_sss, apply_philhealth, apply_pagibig, adjustment_amount, adjustment_reason, allowance_amount, payslip_number, week_number, period_type";

/** The database defaults of the columns Build register may leave out, so a rebuild resets them. */
export const FRESH_PAYSLIP_DEFAULTS = {
  payslip_number: null,
  week_number: null,
  period_type: null,
  created_by: null,
  adjustment_amount: 0,
  adjustment_reason: null,
  allowance_amount: 0,
  thirteenth_month_pay: 0,
  apply_sss: true,
  apply_philhealth: true,
  apply_pagibig: true,
  sss_amount: 0,
  philhealth_amount: 0,
  pagibig_amount: 0,
};

type Row = Record<string, any>;

/** The editor saves `weekly` and the line lists; Build register never writes them. */
export function wasEditedInPayslipEditor(deductionsBreakdown: unknown): boolean {
  const b = deductionsBreakdown as Row | null | undefined;
  return Boolean(b) && (b!.weekly !== undefined || Array.isArray(b!.adjustment_lines) || Array.isArray(b!.other_deduction_lines));
}

/** Fresh generated row with the deductions and adjustments side of the old edited payslip; net recomputed. */
export function keepTypedPayslipFields(fresh: Row, old: Row | undefined): Row {
  if (!old || !wasEditedInPayslipEditor(old.deductions_breakdown)) return fresh;
  const kept: Row = { ...fresh };
  for (const col of TYPED_PAYSLIP_COLUMNS.split(", ")) {
    if (col !== "employee_id" && old[col] !== undefined && old[col] !== null) kept[col] = old[col];
  }
  kept.net_pay = computePayslipNetPay({
    grossPay: fresh.gross_pay,
    totalDeductions: kept.total_deductions,
    adjustmentAmount: kept.adjustment_amount,
    allowanceAmount: kept.allowance_amount,
  });
  return kept;
}
