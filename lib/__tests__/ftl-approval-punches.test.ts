import { beforeEach, expect, test } from "vitest";
import { writeApprovedFtlPunches } from "@/lib/ftl-approval-punches";

type Row = { id?: string; employee_id: string; punch_type: string; punched_at: string; device_info: string | null };
let rows: Row[];
let failInserts: number;

/** Just enough of the Supabase query builder for time_entries. */
const db = {
  from: () => {
    const query = (run: (keep: (r: Row) => boolean) => unknown) => {
      const tests: Array<(r: any) => boolean> = [];
      const q: any = {
        eq: (c: string, v: unknown) => (tests.push((r) => r[c] === v), q),
        in: (c: string, v: string[]) => (tests.push((r) => v.some((x) => x === r[c] || Date.parse(x) === Date.parse(r[c]))), q),
        gte: (c: string, v: string) => (tests.push((r) => Date.parse(r[c]) >= Date.parse(v)), q),
        lte: (c: string, v: string) => (tests.push((r) => Date.parse(r[c]) <= Date.parse(v)), q),
        then: (ok: (v: unknown) => void) => ok(run((r) => tests.every((t) => t(r)))),
      };
      return q;
    };
    return {
      select: () => query((keep) => ({ data: rows.filter(keep), error: null })),
      delete: () => query((keep) => ((rows = rows.filter((r) => !keep(r))), { error: null })),
      insert: async (added: Row[]) => {
        if (failInserts-- > 0) return { error: { message: "offline" } };
        rows.push(...added);
        return { error: null };
      },
    };
  },
};

const E1 = "emp";
const old: Row[] = [
  { id: "a", employee_id: E1, punch_type: "in", punched_at: "2026-12-21T01:00:00Z", device_info: "phone" },
  { id: "b", employee_id: E1, punch_type: "out", punched_at: "2026-12-21T03:00:00Z", device_info: "phone" },
];
const both = [
  { employee_id: E1, punch_type: "in" as const, punched_at: "2026-12-20T23:00:00Z", device_info: "FTL approved (both)" },
  { employee_id: E1, punch_type: "out" as const, punched_at: "2026-12-21T09:00:00Z", device_info: "FTL approved (both)" },
];
const write = (punches: any[]) => writeApprovedFtlPunches(db, { employeeId: E1, missedDate: "2026-12-21", punches });

beforeEach(() => {
  rows = [...old];
  failInserts = 0;
});

test("the approved times replace a shorter shift", async () => {
  await write(both);
  expect(rows).toEqual(both);
});

test("when saving fails, the earlier punches are put back and it says so", async () => {
  failInserts = 1;
  await expect(write(both)).rejects.toThrow("offline");
  expect(rows).toEqual(old);
});

test("a second try after a lost reply does not double the punches", async () => {
  await write(both);
  await write(both);
  expect(rows).toEqual(both);
});

test("one punch is added next to the others; none is a no-op", async () => {
  await write([both[1]]);
  expect(rows).toHaveLength(3);
  await write([]);
  expect(rows).toHaveLength(3);
});
