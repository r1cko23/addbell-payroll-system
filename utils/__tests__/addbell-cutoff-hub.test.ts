import { canApprovePayroll, deriveAddbellCutoffHub, type AddbellCutoffHubInput } from "@/lib/payroll/addbell-cutoff-hub";

const base: AddbellCutoffHubInput = {
  runStatus: "draft",
  scopedEmployees: 4,
  employeesWithClock: 4,
  missingRate: 0,
  zeroHours: 0,
  payslipCount: 0,
};
const hub = (over: Partial<AddbellCutoffHubInput>) => deriveAddbellCutoffHub({ ...base, ...over });
const current = (h: ReturnType<typeof hub>) => h.steps.find((s) => s.status !== "complete" && s.status !== "upcoming")?.id;

describe("deriveAddbellCutoffHub", () => {
  test("a missing rate or blocked employee keeps the cutoff on audit", () => {
    for (const h of [hub({ missingRate: 1 }), hub({ blocked: 2 })]) {
      expect(h.steps.find((s) => s.id === "audit")?.status).toBe("attention");
      expect(h.primary.id).toBe("review_hours");
    }
  });

  test("checks that have not loaded never show as passed", () => {
    const hours = (h: ReturnType<typeof hub>) => h.checklist.filter((c) => c.sectionId === "cutoff-hours").map((c) => c.status);
    expect(new Set(hours(hub({ checksLoaded: false })))).toEqual(new Set(["pending"]));
    expect(new Set(hours(hub({ checksLoaded: true })))).toEqual(new Set(["pass"]));
  });

  test("clean hours go to build", () => {
    const h = hub({});
    expect(current(h)).toBe("build");
    expect(h.primary.id).toBe("build");
  });

  test("built register: HR submits; a returned run shows the reason", () => {
    expect(hub({ runStatus: "processing", payslipCount: 4 }).primary.id).toBe("submit");
    const returned = hub({ runStatus: "processing", payslipCount: 4, returnReason: "Recheck Leana's OT" });
    expect(returned.primary.description).toContain("Recheck Leana's OT");
    expect(returned.steps.find((s) => s.id === "build")?.status).toBe("attention");
  });

  test("submitted: the approver approves and posts; others wait", () => {
    const approver = hub({ runStatus: "submitted", payslipCount: 4, canApprove: true });
    expect(current(approver)).toBe("approve");
    expect(approver.primary).toMatchObject({ id: "approve", label: "Approve and post" });
    expect(hub({ runStatus: "submitted", payslipCount: 4 }).primary).toMatchObject({ id: "waiting", disabled: true });
  });

  test("posted goes to the debit memo; confirmed memo completes every step", () => {
    const posted = hub({ runStatus: "finalized", payslipCount: 4, debitMemoStatus: "queued" });
    expect(current(posted)).toBe("debit_memo");
    expect(posted.primary.id).toBe("debit_memo");
    const paid = hub({ runStatus: "finalized", payslipCount: 4, debitMemoStatus: "confirmed" });
    expect(paid.steps.every((s) => s.status === "complete")).toBe(true);
  });

  test("approvers: admin, upper management, or an operations manager with salary access", () => {
    expect(canApprovePayroll("upper_management", false)).toBe(true);
    expect(canApprovePayroll("operations_manager", true)).toBe(true);
    expect(canApprovePayroll("operations_manager", false)).toBe(false);
    expect(canApprovePayroll("hr", true)).toBe(false);
  });
});
