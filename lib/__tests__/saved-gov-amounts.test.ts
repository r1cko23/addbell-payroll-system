import { expect, test } from "vitest";
import { savedGovAmounts } from "@/lib/payroll/saved-gov-amounts";

const none = { sssReg: null, sssWisp: null, phil: null, pagibig: null, tax: null };

test("a saved payslip reopens with its typed tax and contributions, zeros included", () => {
  expect(savedGovAmounts({ sss: 0, sss_wisp: 250, philhealth: 500, pagibig: 200, tax: 1234.5 })).toEqual({
    sssReg: 0, sssWisp: 250, phil: 500, pagibig: 200, tax: 1234.5,
  });
});

test("nothing saved means automatic amounts and no tax", () => {
  expect(savedGovAmounts(null)).toEqual(none);
  expect(savedGovAmounts({})).toEqual(none);
  expect(savedGovAmounts({ tax: 0 }).tax).toBeNull();
});
