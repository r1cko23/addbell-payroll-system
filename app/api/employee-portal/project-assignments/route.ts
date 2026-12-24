import { NextRequest, NextResponse } from "next/server";
import { requirePortalEmployee } from "@/lib/portal-session";
import { getAdminClient } from "@/lib/fund-request-api";

export const dynamic = "force-dynamic";

/** The signed-in employee's active project assignments. Portal browsers can't read the table themselves. */
export async function GET(req: NextRequest) {
  const portal = requirePortalEmployee(req.nextUrl.searchParams.get("employee_id"));
  if (portal instanceof NextResponse) return portal;
  const { data, error } = await getAdminClient()
    .from("project_assignments")
    .select("id, project_id, role, start_date, end_date, is_active, projects:project_id ( id, code, name, status )")
    .eq("employee_id", portal.employeeId)
    .eq("is_active", true)
    .order("start_date", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ assignments: data ?? [] });
}
