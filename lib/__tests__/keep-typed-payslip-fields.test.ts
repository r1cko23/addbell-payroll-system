import { keepTypedPayslipFields } from "@/lib/payroll/keep-typed-payslip-fields";

const fresh = {
  payroll_run_id: "r",
  employee_id: "e",
  gross_pay: 5000,
  deductions_breakdown: { tax: 0, sss: 0, philhealth: 0, pagibig: 0 },
  total_deductions: 0,
  net_pay: 5000,
  status: "draft",
};

describe("rebuild keeps what HR typed", () => {
  test("edited payslip keeps vale, loans and adjustments; net follows the new gross", () => {
    const old = {
      employee_id: "e",
      deductions_breakdown: {
        sss: 1809.09,
        weekly: { vale: 950 },
        other_deduction_lines: [{ type: "Vale", amount: 950 }],
        adjustment_lines: [{ amount: 3062.5, description: "Salary of someone", paid_for: "x" }],
      },
      total_deductions: 2759.09,
      adjustment_amount: 3062.5,
      allowance_amount: 0,
      payslip_number: "PS-1",
    };
    const row = keepTypedPayslipFields(fresh, old);
    expect(row.gross_pay).toBe(5000);
    expect(row.deductions_breakdown).toBe(old.deductions_breakdown);
    expect(row.total_deductions).toBe(2759.09);
    expect(row.adjustment_amount).toBe(3062.5);
    expect(row.payslip_number).toBe("PS-1");
    expect(row.net_pay).toBe(5303.41);
  });

  test("never-edited or new payslip is the fresh one", () => {
    expect(keepTypedPayslipFields(fresh, undefined)).toBe(fresh);
    expect(keepTypedPayslipFields(fresh, { employee_id: "e", deductions_breakdown: { tax: 0, sss: 0 } })).toBe(fresh);
  });
});
