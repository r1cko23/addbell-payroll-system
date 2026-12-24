import { expect, test } from "vitest";
import { clockBlockedReason } from "@/lib/bundy-clock-actions";

test("an open shift can be timed out on a rest day, a new one can't start", () => {
  expect(clockBlockedReason("out", { isRestDay: true, hasOpenShift: true })).toBeNull();
  expect(clockBlockedReason("in", { isRestDay: true, hasOpenShift: false })).toMatch(/rest day/);
  expect(clockBlockedReason("out", { isRestDay: true, hasOpenShift: false })).toMatch(/No active time in/);
});

test("a normal day allows one open shift at a time", () => {
  expect(clockBlockedReason("in", { isRestDay: false, hasOpenShift: false })).toBeNull();
  expect(clockBlockedReason("in", { isRestDay: false, hasOpenShift: true })).toMatch(/still clocked in/);
  expect(clockBlockedReason("out", { isRestDay: false, hasOpenShift: true })).toBeNull();
});
