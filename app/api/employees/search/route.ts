import { NextRequest, NextResponse } from "next/server";
import { createServerComponentClient } from "@supabase/auth-helpers-nextjs";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { mergePermissions } from "@/lib/permissions";
import {
  employeeSearchOrFilters,
  employeeSearchTokens,
  rankEmployeeHits,
  type EmployeeSearchHit,
} from "@/lib/search/employee-search";

export { dynamic } from "@/lib/api-route-segment";

/** Top-bar employee search: up to 8 matches by name or employee ID, for users who can read Employees. */
export async function GET(req: NextRequest) {
  const supabase = createServerComponentClient<Database>({ cookies });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, permissions, employee_id")
    .eq("id", user.id)
    .eq("is_active", true)
    .maybeSingle();
  if (!profile) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const permissions = mergePermissions(
    profile.role,
    profile.permissions as Parameters<typeof mergePermissions>[1],
    { userId: user.id, employeeId: (profile as { employee_id?: string | null }).employee_id ?? null }
  );
  if (!permissions.employees?.read) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const q = req.nextUrl.searchParams.get("q") || "";
  const tokens = employeeSearchTokens(q);
  if (tokens.length === 0 || q.trim().length < 2) return NextResponse.json({ data: [] });

  let query = supabase
    .from("employees")
    .select("id, employee_id, full_name, position, is_active")
    .order("last_name", { ascending: true })
    .limit(20);
  for (const f of employeeSearchOrFilters(tokens)) query = query.or(f);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data: rankEmployeeHits((data || []) as EmployeeSearchHit[], q).slice(0, 8) });
}
