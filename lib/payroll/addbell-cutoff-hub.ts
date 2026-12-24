/**
 * Weekly payroll cutoff steps (GP-HRIS's organic cutoff, for one company):
 * 1. Audit hours (HR) → 2. Build register and submit (HR) → 3. Approve and post (approver)
 * → 4. Debit memo (queue: prepare → approve → BDO file → BDO reference).
 *
 * Run status: draft → processing (built) → submitted → finalized (posted); the approver can
 * return a submitted run to processing with a reason. The database enforces these moves
 * (migration 20261210150000_payroll_approval_and_debit_memos.sql).
 */

export type AddbellCutoffStepId = "audit" | "build" | "approve" | "debit_memo";

export type AddbellCutoffStepStatus = "complete" | "current" | "upcoming" | "attention";

export type AddbellCutoffStep = {
  id: AddbellCutoffStepId;
  number: number;
  title: string;
  description: string;
  status: AddbellCutoffStepStatus;
  sectionId: string;
};

export type AddbellCutoffPrimaryActionId =
  | "review_hours"
  | "build"
  | "submit"
  | "approve"
  | "waiting"
  | "debit_memo"
  | "cancelled";

export type AddbellCutoffPrimaryAction = {
  id: AddbellCutoffPrimaryActionId;
  label: string;
  description: string;
  sectionId: string;
  /** No button: someone else acts next. */
  disabled?: boolean;
};

export type AddbellCutoffCheck = {
  id: string;
  label: string;
  detail: string;
  status: "pass" | "warn" | "pending";
  sectionId: string;
};

export type AddbellCutoffHubInput = {
  runStatus: string;
  scopedEmployees: number;
  employeesWithClock: number;
  missingRate: number;
  zeroHours: number;
  payslipCount: number;
  /** Employees the payroll checks block (pending requests that stop the build, etc.). */
  blocked?: number;
  /** Employees with warnings (pending OT / leave / FTL, absences). */
  warnings?: number;
  canApprove?: boolean;
  returnReason?: string | null;
  debitMemoStatus?: string | null;
  /** False while the payroll checks are loading or failed: they must not show as passed. */
  checksLoaded?: boolean;
};

const STEP_DEFS: Array<Omit<AddbellCutoffStep, "status">> = [
  { id: "audit", number: 1, title: "Audit hours", description: "Bundy hours, requests and rates", sectionId: "cutoff-hours" },
  { id: "build", number: 2, title: "Build register", description: "Build payslips, then submit", sectionId: "payroll-register" },
  { id: "approve", number: 3, title: "Approve and post", description: "Approver checks and posts", sectionId: "payroll-register" },
  { id: "debit_memo", number: 4, title: "Debit memo", description: "Bank file and BDO reference", sectionId: "cutoff-downloads" },
];

function currentStepId(input: AddbellCutoffHubInput): AddbellCutoffStepId {
  const s = input.runStatus;
  if (s === "finalized") return "debit_memo";
  if (s === "submitted") return "approve";
  if (input.payslipCount > 0) return "build";
  if (hasFlags(input)) return "audit";
  return "build";
}

const hasFlags = (i: AddbellCutoffHubInput) => i.missingRate > 0 || (i.blocked ?? 0) > 0;

