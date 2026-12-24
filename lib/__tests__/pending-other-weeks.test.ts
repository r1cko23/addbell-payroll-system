import { expect, test } from "vitest";
import { pendingOutsideWeek } from "@/lib/pending-other-weeks";

const week = { start: "2026-12-21", end: "2026-12-27" };
const day = (d: string) => ({ start: d, end: d });

test("none, one and many outside the week, oldest first", () => {
  expect(pendingOutsideWeek([], week)).toEqual([]);
  expect(pendingOutsideWeek([day("2026-12-21"), day("2026-12-27")], week)).toEqual([]);
  expect(pendingOutsideWeek([day("2026-12-28"), day("2026-01-12"), day("2026-12-23")], week)).toEqual([
    day("2026-01-12"),
    day("2026-12-28"),
  ]);
});

test("a leave that runs into the week is already on screen", () => {
  expect(pendingOutsideWeek([{ start: "2026-12-18", end: "2026-12-21" }], week)).toEqual([]);
  expect(pendingOutsideWeek([{ start: "2026-12-18", end: "2026-12-20" }], week)).toHaveLength(1);
});
