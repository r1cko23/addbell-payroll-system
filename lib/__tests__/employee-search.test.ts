import { describe, expect, test } from "vitest";
import { employeeSearchOrFilters, employeeSearchTokens, rankEmployeeHits } from "@/lib/search/employee-search";

describe("employee search", () => {
  test("strips PostgREST syntax and splits words", () => {
    expect(employeeSearchTokens(" Dela Cruz, (Juan)* ")).toEqual(["dela", "cruz", "juan"]);
    expect(employeeSearchTokens("%%")).toEqual([]);
  });

  test("builds one OR filter per word", () => {
    const [f] = employeeSearchOrFilters(["ana"]);
    expect(f).toBe("full_name.ilike.%ana%,first_name.ilike.%ana%,last_name.ilike.%ana%,employee_id.ilike.%ana%");
  });

  test("ranks active people and exact IDs first", () => {
    const hit = (id: string, name: string, active = true) => ({ id, employee_id: id, full_name: name, position: null, is_active: active });
    const ranked = rankEmployeeHits([hit("2", "Ana B", false), hit("10", "Zed"), hit("1", "Ana A")], "10");
    expect(ranked.map((h) => h.id)).toEqual(["10", "1", "2"]);
  });
});
