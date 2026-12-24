"use client";

import { LoadError } from "@/components/ui/load-error";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { toast } from "sonner";
import { format } from "date-fns";
import Link from "next/link";
import { DashboardLayout } from "@/components/DashboardLayout";
import { DbDesktopBlock, DbMobileBlock } from "@/components/dashboard/DashboardViewport";
import { DashboardMobileField } from "@/components/dashboard/DashboardMobileField";
import { dbPageWrapper } from "@/lib/dashboard-ui";
import { cn } from "@/lib/utils";
import { useUnsavedGuard } from "@/lib/hooks/useUnsavedGuard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useProfile } from "@/lib/hooks/useProfile";
import { useUserRole } from "@/lib/hooks/useUserRole";
import { ArrowLeft, Edit, Save, AlertTriangle, MapPin } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { differenceInDays } from "date-fns";

interface Employee {
  id: string;
  company_id: string | null;
  user_id: string | null;
  company_id_no: string;
  employee_code: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  suffix: string | null;
  date_of_birth: string | null;
  sex: string | null;
  civil_status: string | null;
  mobile: string | null;
  email: string | null;
  address: string | null;
  contact_person: string | null;
  contact_person_relationship: string | null;
  sss_number: string | null;
  philhealth_number: string | null;
  pagibig_number: string | null;
  tin: string | null;
  nbi_clearance_expiration_date: string | null;
  employment_type: string;
  requires_ot_punch: boolean | null;
  hire_date: string;
  regularization_date: string | null;
  end_of_contract: string | null;
  employment_status: string;
  department_id: string | null;
  position_id: string | null;
  supervisor_id: string | null;
  salary_basis: string;
  base_rate: number;
  bank_name: string | null;
  bank_account_name: string | null;
  bank_account_number: string | null;
  created_at: string;
  updated_at: string;
  departments: { name: string } | null;
  positions: { name: string; job_grade: string | null } | null;
}

interface ProjectAssignment {
  id: string;
  role: string | null;
  start_date: string;
  is_active: boolean;
  projects: { id: string; name: string; code: string } | null;
}

interface AttendanceRecord {
  id: string;
  work_date: string;
  total_hours: number | null;
  regular_hours: number | null;
  overtime_hours: number | null;
  night_diff_hours: number | null;
  status: string | null;
}

interface ClockOfficeLocation {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  radius_meters: number;
}

const CLOCK_SITE_ORDER = [
  "Addbell Main Office",
  "Techlog Center Philippines",
  "Advance Energy Cavite",
] as const;

function toUpperOrNull(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed.toUpperCase() : null;
}

function toUpperRequired(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase();
}

function toUpperInput(value: string): string {
  return value;
}

function toUpperDisplay(value: string | null | undefined): string {
  return (value ?? "").toUpperCase();
}

function formatTypeDisplay(value: string | null | undefined): string {
  return (value ?? "").replace(/_/g, " ").toUpperCase();
}

