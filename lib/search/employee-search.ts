/** Shared by the top-bar search: query cleanup and PostgREST filters for /api/employees/search. */

/** Lowercase tokens with PostgREST filter syntax (commas, parens, wildcards) stripped. */
export function employeeSearchTokens(q: string): string[] {
  return q
    .toLowerCase()
    .replace(/[,()%*\\:"']/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);
}

/** One `.or()` filter per token, so every word must match a name part or the employee ID. */
export function employeeSearchOrFilters(tokens: string[]): string[] {
  return tokens.map((t) =>
    ["full_name", "first_name", "last_name", "employee_id"].map((c) => `${c}.ilike.%${t}%`).join(",")
  );
}

export type EmployeeSearchHit = {
  id: string;
  employee_id: string;
  full_name: string;
  position: string | null;
  is_active: boolean | null;
};

/** Active people first, then exact ID matches, then by name. */
export function rankEmployeeHits(hits: EmployeeSearchHit[], q: string): EmployeeSearchHit[] {
  const needle = q.trim().toLowerCase();
  const score = (h: EmployeeSearchHit) =>
    (h.is_active === false ? 2 : 0) + (h.employee_id.toLowerCase() === needle ? 0 : 1);
  return [...hits].sort((a, b) => score(a) - score(b) || a.full_name.localeCompare(b.full_name));
}
