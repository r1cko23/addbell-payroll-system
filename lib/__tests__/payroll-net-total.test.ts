import { paidThroughOthers, payrollNetTotal } from "@/lib/payroll/payroll-net-total";

describe("payroll net total", () => {
  test("salary paid through another employee's payslip is counted once", () => {
    const slips = [
      { net_pay: 3062.5, deductions_breakdown: { adjustment_lines: [] } },
      {
        net_pay: 3699.91,
        deductions_breakdown: { adjustment_lines: [{ amount: 3062.5, description: "Ms phen Salary", paid_for: "jose" }] },
      },
      { net_pay: 15624.19, deductions_breakdown: { adjustment_lines: [{ amount: 9961.69, description: "Dec 2-8" }] } },
      { net_pay: "100.00", deductions_breakdown: null },
    ];
    expect(paidThroughOthers(slips)).toBe(3062.5);
    expect(payrollNetTotal(slips)).toBe(3699.91 + 15624.19 + 100);
  });
});
