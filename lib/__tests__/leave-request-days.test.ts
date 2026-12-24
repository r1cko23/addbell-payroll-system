import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createPortalSessionToken, PORTAL_SESSION_COOKIE } from "@/lib/portal-session";
import { countLeaveDays } from "@/lib/leave-days";

const EMPLOYEE = "7d0f8f0e-1111-4c4c-9a9a-000000000001";
let cookieValue: string | undefined;
vi.mock("next/headers", () => ({
  cookies: () => ({ get: (n: string) => (n === PORTAL_SESSION_COOKIE && cookieValue ? { value: cookieValue } : undefined) }),
}));

let holidays: { data: { holiday_date: string }[] | null; error: { message: string } | null };
const inserted: Record<string, unknown>[] = [];
vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    from: (table: string) =>
      table === "holidays"
        ? { select: () => ({ in: async () => holidays }) }
        : {
            insert: (row: Record<string, unknown>) => {
              inserted.push(row);
              return { select: () => ({ single: async () => ({ data: { id: "new" }, error: null }) }) };
            },
          },
  }),
}));

async function file(dates: string[], totalDays: number, half: string[] = []) {
  const { POST } = await import("@/app/api/employee-portal/leave-requests/route");
  return POST(
    new NextRequest("http://localhost/api/employee-portal/leave-requests", {
      method: "POST",
      body: JSON.stringify({
        employee_id: EMPLOYEE, leave_type: "SIL", start_date: dates[0], end_date: dates[dates.length - 1],
        total_days: totalDays, selected_dates: dates, half_day_dates: half, reason: "Family",
      }),
    })
  );
}

describe("leave days", () => {
  beforeEach(() => {
    process.env.PORTAL_SESSION_SECRET = "test-secret";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://localhost";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test";
    cookieValue = createPortalSessionToken(EMPLOYEE);
    inserted.length = 0;
    holidays = { data: [{ holiday_date: "2027-01-01" }], error: null };
  });

  it("counts zero, one, many, half days, repeats and holidays", () => {
    expect(countLeaveDays([], [], [])).toBe(0);
    expect(countLeaveDays(["2027-01-04"], ["2027-01-04"], [])).toBe(0.5);
    expect(countLeaveDays(["2026-12-29", "2027-01-01", "2027-01-04", "2027-01-04"], ["2027-01-01"], ["2027-01-01"])).toBe(2);
  });

  it("saves its own count when the phone sent January 1 as a leave day", async () => {
    const res = await file(["2026-12-29", "2027-01-01", "2027-01-04"], 3);
    expect(res.status).toBe(200);
    expect(inserted[0].total_days).toBe(2);
  });

  it("refuses a request that only covers holidays", async () => {
    expect((await file(["2027-01-01"], 1)).status).toBe(400);
    expect(inserted).toHaveLength(0);
  });

  it("saves nothing when holidays can't be checked", async () => {
    holidays = { data: null, error: { message: "down" } };
    expect((await file(["2027-01-04"], 1)).status).toBe(503);
    expect(inserted).toHaveLength(0);
  });
});
