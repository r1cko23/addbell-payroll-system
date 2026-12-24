import { afterEach, expect, test, vi } from "vitest";
import { loadHrDashboardPayload } from "@/lib/fetch-hr-dashboard";
import { sessionFetchJson } from "@/lib/session-cache";
import { fetchProjectTimeSessionsForEmployee, fetchSessionsForEmployee, fetchSessionsInRange } from "@/lib/timeEntries";

afterEach(() => vi.unstubAllGlobals());

test("a gateway error page gives a plain message, not a parser error", async () => {
  vi.stubGlobal("fetch", async () => new Response("<html>Bad gateway</html>", { status: 502 }));
  await expect(sessionFetchJson("k", "/x")).rejects.toThrow("Request failed (502)");
});

test("the server's own message is kept", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ error: "No access" }, { status: 403 }));
  await expect(sessionFetchJson("k", "/x")).rejects.toThrow("No access");
});

const query: any = new Proxy(() => query, {
  get: (_, key) =>
    key === "then"
      ? (resolve: (value: unknown) => void) => resolve({ data: null, count: null, error: { message: "timeout" } })
      : query,
  apply: () => query,
});

test("punches that fail to load are an error, never zero hours", async () => {
  const from = "2026-12-16T00:00:00Z", to = "2026-12-22T00:00:00Z";
  await expect(fetchSessionsForEmployee(query, "e1", from, to)).rejects.toThrow("timeout");
  await expect(fetchProjectTimeSessionsForEmployee(query, "e1", from, to)).rejects.toThrow("timeout");
  await expect(fetchSessionsInRange(query, from, to)).rejects.toThrow("timeout");
});

test("a dashboard count that fails is an error, never 0", async () => {
  await expect(loadHrDashboardPayload({ from: () => query } as any, "u1", "hr")).rejects.toThrow("timeout");
});

test("a range with more than 1,000 punches is read to the end", async () => {
  // 1,002 punches: 501 one-hour shifts, one per employee.
  const punches = Array.from({ length: 1002 }, (_, i) => ({
    id: `p${String(i).padStart(4, "0")}`,
    employee_id: `e${i >> 1}`,
    punch_type: i % 2 ? "out" : "in",
    punched_at: `2026-12-16T0${i % 2 ? 2 : 1}:00:00Z`,
  }));
  let page = punches;
  const paged: any = new Proxy({}, {
    get: (_, key) =>
      key === "then"
        ? (resolve: (value: unknown) => void) => resolve({ data: page, error: null })
        : key === "range"
          ? (from: number, to: number) => ((page = punches.slice(from, to + 1)), paged)
          : () => paged,
  });
  const sessions = await fetchSessionsInRange(paged, "2026-12-16T00:00:00Z", "2026-12-17T00:00:00Z");
  expect(sessions).toHaveLength(501);
});
