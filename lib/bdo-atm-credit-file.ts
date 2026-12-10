/**
 * BDO ATM Payroll credit .txt, same format as GP-HRIS (output of BDO's
 * "ATM Payroll Converter"): one line per person, `{account}\t{amount 0.00}\r\n`.
 * Filename: {companyCode}{MMDDYY}{batch}.txt, e.g. U2J12112601.txt.
 */

export const ADDBELL_BDO_COMPANY_CODE = "U2J";

export type BdoAtmCreditRow = { name: string; accountNo: string | null; amount: number };

export type BdoAtmCreditResult =
  | { ok: true; text: string; filename: string; recordCount: number; totalAmount: number; warnings: string[] }
  | { ok: false; error: string; warnings: string[] };

const round2 = (n: number) => Math.round(n * 100) / 100;
const digitsOnly = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

export function bdoAtmCreditFilename(input: {
  uploadDate: string;
  batchNo: number;
  companyCode?: string;
}): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.uploadDate);
  if (!m) throw new Error("Upload date must be YYYY-MM-DD");
  const code = (input.companyCode || ADDBELL_BDO_COMPANY_CODE).toUpperCase();
  return `${code}${m[2]}${m[3]}${m[1].slice(2)}${String(Math.trunc(input.batchNo)).padStart(2, "0")}.txt`;
}

export function buildBdoAtmCreditTxt(input: {
  uploadDate: string;
  batchNo: number;
  rows: BdoAtmCreditRow[];
  companyCode?: string;
  /** Manila calendar date (YYYY-MM-DD); the upload date can't be before it. */
  today: string;
}): BdoAtmCreditResult {
  const warnings: string[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.uploadDate)) {
    return { ok: false, error: "Upload date must be YYYY-MM-DD", warnings };
  }
  if (input.uploadDate < input.today) {
    return { ok: false, error: "Upload date can't be in the past", warnings };
  }
  const batch = Math.trunc(Number(input.batchNo));
  if (!Number.isFinite(batch) || batch < 1 || batch > 99) {
    return { ok: false, error: "Batch must be a number from 1 to 99", warnings };
  }

  const errors: string[] = [];
  const lines: Array<{ accountNo: string; amount: number }> = [];
  for (const row of input.rows) {
    const amount = round2(Number(row.amount));
    const accountNo = digitsOnly(row.accountNo);
    if (!Number.isFinite(amount)) errors.push(`${row.name}: amount is not a number`);
    else if (amount < 0) errors.push(`${row.name}: amount can't be negative`);
    else if (amount === 0) warnings.push(`${row.name}: skipped, no amount`);
    else if (!accountNo || Number(accountNo) === 0) errors.push(`${row.name}: no BDO account number`);
    else lines.push({ accountNo, amount }); // leading zeros kept: BDO accounts are 12 digits
  }
  if (errors.length > 0) return { ok: false, error: errors.join("; "), warnings };
  if (lines.length === 0) return { ok: false, error: "Enter an amount for at least one person", warnings };

  return {
    ok: true,
    text: lines.map((l) => `${l.accountNo}\t${l.amount.toFixed(2)}`).join("\r\n") + "\r\n",
    filename: bdoAtmCreditFilename({ uploadDate: input.uploadDate, batchNo: batch, companyCode: input.companyCode }),
    recordCount: lines.length,
    totalAmount: round2(lines.reduce((s, l) => s + l.amount, 0)),
    warnings,
  };
}