export function deriveAddbellCutoffHub(input: AddbellCutoffHubInput): {
  steps: AddbellCutoffStep[];
  primary: AddbellCutoffPrimaryAction;
  checklist: AddbellCutoffCheck[];
} {
  const current = currentStepId(input);
  const currentIdx = STEP_DEFS.findIndex((step) => step.id === current);
  const memoDone = input.debitMemoStatus === "confirmed";

  const steps = STEP_DEFS.map((step, index) => {
    let status: AddbellCutoffStepStatus = "upcoming";
    if (input.runStatus === "cancelled") status = "upcoming";
    else if (index < currentIdx) status = "complete";
    else if (index === currentIdx) {
      if (step.id === "debit_memo" && memoDone) status = "complete";
      else if (step.id === "audit" && hasFlags(input)) status = "attention";
      else if (step.id === "build" && input.returnReason && input.runStatus === "processing") status = "attention";
      else status = "current";
    }
    return { ...step, status };
  });

  const blocked = input.blocked ?? 0;
  const warnings = input.warnings ?? 0;
  const posted = input.runStatus === "finalized";
  const checklist: AddbellCutoffCheck[] = [
    {
      id: "attendance",
      label: "Attendance",
      detail:
        input.employeesWithClock > 0
          ? `${input.employeesWithClock} employees have bundy time`
          : "No bundy time in this cutoff yet",
      status: input.employeesWithClock > 0 ? "pass" : "pending",
      sectionId: "cutoff-hours",
    },
    {
      id: "requests",
      label: "Requests and flags",
      detail:
        blocked > 0
          ? `${blocked} blocked from the build`
          : warnings > 0
            ? `${warnings} with pending OT, leave or FTL, or absences`
            : "No pending requests or flags",
      status: blocked > 0 || warnings > 0 ? "warn" : "pass",
      sectionId: "cutoff-hours",
    },
    {
      id: "rates",
      label: "Pay rates",
      detail: input.missingRate > 0 ? `${input.missingRate} missing a base rate` : "Everyone in scope has a rate",
      status: input.missingRate > 0 ? "warn" : "pass",
      sectionId: "cutoff-hours",
    },
    {
      id: "hours",
      label: "No bundy time",
      detail: input.zeroHours > 0 ? `${input.zeroHours} with no punches this week` : "Everyone punched this week",
      status: input.zeroHours > 0 ? "warn" : "pass",
      sectionId: "cutoff-hours",
    },
    {
      id: "register",
      label: "Register",
      detail: input.payslipCount > 0 ? `${input.payslipCount} payslips built` : "Not built yet",
      status: input.payslipCount > 0 ? "pass" : "pending",
      sectionId: "payroll-register",
    },
    {
      id: "posted",
      label: "Approved and posted",
      detail: posted ? "Locked" : input.runStatus === "submitted" ? "Waiting for the approver" : "Not yet",
      status: posted ? "pass" : "pending",
      sectionId: "payroll-register",
    },
  ];

  if (input.checksLoaded === false) {
    for (const check of checklist) {
      if (check.sectionId !== "cutoff-hours") continue;
      check.status = "pending";
      check.detail = "Not checked yet";
    }
  }

  return { steps, primary: primaryAction(input, current), checklist };
}

function primaryAction(input: AddbellCutoffHubInput, current: AddbellCutoffStepId): AddbellCutoffPrimaryAction {
  if (input.runStatus === "cancelled") {
    return { id: "cancelled", label: "Cutoff cancelled", description: "Nothing left to do.", sectionId: "cutoff-hours", disabled: true };
  }
  if (current === "debit_memo") {
    return {
      id: "debit_memo",
      label: "Open debit memo",
      description:
        input.debitMemoStatus === "confirmed"
          ? "Paid: BDO reference saved."
          : "Posted. Prepare and approve the debit memo, make the BDO file, then save BDO's reference.",
      sectionId: "cutoff-downloads",
    };
  }
  if (current === "approve") {
    return input.canApprove
      ? {
          id: "approve",
          label: "Approve and post",
          description: "Check the register. Posting locks it and sends it to the debit memo queue. Or return it with a reason.",
          sectionId: "payroll-register",
        }
      : {
          id: "waiting",
          label: "Waiting for approval",
          description: "Submitted. The approver will approve and post it, or return it to you.",
          sectionId: "payroll-register",
          disabled: true,
        };
  }
  if (input.payslipCount > 0) {
    return {
      id: "submit",
      label: "Submit for approval",
      description: input.returnReason
        ? `Returned: ${input.returnReason}. Fix it, rebuild if hours changed, then submit again.`
        : "Spot-check the register, then send it to the approver.",
      sectionId: "payroll-register",
    };
  }
  if (current === "audit") {
    return {
      id: "review_hours",
      label: "Review flagged hours",
      description: "Fix blocked employees and missing base rates before building.",
      sectionId: "cutoff-hours",
    };
  }
  return {
    id: "build",
    label: "Build payroll register",
    description: "Compute gross, deductions and net from this week's bundy hours and approved requests.",
    sectionId: "payroll-register",
  };
}

/** Mirrors public.can_approve_payroll(): admin, upper management, or an operations manager with salary access. */
export function canApprovePayroll(role: string | null | undefined, canAccessSalary: boolean): boolean {
  if (role === "admin" || role === "upper_management") return true;
  return role === "operations_manager" && canAccessSalary;
}
