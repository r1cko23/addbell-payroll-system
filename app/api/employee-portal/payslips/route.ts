import { NextRequest, NextResponse } from "next/server";
import { requirePortalEmployee } from "@/lib/portal-session";
import { createClient } from "@supabase/supabase-js";
import { enrichPayslipAttendanceFromClock } from "@/lib/enrich-payslip-attendance";
import { CACHE_TTL, cachedJson } from "@/lib/cache";
export { dynamic } from "@/lib/api-route-segment";


function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing Supabase service-role configuration");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function GET(req: NextRequest) {
  try {
    const employeeId = req.nextUrl.searchParams.get("employee_id");
    const portal = requirePortalEmployee(employeeId);
    if (portal instanceof NextResponse) return portal;
    if (!employeeId) {
      return NextResponse.json(
        { error: "employee_id is required" },
        { status: 400 }
      );
    }

    const admin = getAdminClient();
    const { data: cached, cache } = await cachedJson(
      ["ep", "payslips", employeeId],
      async () => {
    const { data, error } = await admin
      .from("payslips")
      .select("*")
      .eq("employee_id", employeeId)
      .order("created_at", { ascending: false });

    if (error) {
      throw new Error(error.message);
    }

    const { data: empRow } = await admin
      .from("employees")
      .select("salary_basis, base_rate")
      .eq("id", employeeId)
      .maybeSingle();

    const normalized = await Promise.all(
      (data || []).map(async (row: any) => {
        const periodStart = String(
          row.period_start || row.cutoff_start || row.created_at
        ).split("T")[0];
        const periodEnd = String(
          row.period_end || row.cutoff_end || row.created_at
        ).split("T")[0];

        let earnings_breakdown = row.earnings_breakdown || {};
        const savedGross = Number(row.gross_pay || 0);
        let displayGross = savedGross;
        // Show what was saved. Only old payslips with no saved lines or gross are recounted from punches.
        if (!savedGross || !earnings_breakdown.payroll_result) try {
          const enriched = await enrichPayslipAttendanceFromClock(admin, {
            employeeId,
            periodStart,
            periodEnd,
            earningsBreakdown: row.earnings_breakdown,
            salaryBasis: empRow?.salary_basis,
            baseRate: empRow?.base_rate,
          });
          earnings_breakdown = {
            attendance_data: enriched.attendance_data,
            payroll_result: enriched.payroll_result,
          };
          if (!savedGross) displayGross = enriched.gross_pay;
        } catch {
          // Keep stored breakdown if enrichment fails
        }

        return {
          ...row,
          payslip_number: row.payslip_number || row.payslip_no || row.id,
          period_start: periodStart,
          period_end: periodEnd,
          period_type: row.period_type || "weekly",
          status: row.status || "draft",
          gross_pay: displayGross,
          net_pay: Number(row.net_pay || 0),
          sss_amount: Number(row.sss_amount || 0),
          philhealth_amount: Number(row.philhealth_amount || 0),
          pagibig_amount: Number(row.pagibig_amount || 0),
          withholding_tax: Number(row.withholding_tax || 0),
          total_deductions: Number(row.total_deductions || 0),
          adjustment_amount: Number(row.adjustment_amount || 0),
          allowance_amount: Number(row.allowance_amount || 0),
          earnings_breakdown,
          deductions_breakdown: row.deductions_breakdown || {},
        };
      })
    );

    return { payslips: normalized };
      },
      120
    );

    return NextResponse.json(cached, { headers: { "X-Cache": cache } });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Internal server error" },
      { status: 500 }
    );
  }
}