export default function EmployeeDetailPage() {
  const params = useParams();
  const employeeId = params.id as string;
  const supabase = createClient();
  const { profile } = useProfile();
  const { canAccessSalaryInfo, canManageClockAccess } = useUserRole();

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [assignments, setAssignments] = useState<ProjectAssignment[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState({ employee: false, assignments: false, attendance: false });
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [editForm, setEditForm] = useState<Partial<Employee>>({});
  const [tab, setTab] = useState("personal");
  const confirmLeave = useUnsavedGuard(
    editing && !saving && JSON.stringify(editForm) !== JSON.stringify(employee),
    "employee changes"
  );

  const [clockOffices, setClockOffices] = useState<ClockOfficeLocation[]>([]);
  const [clockSelectedIds, setClockSelectedIds] = useState<string[]>([]);
  const [clockAllowAnywhere, setClockAllowAnywhere] = useState(false);
  const [clockRequiresOtPunch, setClockRequiresOtPunch] = useState(false);
  const [clockLoading, setClockLoading] = useState(false);
  const [clockLoaded, setClockLoaded] = useState(false);
  const [clockSaving, setClockSaving] = useState(false);
  const [portalPasswordInput, setPortalPasswordInput] = useState("");
  const [portalSaving, setPortalSaving] = useState(false);
  const [portalTempPassword, setPortalTempPassword] = useState<string | null>(null);

  function setEditUpperField<K extends keyof Employee>(key: K, value: string) {
    setEditForm((prev) => ({ ...prev, [key]: toUpperInput(value) }));
  }

  useEffect(() => {
    if (!employeeId) return;
    fetchData();
  }, [employeeId]);

  const fetchData = async () => {
    // Try again on one tab must not unmount the page and lose the open tab.
    if (employee?.id !== employeeId) setLoading(true);
    setLoadFailed({ employee: false, assignments: false, attendance: false });
    const [empRes, assignRes, attendRes] = await Promise.all([
      supabase
        .from("employees")
        .select("*, departments:department_id ( name ), positions:position_id ( name, job_grade )")
        .eq("id", employeeId)
        .single(),
      supabase
        .from("project_assignments")
        .select("id, role, start_date, is_active, projects:project_id ( id, name, code )")
        .eq("employee_id", employeeId)
        .order("start_date", { ascending: false }),
      supabase
        .from("attendance_records")
        .select("id, work_date, total_hours, regular_hours, overtime_hours, night_diff_hours, status")
        .eq("employee_id", employeeId)
        .order("work_date", { ascending: false })
        .limit(30),
    ]);
    if (!empRes.error && empRes.data) {
      const row = empRes.data as unknown as Employee;
      setEmployee(row);
      setClockRequiresOtPunch(row.requires_ot_punch === true);
    }
    setLoadFailed({
      // PGRST116: no such row, which really is "not found".
      employee: Boolean(empRes.error && empRes.error.code !== "PGRST116"),
      assignments: Boolean(assignRes.error),
      attendance: Boolean(attendRes.error),
    });
    setAssignments((assignRes.data as unknown as ProjectAssignment[]) ?? []);
    setAttendance((attendRes.data as unknown as AttendanceRecord[]) ?? []);
    setLoading(false);
  };

  const startEdit = () => {
    if (!employee) return;
    setEditForm({ ...employee });
    setEditing(true);
  };

  const handleSave = async () => {
    if (!employee) return;
    setSaving(true);
    const firstName = toUpperRequired(editForm.first_name);
    if (!firstName || !toUpperRequired(editForm.last_name)) {
      toast.error("First name and last name can't be blank.");
      setTab("personal");
      setSaving(false);
      return;
    }
    const middleName = toUpperOrNull(editForm.middle_name);
    const lastName = toUpperRequired(editForm.last_name);
    const suffix = toUpperOrNull(editForm.suffix);
    const mobile = toUpperOrNull(editForm.mobile);
    const email = toUpperOrNull(editForm.email);
    const address = toUpperOrNull(editForm.address);
    const contactPerson = toUpperOrNull(editForm.contact_person);
    const contactPersonRelationship = toUpperOrNull(editForm.contact_person_relationship);
    const sssNumber = toUpperOrNull(editForm.sss_number);
    const philhealthNumber = toUpperOrNull(editForm.philhealth_number);
    const pagibigNumber = toUpperOrNull(editForm.pagibig_number);
    const tin = toUpperOrNull(editForm.tin);
    const bankName = toUpperOrNull(editForm.bank_name);
    const bankAccountName = toUpperOrNull(editForm.bank_account_name);
    const bankAccountNumber = toUpperOrNull(editForm.bank_account_number);

    const updatePayload: Record<string, unknown> = {
      first_name: firstName,
      middle_name: middleName,
      last_name: lastName,
      suffix,
      date_of_birth: editForm.date_of_birth || null,
      sex: editForm.sex || null,
      civil_status: editForm.civil_status || null,
      mobile,
      email,
      address,
      contact_person: contactPerson,
      contact_person_relationship: contactPersonRelationship,
      sss_number: sssNumber,
      philhealth_number: philhealthNumber,
      pagibig_number: pagibigNumber,
      tin,
      nbi_clearance_expiration_date: editForm.nbi_clearance_expiration_date || null,
      employment_type: editForm.employment_type,
      employment_status: editForm.employment_status,
      hire_date: editForm.hire_date || employee.hire_date,
      bank_name: bankName,
      bank_account_name: bankAccountName,
      bank_account_number: bankAccountNumber,
      regularization_date: editForm.regularization_date || null,
      end_of_contract: editForm.end_of_contract || null,
    };

    if (canAccessSalaryInfo) {
      updatePayload.salary_basis = editForm.salary_basis;
      updatePayload.base_rate = editForm.base_rate;
    }

    const { error } = await supabase
      .from("employees")
      .update(updatePayload as never)
      .eq("id", employee.id);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Employee updated.");
      setEditing(false);
      fetchData();
    }
    setSaving(false);
  };

  const canEdit =
    profile?.role === "admin" ||
    profile?.role === "upper_management" ||
    profile?.role === "hr" ||
    profile?.role === "operations_manager";

  const loadClockSites = useCallback(async () => {
    if (!employeeId || !canManageClockAccess) return;
    setClockLoading(true);
    setClockLoaded(false);
    try {
      const res = await fetch(
        `/api/hr/employee-location-assignments?employee_id=${encodeURIComponent(employeeId)}`
      );
      const json = (await res.json().catch(() => ({}))) as {
        office_locations?: ClockOfficeLocation[];
        assigned_location_ids?: string[];
        allow_clock_anywhere?: boolean;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Failed to load");
      }
      setClockOffices(json.office_locations ?? []);
      setClockSelectedIds(json.assigned_location_ids ?? []);
      setClockAllowAnywhere(!!json.allow_clock_anywhere);
      setClockLoaded(true);
    } catch {
      toast.error("Could not load bundy clock sites.");
    } finally {
      setClockLoading(false);
    }
  }, [employeeId, canManageClockAccess]);

  useEffect(() => {
    loadClockSites();
  }, [loadClockSites]);

  const toggleClockSite = (locationId: string) => {
    setClockSelectedIds((prev) =>
      prev.includes(locationId)
        ? prev.filter((id) => id !== locationId)
        : [...prev, locationId]
    );
  };

  const saveClockSites = async () => {
    if (!employeeId) return;
    setClockSaving(true);
    try {
      const res = await fetch("/api/hr/employee-location-assignments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employee_id: employeeId,
          location_ids: clockSelectedIds,
          allow_clock_anywhere: clockAllowAnywhere,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(json.error || "Could not save sites.");
        return;
      }

      const { error: otSettingError } = await supabase
        .from("employees")
        .update({ requires_ot_punch: clockRequiresOtPunch } as never)
        .eq("id", employeeId);
      if (otSettingError) {
        toast.error(otSettingError.message || "Could not save OT punch setting.");
        return;
      }

      toast.success("Clock access updated.");
      await loadClockSites();
      await fetchData();
    } finally {
      setClockSaving(false);
    }
  };

  const resetPortalPassword = async (useDefaultPassword: boolean) => {
    if (!employeeId) return;
    if (!useDefaultPassword && portalPasswordInput.trim().length < 4) {
      toast.error("Custom portal password must be at least 4 characters long.");
      return;
    }
    const ok = await askConfirm({
      title: `Reset ${empFullName}'s portal password?`,
      description: useDefaultPassword
        ? "Their current password stops working right away. They sign in with their company ID number until they change it."
        : "Their current password stops working right away. Give them the new one you typed.",
      confirmLabel: "Reset password",
      destructive: true,
    });
    if (!ok) return;

    setPortalSaving(true);
    try {
      const res = await fetch("/api/hr/employee-portal-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employee_id: employeeId,
          new_password: useDefaultPassword ? undefined : portalPasswordInput.trim(),
          use_default_password: useDefaultPassword,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        temporary_password?: string;
      };

      if (!res.ok) {
        toast.error(json.error || "Could not reset portal password.");
        return;
      }

      setPortalTempPassword(json.temporary_password ?? null);
      setPortalPasswordInput("");
      toast.success(
        useDefaultPassword
          ? "Employee portal password reset to company ID no."
          : "Employee portal password updated."
      );
    } catch (error) {
      console.error(error);
      toast.error("Could not reset employee portal password.");
    } finally {
      setPortalSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="animate-pulse h-8 w-48 bg-muted rounded" />
      </DashboardLayout>
    );
  }

  if (!employee) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          <Link href="/employees">
            <Button variant="ghost">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back
            </Button>
          </Link>
          {loadFailed.employee ? (
            <LoadError what="this employee" onRetry={fetchData} />
          ) : (
            <p className="text-destructive">Employee not found.</p>
          )}
        </div>
      </DashboardLayout>
    );
  }

  const empFullName = [
    employee.first_name,
    employee.middle_name,
    employee.last_name,
    employee.suffix,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <DashboardLayout>
      <div className={cn("max-w-5xl min-w-0 w-full", dbPageWrapper)}>
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Link href="/employees">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="h-4 w-4 mr-2" />
                Back
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{empFullName}</h1>
              <p className="text-muted-foreground text-sm">
                {employee.company_id_no}
                <span className="text-muted-foreground/80"> · time clock {employee.employee_code}</span>
                {" · "}
                {formatTypeDisplay(employee.employment_type)}
                {canAccessSalaryInfo && (
                  <> · {toUpperDisplay(employee.salary_basis)}</>
                )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge
              variant={employee.employment_status === "active" ? "default" : "secondary"}
              className="capitalize"
            >
              {employee.employment_status}
            </Badge>
            {canEdit && !editing && (
              <Button size="sm" onClick={startEdit}>
                <Edit className="h-4 w-4 mr-2" />
                Edit
              </Button>
            )}
            {canEdit && editing && (
              <>
                <Button size="sm" variant="outline" onClick={async () => (await confirmLeave()) && setEditing(false)}>
                  Cancel
                </Button>
                <Button size="sm" onClick={handleSave} disabled={saving}>
                  <Save className="h-4 w-4 mr-2" />
                  {saving ? "Saving..." : "Save"}
                </Button>
              </>
            )}
          </div>
        </div>

        {/* NBI Clearance warning: expired or expiring within 30 days */}
        {employee.nbi_clearance_expiration_date && (() => {
          const nbiDate = new Date(employee.nbi_clearance_expiration_date);
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          nbiDate.setHours(0, 0, 0, 0);
          const daysUntil = differenceInDays(nbiDate, today);
          const isExpired = daysUntil < 0;
          const isExpiringSoon = daysUntil >= 0 && daysUntil <= 30;
          if (!isExpired && !isExpiringSoon) return null;
          return (
            <div className="rounded-lg border border-warning/30 bg-warning/10 p-4 flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-foreground">
                  {isExpired
                    ? "NBI Clearance has expired"
                    : "NBI Clearance expiring soon"}
                </p>
                <p className="text-sm text-foreground mt-1">
                  Expiration date: {format(nbiDate, "MMM d, yyyy")}
                  {isExpired && " — please update to avoid assignment issues."}
                  {isExpiringSoon && !isExpired && ` — ${daysUntil} days remaining.`}
                </p>
              </div>
            </div>
          );
        })()}

        <Tabs value={tab} onValueChange={setTab} className="space-y-4">
          <TabsList className="w-full justify-start overflow-x-auto">
            <TabsTrigger value="personal">Personal Info</TabsTrigger>
            <TabsTrigger value="employment">Employment</TabsTrigger>
            <TabsTrigger value="government">Government IDs</TabsTrigger>
            <TabsTrigger value="bank">Bank Details</TabsTrigger>
            <TabsTrigger value="projects">Projects</TabsTrigger>
            <TabsTrigger value="attendance">Attendance</TabsTrigger>
            {canManageClockAccess && (
              <TabsTrigger value="clock-sites" className="gap-1">
                <MapPin className="h-3.5 w-3.5" />
                Clock access
              </TabsTrigger>
            )}
            {canEdit && <TabsTrigger value="portal-access">Portal Access</TabsTrigger>}
          </TabsList>

          {/* Personal Info */}
          <TabsContent value="personal">
            <Card>
              <CardHeader>
                <CardTitle>Personal Information</CardTitle>
              </CardHeader>
              <CardContent>
                {editing ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label>First Name *</Label>
                      <Input
                        value={editForm.first_name ?? ""}
                        onChange={(e) => setEditUpperField("first_name", e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Middle Name</Label>
                      <Input
                        value={editForm.middle_name ?? ""}
                        onChange={(e) => setEditUpperField("middle_name", e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Last Name *</Label>
                      <Input
                        value={editForm.last_name ?? ""}
                        onChange={(e) => setEditUpperField("last_name", e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Suffix</Label>
                      <Input
                        value={editForm.suffix ?? ""}
                        onChange={(e) => setEditUpperField("suffix", e.target.value)}
                        placeholder="Jr., Sr., III"
                      />
                    </div>
                    <div>
                      <Label>Date of Birth</Label>
                      <Input
                        type="date"
                        value={editForm.date_of_birth ?? ""}
                        onChange={(e) => setEditForm({ ...editForm, date_of_birth: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>Sex</Label>
                      <Select
                        value={editForm.sex ?? ""}
                        onValueChange={(v) => setEditForm({ ...editForm, sex: v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="male">Male</SelectItem>
                          <SelectItem value="female">Female</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Civil Status</Label>
                      <Select
                        value={editForm.civil_status ?? ""}
                        onValueChange={(v) => setEditForm({ ...editForm, civil_status: v })}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="single">Single</SelectItem>
                          <SelectItem value="married">Married</SelectItem>
                          <SelectItem value="widowed">Widowed</SelectItem>
                          <SelectItem value="separated">Separated</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Mobile</Label>
                      <Input
                        value={editForm.mobile ?? ""}
                        onChange={(e) => setEditUpperField("mobile", e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Email</Label>
                      <Input
                        type="email"
                        value={editForm.email ?? ""}
                        onChange={(e) => setEditUpperField("email", e.target.value)}
                      />
                    </div>
                    <div>
                      <Label>Contact person</Label>
                      <Input
                        value={editForm.contact_person ?? ""}
                        onChange={(e) => setEditUpperField("contact_person", e.target.value)}
                        placeholder="Name of emergency or designated contact"
                      />
                    </div>
                    <div>
                      <Label>Contact person relationship</Label>
                      <Input
                        value={editForm.contact_person_relationship ?? ""}
                        onChange={(e) => setEditUpperField("contact_person_relationship", e.target.value)}
                        placeholder="e.g. Spouse, Parent, Sibling"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <Label>Address</Label>
                      <Textarea
                        value={editForm.address ?? ""}
                        onChange={(e) => setEditUpperField("address", e.target.value)}
                        rows={2}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Name</span>
                      <p className="font-medium mt-1">{empFullName}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Date of Birth</span>
                      <p className="mt-1">
                        {employee.date_of_birth
                          ? format(new Date(employee.date_of_birth), "MMM d, yyyy")
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Sex</span>
                      <p className="mt-1 capitalize">{employee.sex || "—"}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Civil Status</span>
                      <p className="mt-1 capitalize">{employee.civil_status || "—"}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Mobile</span>
                      <p className="mt-1">{employee.mobile || "—"}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Email</span>
                      <p className="mt-1">{employee.email || "—"}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Contact person</span>
                      <p className="mt-1">{employee.contact_person ? toUpperDisplay(employee.contact_person) : "—"}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Relationship</span>
                      <p className="mt-1">{employee.contact_person_relationship ? toUpperDisplay(employee.contact_person_relationship) : "—"}</p>
                    </div>
                    <div className="md:col-span-2">
                      <span className="text-muted-foreground text-xs uppercase">Address</span>
                      <p className="mt-1">{employee.address ? toUpperDisplay(employee.address) : "—"}</p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Employment */}
          <TabsContent value="employment">
            <Card>
              <CardHeader>
                <CardTitle>Employment Details</CardTitle>
              </CardHeader>
              <CardContent>
                {editing ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label>Employment Type</Label>
                      <Select
                        value={editForm.employment_type ?? employee.employment_type}
                        onValueChange={(v) => setEditForm({ ...editForm, employment_type: v })}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="regular">Regular</SelectItem>
                          <SelectItem value="probationary">Probationary</SelectItem>
                          <SelectItem value="contractual">Contractual</SelectItem>
                          <SelectItem value="project_based">Project based</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Status</Label>
                      <Select
                        value={editForm.employment_status ?? employee.employment_status}
                        onValueChange={(v) => setEditForm({ ...editForm, employment_status: v })}
                      >
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="inactive">Inactive</SelectItem>
                          <SelectItem value="on_leave">On Leave</SelectItem>
                          <SelectItem value="terminated">Terminated</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Hire Date</Label>
                      <Input
                        type="date"
                        value={
                          editForm.hire_date
                            ? String(editForm.hire_date).slice(0, 10)
                            : employee.hire_date
                              ? new Date(employee.hire_date).toISOString().slice(0, 10)
                              : ""
                        }
                        onChange={(e) => setEditForm({ ...editForm, hire_date: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>Regularization Date</Label>
                      <Input
                        type="date"
                        value={editForm.regularization_date ?? ""}
                        onChange={(e) =>
                          setEditForm({ ...editForm, regularization_date: e.target.value || null })
                        }
                      />
                    </div>
                    <div>
                      <Label>End of Contract</Label>
                      <Input
                        type="date"
                        value={editForm.end_of_contract ?? ""}
                        onChange={(e) =>
                          setEditForm({ ...editForm, end_of_contract: e.target.value || null })
                        }
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Company ID no.</span>
                      <p className="font-medium mt-1 font-mono">{employee.company_id_no}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Time clock / biometric ID</span>
                      <p className="font-medium mt-1 font-mono">{employee.employee_code}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Employment Type</span>
                      <p className="mt-1 uppercase">{formatTypeDisplay(employee.employment_type)}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Hire Date</span>
                      <p className="mt-1">{format(new Date(employee.hire_date), "MMM d, yyyy")}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Regularization Date</span>
                      <p className="mt-1">
                        {employee.regularization_date
                          ? format(new Date(employee.regularization_date), "MMM d, yyyy")
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">End of Contract</span>
                      <p className="mt-1">
                        {employee.end_of_contract
                          ? format(new Date(employee.end_of_contract), "MMM d, yyyy")
                          : "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Status</span>
                      <p className="mt-1">
                        <Badge
                          variant={employee.employment_status === "active" ? "default" : "secondary"}
                          className="capitalize"
                        >
                          {employee.employment_status}
                        </Badge>
                      </p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Department</span>
                      <p className="mt-1">{employee.departments?.name ? toUpperDisplay(employee.departments.name) : "—"}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground text-xs uppercase">Position</span>
                      <p className="mt-1">{employee.positions?.name ? toUpperDisplay(employee.positions.name) : "—"}</p>
                    </div>
                    {canAccessSalaryInfo && (
                      <>
                        <div>
                          <span className="text-muted-foreground text-xs uppercase">Salary Basis</span>
                          <p className="mt-1 uppercase">{toUpperDisplay(employee.salary_basis)}</p>
                        </div>
                        <div>
                          <span className="text-muted-foreground text-xs uppercase">Base Rate</span>
                          <p className="mt-1 font-medium">
                            ₱{Number(employee.base_rate).toLocaleString()}
                          </p>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Government IDs */}
          <TabsContent value="government">
            <Card>
              <CardHeader>
                <CardTitle>Government IDs</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground text-xs uppercase">SSS Number</span>
                    {editing ? (
                      <Input
                        className="mt-1"
                        value={editForm.sss_number ?? ""}
                        onChange={(e) => setEditUpperField("sss_number", e.target.value)}
                      />
                    ) : (
                      <p className="mt-1">{employee.sss_number || "—"}</p>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground text-xs uppercase">PhilHealth Number</span>
                    {editing ? (
                      <Input
                        className="mt-1"
                        value={editForm.philhealth_number ?? ""}
                        onChange={(e) => setEditUpperField("philhealth_number", e.target.value)}
                      />
                    ) : (
                      <p className="mt-1">{employee.philhealth_number || "—"}</p>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground text-xs uppercase">Pag-IBIG Number</span>
                    {editing ? (
                      <Input
                        className="mt-1"
                        value={editForm.pagibig_number ?? ""}
                        onChange={(e) => setEditUpperField("pagibig_number", e.target.value)}
                      />
                    ) : (
                      <p className="mt-1">{employee.pagibig_number || "—"}</p>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground text-xs uppercase">TIN</span>
                    {editing ? (
                      <Input
                        className="mt-1"
                        value={editForm.tin ?? ""}
                        onChange={(e) => setEditUpperField("tin", e.target.value)}
                      />
                    ) : (
                      <p className="mt-1">{employee.tin || "—"}</p>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground text-xs uppercase">NBI Clearance (expiration date)</span>
                    {editing ? (
                      <Input
                        type="date"
                        className="mt-1 max-w-xs"
                        value={editForm.nbi_clearance_expiration_date ?? ""}
                        onChange={(e) =>
                          setEditForm({ ...editForm, nbi_clearance_expiration_date: e.target.value || null })
                        }
                      />
                    ) : (
                      <p className="mt-1">
                        {employee.nbi_clearance_expiration_date
                          ? format(new Date(employee.nbi_clearance_expiration_date), "MMM d, yyyy")
                          : "—"}
                      </p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Bank Details */}
          <TabsContent value="bank">
            <Card>
              <CardHeader>
                <CardTitle>Bank Details</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground text-xs uppercase">Bank Name</span>
                    {editing ? (
                      <Input
                        className="mt-1"
                        value={editForm.bank_name ?? ""}
                        onChange={(e) => setEditUpperField("bank_name", e.target.value)}
                      />
                    ) : (
                      <p className="mt-1">{employee.bank_name ? toUpperDisplay(employee.bank_name) : "—"}</p>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground text-xs uppercase">Account Name</span>
                    {editing ? (
                      <Input
                        className="mt-1"
                        value={editForm.bank_account_name ?? ""}
                        onChange={(e) => setEditUpperField("bank_account_name", e.target.value)}
                      />
                    ) : (
                      <p className="mt-1">{employee.bank_account_name ? toUpperDisplay(employee.bank_account_name) : "—"}</p>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground text-xs uppercase">Account Number</span>
                    {editing ? (
                      <Input
                        className="mt-1"
                        value={editForm.bank_account_number ?? ""}
                        onChange={(e) => setEditUpperField("bank_account_number", e.target.value)}
                      />
                    ) : (
                      <p className="mt-1">{employee.bank_account_number ? toUpperDisplay(employee.bank_account_number) : "—"}</p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Projects */}
          <TabsContent value="projects">
            <Card>
              <CardHeader>
                <CardTitle>Project Assignments</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <DbMobileBlock className="p-4">
                  {assignments.length === 0 ? (
                    <p className="text-center text-muted-foreground py-6 text-sm">
                      {loadFailed.assignments ? <LoadError what="the project assignments" onRetry={fetchData} className="py-2" /> : "No project assignments"}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {assignments.map((a) => (
                        <div
                          key={a.id}
                          className="rounded-lg border border-border/80 bg-card p-3"
                        >
                          {a.projects ? (
                            <Link
                              href={`/projects/${a.projects.id}`}
                              className="text-sm font-medium text-primary hover:underline"
                            >
                              {a.projects.code} — {a.projects.name}
                            </Link>
                          ) : (
                            <p className="text-sm font-medium">—</p>
                          )}
                          <div className="mt-2 space-y-1">
                            <DashboardMobileField label="Role" value={a.role || "—"} />
                            <DashboardMobileField
                              label="Start"
                              value={format(new Date(a.start_date), "MMM d, yyyy")}
                            />
                            <DashboardMobileField
                              label="Status"
                              value={a.is_active ? "Active" : "Inactive"}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </DbMobileBlock>
                <DbDesktopBlock>
                <div className="w-full max-w-full overflow-x-auto">
                <Table className="w-full min-w-[640px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Project</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Start Date</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assignments.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-muted-foreground py-6">
                          {loadFailed.assignments ? <LoadError what="the project assignments" onRetry={fetchData} className="py-2" /> : "No project assignments"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      assignments.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell>
                            {a.projects ? (
                              <Link
                                href={`/projects/${a.projects.id}`}
                                className="text-primary hover:underline"
                              >
                                {a.projects.code} — {a.projects.name}
                              </Link>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                          <TableCell>{a.role || "—"}</TableCell>
                          <TableCell>{format(new Date(a.start_date), "MMM d, yyyy")}</TableCell>
                          <TableCell>
                            <Badge variant={a.is_active ? "default" : "secondary"}>
                              {a.is_active ? "Active" : "Inactive"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
                </div>
                </DbDesktopBlock>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Bundy GPS: allowed office_locations */}
          {canManageClockAccess && (
            <TabsContent value="clock-sites">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <CardTitle>Clock access</CardTitle>
                      <p className="text-sm text-muted-foreground font-normal mt-1">
                        Select where this employee can clock in or out, or enable clock anywhere
                        for mobile/on-the-go assignments.
                      </p>
                    </div>
                    <Badge variant="outline" className="shrink-0">
                      {clockSelectedIds.length} selected
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {clockLoading ? (
                    <p className="text-sm text-muted-foreground">Loading locations...</p>
                  ) : !clockLoaded ? (
                    <div role="alert" className="flex flex-wrap items-center gap-3">
                      <p className="text-sm text-destructive">Couldn&apos;t load the clock-in sites.</p>
                      <Button type="button" variant="outline" size="sm" onClick={() => void loadClockSites()}>
                        Try again
                      </Button>
                    </div>
                  ) : clockOffices.length === 0 ? (
                    <p className="text-sm text-destructive">Clock locations are not set up yet.</p>
                  ) : (
                    <>
                      <label className="flex items-start gap-3 rounded-lg border bg-background p-3">
                        <Checkbox
                          checked={clockAllowAnywhere}
                          onCheckedChange={(checked) =>
                            setClockAllowAnywhere(Boolean(checked))
                          }
                          className="mt-0.5"
                        />
                        <div className="space-y-0.5 min-w-0">
                          <p className="font-medium text-sm">Allow clock anywhere</p>
                          <p className="text-xs text-muted-foreground">
                            Employee can clock in/out from any location. GPS coordinates are still
                            recorded for audit.
                          </p>
                        </div>
                      </label>
                      <label className="flex items-start gap-3 rounded-lg border bg-background p-3">
                        <Checkbox
                          checked={clockRequiresOtPunch}
                          onCheckedChange={(checked) =>
                            setClockRequiresOtPunch(Boolean(checked))
                          }
                          className="mt-0.5"
                        />
                        <div className="space-y-0.5 min-w-0">
                          <p className="font-medium text-sm">Link OT to Bundy pair</p>
                          <p className="text-xs text-muted-foreground">
                            Requires a completed clock pair when filing OT.
                          </p>
                        </div>
                      </label>
                      <div className="rounded-xl border bg-muted/20 p-3 space-y-2">
                        {[...clockOffices]
                          .sort(
                            (a, b) =>
                              CLOCK_SITE_ORDER.indexOf(
                                a.name as (typeof CLOCK_SITE_ORDER)[number]
                              ) -
                              CLOCK_SITE_ORDER.indexOf(
                                b.name as (typeof CLOCK_SITE_ORDER)[number]
                              )
                          )
                          .map((loc) => {
                            const checked = clockSelectedIds.includes(loc.id);
                            return (
                              <label
                                key={loc.id}
                                className={cn(
                                  "flex items-start gap-3 rounded-lg border bg-background p-3 transition-colors cursor-pointer",
                                  checked
                                    ? "border-primary bg-primary/5 shadow-sm"
                                    : "hover:bg-muted/40"
                                )}
                              >
                                <Checkbox
                                  checked={checked}
                                  onCheckedChange={() => toggleClockSite(loc.id)}
                                  disabled={clockAllowAnywhere}
                                  className="mt-0.5"
                                />
                                <div className="space-y-0.5 min-w-0">
                                  <p className="font-medium text-sm">{loc.name}</p>
                                  {loc.address ? (
                                    <p className="text-xs text-muted-foreground">{loc.address}</p>
                                  ) : null}
                                  <p className="text-xs text-muted-foreground font-mono">
                                    {Number(loc.latitude).toFixed(6)},{" "}
                                    {Number(loc.longitude).toFixed(6)} · {loc.radius_meters}m radius
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                      </div>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          onClick={saveClockSites}
                          disabled={clockSaving}
                        >
                          {clockSaving ? "Saving..." : "Save access"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={loadClockSites}
                          disabled={clockLoading || clockSaving}
                        >
                          Reload
                        </Button>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {canEdit && (
            <TabsContent value="portal-access">
              <Card>
                <CardHeader>
                  <CardTitle>Employee Portal Access</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-lg border bg-muted/20 p-4 text-sm">
                    <p className="font-medium">Portal login identifier</p>
                    <p className="mt-1 font-mono">{employee.employee_code}</p>
                    <p className="mt-3 text-muted-foreground">
                      Employees can change their own password inside the employee portal. If they
                      forget it, HR can reset it here.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="custom-portal-password">Set custom temporary password</Label>
                    <Input
                      id="custom-portal-password"
                      type="text"
                      value={portalPasswordInput}
                      onChange={(e) => setPortalPasswordInput(e.target.value)}
                      placeholder="Enter a temporary portal password"
                      disabled={portalSaving}
                    />
                    <p className="text-xs text-muted-foreground">
                      Enter at least 4 characters, then click Set Custom Password. Share the
                      temporary password with the employee.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => resetPortalPassword(true)}
                      disabled={portalSaving}
                    >
                      {portalSaving ? "Saving..." : "Reset to Company ID No."}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => resetPortalPassword(false)}
                      disabled={portalSaving}
                    >
                      {portalSaving ? "Saving..." : "Set Custom Password"}
                    </Button>
                  </div>

                  {portalTempPassword && (
                    <div className="rounded-lg border border-success/30 bg-success/10 p-4">
                      <p className="text-sm font-medium text-success">
                        Temporary employee portal password
                      </p>
                      <p className="mt-2 font-mono text-success">{portalTempPassword}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {/* Attendance */}
          <TabsContent value="attendance">
            <Card>
              <CardHeader>
                <CardTitle>Recent Attendance (last 30 records)</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <DbMobileBlock className="p-4">
                  {attendance.length === 0 ? (
                    <p className="text-center text-muted-foreground py-6 text-sm">
                      {loadFailed.attendance ? <LoadError what="the attendance records" onRetry={fetchData} className="py-2" /> : "No attendance records"}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {attendance.map((a) => (
                        <div
                          key={a.id}
                          className="rounded-lg border border-border/80 bg-card p-3"
                        >
                          <p className="text-sm font-semibold">
                            {format(new Date(a.work_date), "MMM d, yyyy")}
                          </p>
                          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                            <span className="text-muted-foreground">Regular</span>
                            <span className="text-right tabular-nums font-medium">
                              {a.regular_hours != null ? Number(a.regular_hours).toFixed(2) : "—"}
                            </span>
                            <span className="text-muted-foreground">OT</span>
                            <span className="text-right tabular-nums font-medium">
                              {a.overtime_hours != null ? Number(a.overtime_hours).toFixed(2) : "—"}
                            </span>
                            <span className="text-muted-foreground">Night diff</span>
                            <span className="text-right tabular-nums font-medium">
                              {a.night_diff_hours != null ? Number(a.night_diff_hours).toFixed(2) : "—"}
                            </span>
                            <span className="text-muted-foreground">Total</span>
                            <span className="text-right tabular-nums font-semibold">
                              {a.total_hours != null ? Number(a.total_hours).toFixed(2) : "—"}
                            </span>
                          </div>
                          <Badge variant="outline" className="mt-2 capitalize text-xs">
                            {a.status || "—"}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </DbMobileBlock>
                <DbDesktopBlock>
                <div className="w-full max-w-full overflow-x-auto">
                <Table className="w-full min-w-[640px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Regular</TableHead>
                      <TableHead className="text-right">OT</TableHead>
                      <TableHead className="text-right">Night Diff</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {attendance.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center text-muted-foreground py-6">
                          {loadFailed.attendance ? <LoadError what="the attendance records" onRetry={fetchData} className="py-2" /> : "No attendance records"}
                        </TableCell>
                      </TableRow>
                    ) : (
                      attendance.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell>
                            {format(new Date(a.work_date), "MMM d, yyyy")}
                          </TableCell>
                          <TableCell className="text-right">
                            {a.regular_hours != null ? Number(a.regular_hours).toFixed(2) : "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            {a.overtime_hours != null ? Number(a.overtime_hours).toFixed(2) : "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            {a.night_diff_hours != null ? Number(a.night_diff_hours).toFixed(2) : "—"}
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            {a.total_hours != null ? Number(a.total_hours).toFixed(2) : "—"}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="capitalize text-xs">
                              {a.status || "—"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
                </div>
                </DbDesktopBlock>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
