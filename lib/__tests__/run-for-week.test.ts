import { expect, test } from "vitest";
import { isRunLocked, runForEmployee } from "@/lib/payroll/run-for-week";

const run = (id: string, status: string, selected: string[] | null = null) => ({ id, status, selected_employee_ids: selected });

test("a week with no run has nowhere to save", () => {
  expect(runForEmployee([], "e1", null)).toBeNull();
  expect(runForEmployee([run("a", "cancelled")], "e1", null)).toBeNull();
  expect(runForEmployee([run("a", "draft", ["e2"])], "e1", null)).toBeNull();
});

test("a run linked from another week is not used for this week", () => {
  expect(runForEmployee([run("this-week", "draft")], "e1", "last-week")?.id).toBe("this-week");
});

test("the linked run wins, then the run that names the employee", () => {
  const runs = [run("all", "draft"), run("named", "draft", ["e1"]), run("old", "cancelled")];
  expect(runForEmployee(runs, "e1", "old")?.id).toBe("old");
  expect(runForEmployee(runs, "e1", null)?.id).toBe("named");
  expect(runForEmployee(runs, "e2", null)?.id).toBe("all");
});

test("a person left out of the linked run goes to the run that names them, not into both", () => {
  const runs = [run("x", "draft", ["e1"]), run("y", "draft", ["e2"])];
  expect(runForEmployee(runs, "e2", "x")?.id).toBe("y");
  expect(runForEmployee(runs, "e3", "x")?.id).toBe("x");
});

test("submitted, finalized and cancelled runs are locked", () => {
  expect(["submitted", "finalized", "cancelled"].every(isRunLocked)).toBe(true);
  expect(isRunLocked("draft") || isRunLocked("processing") || isRunLocked(null)).toBe(false);
});
