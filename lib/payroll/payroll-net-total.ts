type SlipForTotal = { net_pay: unknown; deductions_breakdown?: unknown };

/** Salary carried on another employee's payslip (adjustment line tagged paid_for, see submit_payroll_run). */
export function paidThroughOthers(slips: SlipForTotal[]): number {
  let sum = 0;
  for (const s of slips) {
    const lines = (s.deductions_breakdown as { adjustment_lines?: unknown } | null)?.adjustment_lines;
    if (!Array.isArray(lines)) continue;
    for (const l of lines as Array<{ paid_for?: string; amount?: unknown }>) {
      if (l?.paid_for) sum += Number(l.amount) || 0;
    }
  }
  return Math.round(sum * 100) / 100;
}

/** Net payroll counting that salary once (it sits on both payslips); equals what BDO pays out. */
export function payrollNetTotal(slips: SlipForTotal[]): number {
  const net = slips.reduce((sum, s) => sum + (Number(s.net_pay) || 0), 0);
  return Math.round((net - paidThroughOthers(slips)) * 100) / 100;
}
