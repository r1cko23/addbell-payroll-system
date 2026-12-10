import {
  ADDBELL_BDO_COMPANY_CODE,
  bdoAtmCreditFilename,
  buildBdoAtmCreditTxt,
} from "@/lib/bdo-atm-credit-file";

const base = { uploadDate: "2026-12-11", batchNo: 1, today: "2026-12-10" };

describe("BDO ATM payroll credit .txt (same as GP-HRIS converter format)", () => {
  test("Addbell filename: U2J + MMDDYY + 2-digit batch", () => {
    expect(ADDBELL_BDO_COMPANY_CODE).toBe("U2J");
    expect(bdoAtmCreditFilename({ uploadDate: "2026-12-11", batchNo: 1 })).toBe("U2J12112601.txt");
    expect(bdoAtmCreditFilename({ uploadDate: "2026-12-11", batchNo: 12 })).toBe("U2J12112612.txt");
  });

  test("one line per person: account TAB amount, CRLF, leading zeros kept", () => {
    const r = buildBdoAtmCreditTxt({
      ...base,
      rows: [
        { name: "A", accountNo: "0012-3456-7890", amount: 7465 },
        { name: "B", accountNo: "001234567891", amount: 1500.5 },
      ],
    });
    expect(r).toMatchObject({ ok: true, recordCount: 2, totalAmount: 8965.5, filename: "U2J12112601.txt" });
    if (r.ok) expect(r.text).toBe("001234567890\t7465.00\r\n001234567891\t1500.50\r\n");
  });

  test("zero amounts are skipped with a warning; none left is an error", () => {
    const r = buildBdoAtmCreditTxt({
      ...base,
      rows: [
        { name: "A", accountNo: "001234567890", amount: 100 },
        { name: "B", accountNo: "001234567891", amount: 0 },
      ],
    });
    expect(r).toMatchObject({ ok: true, recordCount: 1, warnings: ["B: skipped, no amount"] });
    expect(buildBdoAtmCreditTxt({ ...base, rows: [{ name: "B", accountNo: "1", amount: 0 }] })).toMatchObject({
      ok: false,
    });
  });

  test("an amount for someone without an account, or a negative amount, blocks the file", () => {
    const r = buildBdoAtmCreditTxt({
      ...base,
      rows: [
        { name: "No Acct", accountNo: "", amount: 100 },
        { name: "Neg", accountNo: "001234567890", amount: -5 },
      ],
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain("No Acct: no BDO account number");
      expect(r.error).toContain("Neg: amount can't be negative");
    }
  });

  test("past upload date and bad batch are rejected", () => {
    const rows = [{ name: "A", accountNo: "001234567890", amount: 1 }];
    expect(buildBdoAtmCreditTxt({ ...base, uploadDate: "2026-12-09", rows })).toMatchObject({ ok: false });
    expect(buildBdoAtmCreditTxt({ ...base, batchNo: 0, rows })).toMatchObject({ ok: false });
    expect(buildBdoAtmCreditTxt({ ...base, batchNo: 100, rows })).toMatchObject({ ok: false });
    expect(buildBdoAtmCreditTxt({ ...base, uploadDate: "2026-12-10", rows })).toMatchObject({ ok: true });
  });
});
