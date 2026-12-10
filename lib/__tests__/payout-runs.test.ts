import {
  bdoRowsForRun,
  bonusLines,
  payoutRunTitle,
  canDownloadPayoutRunBdoFile,
  canPostPayoutRun,
  canRebuildPayoutRun,
  canVoidPayoutRun,
  silConversionLines,
  thirteenthMonthLines,
} from "@/lib/payout-runs";

const employees = [
  { id: "e", employee_id: "2025-004", full_name: "ELEAZAR DACPANO CONTE", salary_basis: "daily", base_rate: 850, is_active: true },
  { id: "t", employee_id: "2015-038", full_name: "JAY ALLAN BILAOS TUMLOS", salary_basis: "daily", base_rate: 620, is_active: false },
  { id: "m", employee_id: "2020-001", full_name: "MONTHLY STAFF", salary_basis: "monthly", base_rate: 26000, is_active: true },
  { id: "z", employee_id: "2020-002", full_name: "NO RATE", salary_basis: "daily", base_rate: null, is_active: true },
];

const silLeave = (employee_id: string, dates: string[]) => ({
  employee_id,
  leave_type: "Sick Leave",
  status: "approved_by_hr",
  start_date: dates[0],
  total_days: dates.length,
  selected_dates: dates,
  half_day_dates: [],
});

describe("13th month run lines", () => {
  test("amount = sheet basic ÷ 12; matched people get their app id, others are noted", () => {
    const lines = thirteenthMonthLines(
      [
        { sheet: "Admin", code: "", name: "Conte Eleazar", basic: 202350, rate: 850, skipped: [] },
        { sheet: "Manpower", code: "", name: "Mendoza, Norman", basic: 18000, rate: 600, skipped: ["J6"] },
      ],
      employees
    );
    expect(lines[0]).toMatchObject({ employee_id: "e", code: "2025-004", basis: 202350, amount: 16862.5, notes: [] });
    expect(lines[1]).toMatchObject({ employee_id: null, amount: 1500 });
    expect(lines[1].notes).toEqual(["Skipped J6 (not a week's days)", "Not found in the app"]);
  });
});

describe("SIL conversion run lines", () => {
  test("unused days × app daily rate for active staff; leavers and zero days left out", () => {
    const lines = silConversionLines(
      employees,
      [silLeave("e", ["2026-07-30", "2026-07-31", "2026-11-06"]), silLeave("m", ["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05", "2026-03-06"])],
      2026
    );
    expect(lines.map((l) => l.employee_id)).toEqual(["e", "z"]);
    expect(lines[0]).toMatchObject({ basis: 2, daily_rate: 850, amount: 1700 });
    expect(lines[1]).toMatchObject({ basis: 5, daily_rate: null, amount: 0, notes: ["No daily rate in the app"] });
  });

  test("monthly staff: daily rate = monthly ÷ 26", () => {
    const [m] = silConversionLines([employees[2]], [], 2026);
    expect(m).toMatchObject({ basis: 5, daily_rate: 1000, amount: 5000 });
  });
});

describe("run lifecycle", () => {
  test("draft can rebuild, post (with people to pay) and void; posted is final", () => {
    expect(canRebuildPayoutRun("draft")).toBe(true);
    expect(canPostPayoutRun({ status: "draft", record_count: 3 })).toBe(true);
    expect(canPostPayoutRun({ status: "draft", record_count: 0 })).toBe(false);
    expect(canVoidPayoutRun("draft")).toBe(true);
    for (const s of ["posted", "void"] as const) {
      expect(canRebuildPayoutRun(s)).toBe(false);
      expect(canPostPayoutRun({ status: s, record_count: 3 })).toBe(false);
      expect(canVoidPayoutRun(s)).toBe(false);
    }
  });

  test("BDO file only from a posted run", () => {
    expect(canDownloadPayoutRunBdoFile("posted")).toBe(true);
    expect(canDownloadPayoutRunBdoFile("draft")).toBe(false);
    expect(canDownloadPayoutRunBdoFile("void")).toBe(false);
  });
});

describe("BDO rows for a run", () => {
  test("people without a BDO account are listed to pay another way, not blocking the file", () => {
    const line = (employee_id: string | null, amount: number) => ({
      employee_id, name: employee_id ?? "Not in app", code: null, sheet: null, basis: 0, daily_rate: null, amount, notes: [],
    });
    const { rows, payOtherWay } = bdoRowsForRun(
      [line("e", 100), line("m", 50), line(null, 25), line("z", 0)],
      new Map([["e", "0012-3456-7890"], ["m", null]])
    );
    expect(rows).toEqual([{ name: "e", accountNo: "0012-3456-7890", amount: 100 }]);
    expect(payOtherWay.map((l) => l.name)).toEqual(["m", "Not in app"]);
  });
});

describe("bonus runs", () => {
  test("typed amounts become lines; blank and 0 are left out; bad amounts are errors", () => {
    const { lines, errors } = bonusLines(employees, { e: "1500.555", t: "", m: "0", z: "-5" });
    expect(lines).toEqual([
      { employee_id: "e", name: "ELEAZAR DACPANO CONTE", code: "2025-004", sheet: null, basis: 0, daily_rate: null, amount: 1500.56, notes: [] },
    ]);
    expect(errors).toEqual(["NO RATE: amount can't be negative"]);
    expect(bonusLines(employees, { e: "abc" }).errors).toEqual(["ELEAZAR DACPANO CONTE: amount is not a number"]);
  });

  test("titles: bonus runs use their name, others kind and year", () => {
    expect(payoutRunTitle({ kind: "bonus", year: 2026, name: "Christmas bonus 2026" })).toBe("Christmas bonus 2026");
    expect(payoutRunTitle({ kind: "bonus", year: 2026, name: " " })).toBe("2026 bonus");
    expect(payoutRunTitle({ kind: "thirteenth_month", year: 2026, name: null })).toBe("2026 13th month");
  });
});
