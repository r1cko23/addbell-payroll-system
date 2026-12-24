import * as XLSX from "xlsx";
import {
  DEBIT_MEMO_STATUS_LABELS,
  canApproveDebitMemo,
  canConfirmDebitMemo,
  canMakeDebitMemoFile,
  canVoidDebitMemo,
  debitMemoBdoFile,
  debitMemoWorkbook,
  type DebitMemo,
} from "@/lib/debit-memos";

const melanie = { canAccessSalary: true, canApprove: false };
const carizza = { canAccessSalary: true, canApprove: true };

const memo = (over: Partial<DebitMemo> = {}): DebitMemo => ({
  id: "m", source: "payroll", payroll_run_id: "r", payout_run_id: null, title: "Payroll Dec 1 – Dec 7, 2026",
  status: "queued",
  lines: [
    { employee_id: "a", name: "Ana", code: "2025-001", account: "0012-3456-7890", amount: 5000.5 },
    { employee_id: "b", name: "Ben", code: "2025-002", account: "009876543210", amount: 4200 },
  ],
  record_count: 2, total_amount: 9200.5, other_count: 3, other_amount: 12000, created_at: "2026-12-10",
  prepared_by: null, prepared_at: null, returned_at: null, return_reason: null, approved_by: null, approved_at: null,
  file_name: null, upload_date: null, batch_no: null, file_at: null, bdo_reference: null, confirmed_by: null,
  confirmed_at: null, voided_at: null, void_reason: null,
  ...over,
});

describe("debit memo steps", () => {
  test("the approver approves a new memo directly, with no prepare step", () => {
    expect(canApproveDebitMemo(memo(), carizza)).toBe(true);
    expect(canApproveDebitMemo(memo(), melanie)).toBe(false);
    // Memos marked prepared before that step was removed, including by the approver.
    expect(canApproveDebitMemo(memo({ status: "prepared", prepared_by: "car" }), carizza)).toBe(true);
    for (const status of ["approved", "awaiting_ref", "confirmed", "void"] as const) {
      expect(canApproveDebitMemo(memo({ status }), carizza)).toBe(false);
    }
    expect(DEBIT_MEMO_STATUS_LABELS.queued).toBe("To approve");
  });

  test("the approver can void until the BDO file is made", () => {
    expect(canVoidDebitMemo(memo(), carizza)).toBe(true);
    expect(canVoidDebitMemo(memo(), melanie)).toBe(false);
    expect(canVoidDebitMemo(memo({ status: "approved" }), carizza)).toBe(true);
    expect(canVoidDebitMemo(memo({ status: "awaiting_ref" }), carizza)).toBe(false);
  });

  test("BDO file after approval (again until confirmed); reference confirms", () => {
    expect(canMakeDebitMemoFile(memo(), carizza)).toBe(false);
    expect(canMakeDebitMemoFile(memo({ status: "prepared" }), melanie)).toBe(false);
    expect(canMakeDebitMemoFile(memo({ status: "approved" }), melanie)).toBe(true);
    expect(canMakeDebitMemoFile(memo({ status: "awaiting_ref" }), melanie)).toBe(true);
    expect(canMakeDebitMemoFile(memo({ status: "approved", record_count: 0 }), melanie)).toBe(false);
    expect(canConfirmDebitMemo(memo({ status: "awaiting_ref" }), melanie)).toBe(true);
    expect(canConfirmDebitMemo(memo({ status: "confirmed" }), melanie)).toBe(false);
  });
});

describe("debit memo files", () => {
  test("BDO file comes from the frozen lines", () => {
    const f = debitMemoBdoFile(memo(), { uploadDate: "2026-12-11", batchNo: 1, today: "2026-12-10" });
    expect(f.ok && f.text).toBe("001234567890\t5000.50\r\n009876543210\t4200.00\r\n");
    expect(f.ok && f.filename).toBe("U2J12112601.txt");
  });

  test("workbook has SUMMARY with totals and ATM with one row per person", () => {
    const wb = debitMemoWorkbook(memo(), { approvedBy: "Carizza Leonardo" });
    expect(wb.SheetNames).toEqual(["SUMMARY", "ATM"]);
    const summary = XLSX.utils.sheet_to_json<any[]>(wb.Sheets.SUMMARY, { header: 1 });
    expect(summary.find((r) => r[0] === "Total")).toEqual(["Total", 5, 21200.5]);
    expect(summary.some((r) => r[0] === "Prepared by")).toBe(false);
    const atm = XLSX.utils.sheet_to_json<any[]>(wb.Sheets.ATM, { header: 1 });
    expect(atm).toHaveLength(4);

    const old = debitMemoWorkbook(memo({ prepared_by: "mel", prepared_at: "2026-12-11" }), { preparedBy: "Melanie Sapinoso" });
    const oldSummary = XLSX.utils.sheet_to_json<any[]>(old.Sheets.SUMMARY, { header: 1 });
    expect(oldSummary.find((r) => r[0] === "Prepared by")).toEqual(["Prepared by", "Melanie Sapinoso", "2026-12-11"]);
  });
});
