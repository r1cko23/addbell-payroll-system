export type GovAmounts = {
  sssReg: number | null;
  sssWisp: number | null;
  phil: number | null;
  pagibig: number | null;
  tax: number | null;
};

/** The government amounts a saved payslip holds, so updating it keeps what HR typed. Null means "use the automatic amount". */
export function savedGovAmounts(breakdown: Record<string, unknown> | null | undefined): GovAmounts {
  const amount = (key: string) => (typeof breakdown?.[key] === "number" ? (breakdown[key] as number) : null);
  return {
    sssReg: amount("sss"),
    sssWisp: amount("sss_wisp"),
    phil: amount("philhealth"),
    pagibig: amount("pagibig"),
    // Tax has no automatic amount: 0 is the same as blank.
    tax: amount("tax") || null,
  };
}
