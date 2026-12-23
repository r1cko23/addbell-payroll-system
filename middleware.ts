import { createMiddlewareClient } from "@supabase/auth-helpers-nextjs";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type { Database } from "@/types/database";
import {
  getDefaultLandingRoute,
  resolveDefaultLandingRoute,
} from "@/lib/default-landing-route";
import {
  mergePermissions,
  type UserPermissions,
} from "@/lib/permissions";

export async function middleware(req: NextRequest) {
  // Skip middleware for static files (images, fonts, etc.)
  const pathname = req.nextUrl.pathname;
  const staticFileExtensions = ['.ico', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.gif', '.woff', '.woff2', '.ttf', '.eot'];
  const isStaticFile = staticFileExtensions.some(ext => pathname.endsWith(ext));

  if (isStaticFile || pathname.startsWith('/_next/static') || pathname.startsWith('/_next/image') || pathname === '/favicon.ico') {
    return NextResponse.next();
  }

  // Protected routes that require authentication check (RLS needs auth for clients, projects, vendors)
  const protectedPaths = [
    "/dashboard",
    "/employees",
    "/timesheet",
    "/payslips",
    "/payroll",
    "/deductions",
    "/settings",
    "/overtime-approval",
    "/leave-approval",
    "/time-entries",
    "/failure-to-log-approval",
    "/projects",
    "/clients",
    "/vendors",
    "/subcontractors",
    "/fund-request",
    "/fund-request-approval",
    "/purchase-order",
    "/reports",
  ];

  const isProtectedPath = protectedPaths.some((path) =>
    pathname.startsWith(path)
  );
  const isLoginPath = pathname === "/login";
  const isResetPasswordPath = pathname === "/reset-password";

  // Allow reset-password page without session check (needed for password recovery flow)
  // Only check session for protected routes or login page
  // This prevents unnecessary refresh attempts on public routes
  if (!isProtectedPath && !isLoginPath && !isResetPasswordPath) {
    return NextResponse.next();
  }

  // Skip session check for reset-password page (token exchange happens client-side)
  if (isResetPasswordPath) {
    return NextResponse.next();
  }

  const res = NextResponse.next();
  const supabase = createMiddlewareClient<Database>({ req, res });

  // Wrap getSession in try-catch to handle rate limit errors gracefully
  let session = null;
  try {
    const sessionResult = await supabase.auth.getSession();
    session = sessionResult.data?.session ?? null;
  } catch (error: any) {
    // If rate limited or auth error, allow request to proceed
    // The app will handle authentication at the page level
    // This prevents middleware from creating a feedback loop
    console.error("Middleware auth check error:", error?.message || error);

    // For protected paths, redirect to login on error
    // For login path, allow access (user can try logging in)
    if (isProtectedPath) {
      const redirectUrl = req.nextUrl.clone();
      redirectUrl.pathname = "/login";
      redirectUrl.searchParams.set("redirectedFrom", pathname);
      redirectUrl.searchParams.set("error", "session_check_failed");
      return NextResponse.redirect(redirectUrl);
    }

    return res;
  }

  // Redirect to login if accessing protected route without session
  if (isProtectedPath && !session) {
    const redirectUrl = req.nextUrl.clone();
    redirectUrl.pathname = "/login";
    redirectUrl.searchParams.set("redirectedFrom", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  // Redirect OT approvers/viewers to OT approval page only
  if (session) {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: userData } = await supabase
          .from("profiles")
          .select("role, permissions, employee_id")
          .eq("id", user.id)
          .eq("is_active", true)
          .single();

        if (userData) {
          const userRecord = userData as {
            role: string;
            permissions?: Partial<UserPermissions> | null;
            employee_id?: string | null;
          };

          const mergedPermissions = mergePermissions(
            userRecord.role,
            userRecord.permissions ?? null,
            { userId: user.id, employeeId: userRecord.employee_id ?? null }
          );

          // Admin assistants only use the fund request queue and view purchase orders
          if (
            userRecord.role === "admin_assistant" &&
            !pathname.startsWith("/fund-request") &&
            !pathname.startsWith("/purchase-order")
          ) {
            const redirectUrl = req.nextUrl.clone();
            redirectUrl.pathname = "/fund-request";
            redirectUrl.search = "";
            return NextResponse.redirect(redirectUrl);
          }

          // Redirect approvers/viewers to allowed pages only
          if (userRecord.role === "approver" || userRecord.role === "viewer") {
            const allowedPaths = [
              "/overtime-approval",
              "/leave-approval",
              "/timesheet",
              "/time-entries",
              "/failure-to-log-approval",
              "/purchase-order",
            ];
            const isAllowedPath = allowedPaths.some((path) =>
              pathname.startsWith(path)
            );

            if (!isAllowedPath) {
              const redirectUrl = req.nextUrl.clone();
              redirectUrl.pathname = "/overtime-approval";
              return NextResponse.redirect(redirectUrl);
            }
          }

          if (
            pathname.startsWith("/dashboard") &&
            !mergedPermissions.dashboard?.read
          ) {
            const landingPath = resolveDefaultLandingRoute(
              userRecord.role,
              mergedPermissions
            );
            const redirectUrl = req.nextUrl.clone();
            const [landingPathname, landingSearch] = landingPath.split("?");
            redirectUrl.pathname = landingPathname;
            redirectUrl.search = landingSearch ? `?${landingSearch}` : "";
            return NextResponse.redirect(redirectUrl);
          }
        }
      }
    } catch (error: any) {
      // If getUser fails (e.g., rate limited), log but don't block
      // The page will handle the error appropriately
      console.error("Middleware getUser error:", error?.message || error);
    }
  }

  // Redirect to permission-aware home if accessing login with active session
  if (isLoginPath && session) {
    let landingPath = "/dashboard";
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data: profileData } = await supabase
          .from("profiles")
          .select("role, permissions, employee_id")
          .eq("id", user.id)
          .eq("is_active", true)
          .single();
        if (profileData) {
          landingPath = getDefaultLandingRoute(
            profileData.role,
            profileData.permissions as Partial<UserPermissions> | null,
            { userId: user.id, employeeId: profileData.employee_id ?? null }
          );
        }
      }
    } catch {
      // Keep /dashboard fallback
    }

    const redirectUrl = req.nextUrl.clone();
    const [pathname, search] = landingPath.split("?");
    redirectUrl.pathname = pathname;
    redirectUrl.search = search ? `?${search}` : "";
    return NextResponse.redirect(redirectUrl);
  }

  return res;
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};