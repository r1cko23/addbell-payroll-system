"use client";

import { LoadError } from "@/components/ui/load-error";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { useEffect, useMemo, useRef, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { format } from "date-fns";
import { createClient } from "@/lib/supabase/client";
import { DashboardLayout } from "@/components/DashboardLayout";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useUserRole } from "@/lib/hooks/useUserRole";
import { usePermissions } from "@/lib/hooks/usePermissions";
import { useCurrentUser } from "@/lib/hooks/useCurrentUser";
import { useSessionQuery } from "@/lib/hooks/useSessionQuery";
import { bustCache } from "@/lib/cache-client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { H1, BodySmall, Caption, PageSubtitle } from "@/components/ui/typography";
import { HStack, VStack } from "@/components/ui/stack";
import { CardSection } from "@/components/ui/card-section";
import { Icon, IconSizes } from "@/components/ui/phosphor-icon";
import { cn } from "@/lib/utils";
import { DbDesktopBlock, DbMobileBlock } from "@/components/dashboard/DashboardViewport";
import { DashboardMobileField } from "@/components/dashboard/DashboardMobileField";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { dbHeaderActions, dbHeaderButton, dbDialogContent, dbDialogFooter, dbPageWrapper, dbTableShell } from "@/lib/dashboard-ui";
import { EmployeeFormSection } from "@/components/employees/EmployeeFormSection";
import { DashboardTablePagination, paginateItems } from "@/components/dashboard/DashboardTablePagination";

interface Employee {
  id: string;
  company_id: string | null;
  /** Official company personnel ID (e.g. AX-10001). Shown in HR UI and reports. */
  company_id_no: string;
  /** Digits only; matches ZKTeco user PIN and biometric webhook. */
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
  sss_number: string | null;
  philhealth_number: string | null;
  pagibig_number: string | null;
  tin: string | null;
  nbi_clearance_expiration_date: string | null;
  employment_type: string;
  hire_date: string;
  shift_start_time: string | null;
  shift_end_time: string | null;
  requires_ot_punch: boolean | null;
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
  /** Retained for historical records; no longer used in approval routing UI. */
  overtime_group_id?: string | null;
  departments: { name: string } | null;
  positions: { name: string; job_grade: string | null } | null;
}

interface Department {
  id: string;
  name: string;
}

interface Position {
  id: string;
  name: string;
  job_grade: string | null;
}

interface OvertimeGroup {
  id: string;
  name: string;
}

interface ModalClockOffice {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  radius_meters: number;
}

const MODAL_CLOCK_SITE_ORDER = [
  "Addbell Main Office",
  "Techlog Center Philippines",
  "Advance Energy Cavite",
] as const;

function fullName(emp: Employee): string {
  return [emp.first_name, emp.middle_name, emp.last_name, emp.suffix].filter(Boolean).join(" ");
}

const emptyForm = {
  company_id_no: "",
  employee_code: "",
  first_name: "",
  middle_name: "",
  last_name: "",
  suffix: "",
  date_of_birth: "",
  sex: "",
  civil_status: "",
  mobile: "",
  email: "",
  address: "",
  contact_person: "",
  sss_number: "",
  philhealth_number: "",
  pagibig_number: "",
  tin: "",
  nbi_clearance_expiration_date: "",
  employment_type: "regular",
  hire_date: "",
  shift_start_time: "",
  shift_end_time: "",
  requires_ot_punch: false,
  regularization_date: "",
  end_of_contract: "",
  employment_status: "active",
  department_id: "",
  position_id: "",
  salary_basis: "monthly",
  base_rate: "",
  bank_name: "",
  bank_account_name: "",
  bank_account_number: "",
  overtime_group_id: "",
};

function toUpperOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed.toUpperCase() : null;
}

function toUpperRequired(value: string): string {
  return value.trim().toUpperCase();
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

type EmployeesPageCachePayload = {
  employees: Employee[];
  departments: Department[];
  positions: Position[];
  overtimeGroups: OvertimeGroup[];
};

export default function EmployeesPage() {
  const supabase = createClient();
  const router = useRouter();
  const { user } = useCurrentUser();
  const {
    role,
    isAdmin,
    isManagement,
    isHR,
    canAccessSalaryInfo,
    canManageClockAccess,
    loading: roleLoading,
  } = useUserRole();
  const { canRead, canCreate, loading: permissionsLoading } = usePermissions();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [overtimeGroups, setOvertimeGroups] = useState<OvertimeGroup[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [searchTerm, statusFilter]);
  const [showModal, setShowModal] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [formData, setFormData] = useState({ ...emptyForm });
  const [submitting, setSubmitting] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [generatingPDF, setGeneratingPDF] = useState(false);

  const canAssignClockSites = canManageClockAccess;
  const modalFormKey = editingEmployee?.id ?? "new";
  const canReadEmployees = canRead("employees");
  const employeesCacheKey = user?.id ? `employees:${user.id}` : null;

  const {
    data: employeesCacheData,
    loading: employeesQueryLoading,
    error: employeesCacheError,
    refresh: refreshEmployeesCache,
  } = useSessionQuery<EmployeesPageCachePayload>(
    employeesCacheKey,
    "/api/employees/list",
    {
      enabled:
        Boolean(employeesCacheKey) && !permissionsLoading && canReadEmployees,
    }
  );

  const loading = employeesQueryLoading && !employeesCacheData;

  const [modalClockOffices, setModalClockOffices] = useState<ModalClockOffice[]>([]);
  const [modalClockSelectedIds, setModalClockSelectedIds] = useState<string[]>([]);
  const [modalAllowClockAnywhere, setModalAllowClockAnywhere] = useState(false);
  const [modalClockLoading, setModalClockLoading] = useState(false);
  // Sites are saved only when they loaded for the person in this form; saving blanks would erase them.
  const [modalClockLoaded, setModalClockLoaded] = useState(false);
  const modalClockRequest = useRef(0);

  function setUpperField<K extends keyof typeof formData>(key: K, value: string) {
    setFormData((prev) => ({ ...prev, [key]: toUpperInput(value) }));
  }

  async function loadModalClockSites(employeeId: string | null) {
    const request = ++modalClockRequest.current;
    setModalClockLoaded(false);
    if (!canAssignClockSites) return;
    setModalClockLoading(true);
    try {
      const url = employeeId
        ? `/api/hr/employee-location-assignments?employee_id=${encodeURIComponent(employeeId)}`
        : "/api/hr/employee-location-assignments";
      const res = await fetch(url);
      const json = (await res.json().catch(() => ({}))) as {
        office_locations?: ModalClockOffice[];
        assigned_location_ids?: string[];
        allow_clock_anywhere?: boolean;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Failed to load clock sites");
      }
      if (request !== modalClockRequest.current) return;
      setModalClockOffices(json.office_locations ?? []);
      setModalClockSelectedIds(json.assigned_location_ids ?? []);
      setModalAllowClockAnywhere(!!json.allow_clock_anywhere);
      setModalClockLoaded(true);
    } catch (e: unknown) {
      if (request !== modalClockRequest.current) return;
      console.error(e);
      toast.error("Could not load bundy clock sites for this form.");
      setModalClockOffices([]);
      setModalClockSelectedIds([]);
      setModalAllowClockAnywhere(false);
    } finally {
      if (request === modalClockRequest.current) setModalClockLoading(false);
    }
  }

  function toggleModalClockSite(locationId: string) {
    setModalClockSelectedIds((prev) =>
      prev.includes(locationId)
        ? prev.filter((id) => id !== locationId)
        : [...prev, locationId]
    );
  }

  useEffect(() => {
    if (permissionsLoading) return;
    if (!canReadEmployees) {
      router.replace("/");
    }
  }, [canReadEmployees, permissionsLoading, router]);

  useEffect(() => {
    if (!employeesCacheData) return;
    setEmployees(employeesCacheData.employees);
    setDepartments(employeesCacheData.departments);
    setPositions(employeesCacheData.positions);
    setOvertimeGroups(employeesCacheData.overtimeGroups);
  }, [employeesCacheData]);

  async function reloadEmployees() {
    await bustCache();
    await refreshEmployeesCache({ force: true });
  }

  const overtimeGroupNameById = useMemo(() => {
    const map: Record<string, string> = {};
    overtimeGroups.forEach((group) => {
      map[group.id] = group.name;
    });
    return map;
  }, [overtimeGroups]);

  if (!permissionsLoading && !canReadEmployees) {
    return (
      <DashboardLayout>
        <VStack gap="4" className="w-full"><BodySmall>Redirecting…</BodySmall></VStack>
      </DashboardLayout>
    );
  }

  async function openAddModal() {
    setEditingEmployee(null);
    setFormData({ ...emptyForm });
    setModalAllowClockAnywhere(false);
    setShowModal(true);
    void loadModalClockSites(null);
    try {
      const { data, error } = await supabase.from("employees").select("employee_code");
      if (error) throw error;
      const max = Math.max(
        0,
        ...(data ?? [])
          .map((e) => parseInt(String(e.employee_code), 10))
          .filter((n) => !Number.isNaN(n))
      );
      setFormData((prev) => ({ ...prev, employee_code: String(max + 1) }));
    } catch {
      // Leave it blank: a guess could repeat someone else's number.
      toast.error("Couldn't suggest the next biometric ID. Type it in.");
    }
  }

  function populateFormFromEmployee(employee: Employee) {
    setFormData({
      company_id_no: employee.company_id_no,
      employee_code: employee.employee_code,
      first_name: employee.first_name,
      middle_name: employee.middle_name || "",
      last_name: employee.last_name,
      suffix: employee.suffix || "",
      date_of_birth: employee.date_of_birth
        ? new Date(employee.date_of_birth).toISOString().slice(0, 10)
        : "",
      sex: employee.sex || "",
      civil_status: employee.civil_status || "",
      mobile: employee.mobile || "",
      email: employee.email || "",
      address: employee.address || "",
      contact_person: employee.contact_person || "",
      sss_number: employee.sss_number || "",
      philhealth_number: employee.philhealth_number || "",
      pagibig_number: employee.pagibig_number || "",
      tin: employee.tin || "",
      nbi_clearance_expiration_date: employee.nbi_clearance_expiration_date
        ? new Date(employee.nbi_clearance_expiration_date).toISOString().slice(0, 10)
        : "",
      employment_type: employee.employment_type,
      hire_date: employee.hire_date
        ? new Date(employee.hire_date).toISOString().slice(0, 10)
        : "",
      shift_start_time: employee.shift_start_time
        ? String(employee.shift_start_time).slice(0, 5)
        : "",
      shift_end_time: employee.shift_end_time
        ? String(employee.shift_end_time).slice(0, 5)
        : "",
      requires_ot_punch: employee.requires_ot_punch === true,
      regularization_date: employee.regularization_date
        ? new Date(employee.regularization_date).toISOString().slice(0, 10)
        : "",
      end_of_contract: employee.end_of_contract
        ? new Date(employee.end_of_contract).toISOString().slice(0, 10)
        : "",
      employment_status: employee.employment_status,
      department_id: employee.department_id || "",
      position_id: employee.position_id || "",
      salary_basis: employee.salary_basis,
      base_rate: String(employee.base_rate || ""),
      bank_name: employee.bank_name || "",
      bank_account_name: employee.bank_account_name || "",
      bank_account_number: employee.bank_account_number || "",
      overtime_group_id: employee.overtime_group_id || "",
    });
  }

  async function openEditModal(employee: Employee) {
    setEditingEmployee(employee);
    setModalAllowClockAnywhere(false);
    setShowModal(true);
    setModalLoading(true);

    try {
      const { data, error } = await supabase
        .from("employees")
        .select("*")
        .eq("id", employee.id)
        .single();

      if (error || !data) {
        throw error ?? new Error("Employee not found");
      }

      populateFormFromEmployee(data as Employee);
      setEditingEmployee(data as Employee);
    } catch (error) {
      console.error("Error loading employee for edit:", error);
      populateFormFromEmployee(employee);
      toast.error("Could not refresh employee details. Showing cached row data.");
    } finally {
      setModalLoading(false);
    }

    void loadModalClockSites(employee.id);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const companyIdNo = toUpperRequired(formData.company_id_no);
    if (!companyIdNo || !toUpperRequired(formData.first_name) || !toUpperRequired(formData.last_name)) {
      toast.error("Company ID, first name and last name can't be blank.");
      return;
    }
    const biometricId = formData.employee_code.trim();
    if (!/^\d+$/.test(biometricId)) {
      toast.error("Time clock / biometric ID must be digits only (e.g. 10001).");
      return;
    }
    setSubmitting(true);

    try {
      const firstName = toUpperRequired(formData.first_name);
      const middleName = toUpperOrNull(formData.middle_name);
      const lastName = toUpperRequired(formData.last_name);
      const suffix = toUpperOrNull(formData.suffix);
      const mobile = toUpperOrNull(formData.mobile);
      const email = toUpperOrNull(formData.email);
      const address = toUpperOrNull(formData.address);
      const contactPerson = toUpperOrNull(formData.contact_person);
      const sssNumber = toUpperOrNull(formData.sss_number);
      const philhealthNumber = toUpperOrNull(formData.philhealth_number);
      const pagibigNumber = toUpperOrNull(formData.pagibig_number);
      const tin = toUpperOrNull(formData.tin);
      const bankName = toUpperOrNull(formData.bank_name);
      const bankAccountName = toUpperOrNull(formData.bank_account_name);
      const bankAccountNumber = toUpperOrNull(formData.bank_account_number);

      const employeeData: Record<string, unknown> = {
        company_id_no: companyIdNo,
        employee_code: biometricId,
        first_name: firstName,
        middle_name: middleName,
        last_name: lastName,
        suffix,
        date_of_birth: formData.date_of_birth || null,
        sex: formData.sex || null,
        civil_status: formData.civil_status || null,
        mobile,
        email,
        address,
        contact_person: contactPerson,
        sss_number: sssNumber,
        philhealth_number: philhealthNumber,
        pagibig_number: pagibigNumber,
        tin,
        nbi_clearance_expiration_date: formData.nbi_clearance_expiration_date || null,
        employment_type: formData.employment_type,
        hire_date: formData.hire_date,
        shift_start_time: formData.shift_start_time || null,
        shift_end_time: formData.shift_end_time || null,
        requires_ot_punch: formData.requires_ot_punch === true,
        regularization_date: formData.regularization_date || null,
        end_of_contract: formData.end_of_contract || null,
        employment_status: formData.employment_status,
        department_id: formData.department_id || null,
        position_id: formData.position_id || null,
        bank_name: bankName,
        bank_account_name: bankAccountName,
        bank_account_number: bankAccountNumber,
        overtime_group_id: formData.overtime_group_id ? formData.overtime_group_id : null,
      };

      if (canAccessSalaryInfo) {
        employeeData.salary_basis = formData.salary_basis;
        employeeData.base_rate = formData.base_rate
          ? parseFloat(formData.base_rate)
          : 0;
      }

      let savedEmployeeId: string | null = null;

      if (editingEmployee) {
        const { error } = await supabase
          .from("employees")
          .update(employeeData as never)
          .eq("id", editingEmployee.id);
        if (error) throw error;
        savedEmployeeId = editingEmployee.id;
        toast.success("Employee updated successfully!", {
          description: `${firstName} ${lastName} · ${companyIdNo}`,
        });
      } else {
        const { data: companyData } = await supabase
          .from("companies")
          .select("id")
          .limit(1)
          .single();
        const { data: insertedRow, error } = await supabase
          .from("employees")
          .insert([
            {
              ...employeeData,
              company_id: companyData?.id,
              // Default employee portal password to company ID no.
              portal_password: companyIdNo,
            } as never,
          ])
          .select("id")
          .single();
        if (error) throw error;
        savedEmployeeId = insertedRow?.id ?? null;
        toast.success("Employee added successfully!", {
          description: `${firstName} ${lastName} · ${companyIdNo}`,
        });
      }

      if (canAssignClockSites && savedEmployeeId && !modalClockLoaded) {
        toast.warning("Clock-in sites had not loaded, so they were left as they were.");
      } else if (canAssignClockSites && savedEmployeeId) {
        const clockRes = await fetch("/api/hr/employee-location-assignments", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            employee_id: savedEmployeeId,
            location_ids: modalClockSelectedIds,
            allow_clock_anywhere: modalAllowClockAnywhere,
          }),
        });
        if (!clockRes.ok) {
          const j = (await clockRes.json().catch(() => ({}))) as { error?: string };
          toast.error(j.error || "Saved employee, but clock-in sites could not be updated.");
        }
      }

      setShowModal(false);
      await reloadEmployees();
    } catch (error: any) {
      console.error("Error saving employee:", error);
      toast.error(error.message || "Failed to save employee");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleEmployeeStatus(employee: Employee) {
    const newStatus = employee.employment_status === "active" ? "inactive" : "active";
    if (newStatus === "inactive") {
      const ok = await askConfirm({
        title: `Deactivate ${fullName(employee)}?`,
        description: "They will be left out of new payroll runs and lists of active employees. You can activate them again later.",
        confirmLabel: "Deactivate",
        destructive: true,
      });
      if (!ok) return;
    } else if (employee.employment_status !== "inactive") {
      const ok = await askConfirm({
        title: `Make ${fullName(employee)} active again?`,
        description: `Their status is ${employee.employment_status}. They will be included in new payroll runs and can be scheduled and clocked in.`,
        confirmLabel: "Make active",
        destructive: true,
      });
      if (!ok) return;
    }
    try {
      const { error } = await supabase.from("employees").update({ employment_status: newStatus } as never).eq("id", employee.id);
      if (error) throw error;
      toast.success(`Employee ${newStatus === "active" ? "activated" : "deactivated"} successfully!`, {
        description: `${fullName(employee)} · ${employee.company_id_no}`,
      });
      await reloadEmployees();
    } catch (error: any) {
      console.error("Error toggling employee status:", error);
      toast.error("Failed to update employee status");
    }
  }

  const filteredEmployees = employees
    .filter((emp) => {
      const name = fullName(emp).toLowerCase();
      const term = searchTerm.toLowerCase();
      const matchesSearch =
        name.includes(term) ||
        emp.company_id_no.toLowerCase().includes(term) ||
        emp.employee_code.toLowerCase().includes(term) ||
        (emp.email || "").toLowerCase().includes(term);
      const matchesStatus =
        statusFilter === "all" || emp.employment_status === statusFilter;
      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      const lastNameCompare = (a.last_name || "").localeCompare(
        b.last_name || "",
        undefined,
        { sensitivity: "base" }
      );
      if (lastNameCompare !== 0) return lastNameCompare;

      return fullName(a).localeCompare(fullName(b), undefined, {
        sensitivity: "base",
      });
    });

  const { pageItems: pagedEmployees, pageCount, safePage } = paginateItems(filteredEmployees, page);

  async function exportEmployeeMasterlistToPDF() {
    setGeneratingPDF(true);
    try {
      const doc = new jsPDF("landscape", "mm", "a4");
      const pageWidth = doc.internal.pageSize.getWidth();
      let yPos = 15;

      try {
        const logoResponse = await fetch("/add-bell-logo-new.png");
        if (logoResponse.ok) {
          const logoBlob = await logoResponse.blob();
          const logoDataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(logoBlob);
          });
          const logoWidth = 50;
          const logoHeight = (logoWidth * 185) / 500;
          doc.addImage(logoDataUrl, "PNG", 15, yPos, logoWidth, logoHeight);
          yPos += logoHeight + 8;
        }
      } catch { /* continue without logo */ }

      doc.setFontSize(18);
      doc.setFont("helvetica", "bold");
      doc.text("ADD-BELL TECHNICAL SERVICES, INC.", 15, yPos);
      yPos += 8;

      doc.setFontSize(14);
      doc.setFont("helvetica", "normal");
      doc.text("Employee Masterlist", 15, yPos);
      yPos += 6;

      doc.setFontSize(10);
      doc.text(`As of ${format(new Date(), "MMMM d, yyyy")}`, 15, yPos);
      yPos += 10;

      const tableData = employees.map((emp, index) => [
        (index + 1).toString(),
        emp.company_id_no,
        emp.employee_code,
        emp.last_name,
        emp.first_name,
        emp.middle_name || "",
        emp.departments?.name || "",
        emp.positions?.name || "",
        emp.employment_type,
        emp.hire_date ? format(new Date(emp.hire_date), "MM/dd/yyyy") : "",
        emp.date_of_birth ? format(new Date(emp.date_of_birth), "MM/dd/yyyy") : "",
        emp.sss_number || "",
        emp.philhealth_number || "",
        emp.pagibig_number || "",
        emp.tin || "",
        emp.employment_status,
      ]);

      const columns = [
        "#", "Company ID no.", "Time clock ID", "Last Name", "First Name", "Middle", "Department", "Position",
        "Type", "Hire Date", "Birth Date", "SSS", "PhilHealth", "Pag-IBIG", "TIN", "Status",
      ];

      const availableWidth = pageWidth - 10;
      autoTable(doc, {
        head: [columns],
        body: tableData,
        startY: yPos,
        styles: { fontSize: 5.5, cellPadding: 1.2, overflow: "linebreak", lineWidth: 0.1, textColor: [0, 0, 0] },
        headStyles: { fillColor: [34, 139, 34], textColor: 255, fontStyle: "bold", fontSize: 5.5, cellPadding: 1.2 },
        margin: { left: 5, right: 5 },
        tableWidth: availableWidth,
        showHead: "everyPage",
      });

      doc.save(`Employee_Masterlist_${format(new Date(), "yyyy-MM-dd")}.pdf`);
      toast.success("Employee masterlist exported successfully!");
    } catch (error: any) {
      console.error("Error exporting PDF:", error);
      toast.error("Failed to export employee masterlist", { description: error.message || "An error occurred" });
    } finally {
      setGeneratingPDF(false);
    }
  }

  return (
    <DashboardLayout>
      <div className={cn("w-full min-w-0", dbPageWrapper)}>
        <DashboardPageHeader
          title="Employees"
          description="Add and update employee records."
          actions={
            canCreate("employees") ? (
              <div className={dbHeaderActions}>
                <Button onClick={openAddModal} className={dbHeaderButton}>
                  <Icon name="Plus" size={IconSizes.sm} />
                  New employee
                </Button>
              </div>
            ) : undefined
          }
        />

        <div className="min-w-0 space-y-4">
          <CardSection title="Directory" description="Search and manage employees.">
            <HStack justify="between" align="end" gap="4" className="w-full flex-col sm:flex-row sm:items-end">
              <HStack gap="3" align="center" className="w-full min-w-0 flex-1 flex-col sm:flex-row sm:items-center">
                <div className="relative w-full min-w-0 flex-1 sm:max-w-md">
                  <Icon name="MagnifyingGlass" size={IconSizes.sm} className="absolute left-3 top-2.5 text-muted-foreground" />
                  <Input
                    type="search"
                    placeholder="Search name, company ID, biometric ID, or email"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <HStack gap="2" align="center" className="shrink-0">
                  <Icon name="User" size={IconSizes.sm} className="text-muted-foreground" />
                  <Badge variant="secondary" className="font-normal">
                    {employeesCacheError && !employeesCacheData ? "Not loaded" : `${filteredEmployees.length} ${filteredEmployees.length === 1 ? "employee" : "employees"}`}
                  </Badge>
                </HStack>
              </HStack>
              <HStack gap="2" align="center" className="w-full flex-wrap justify-start sm:w-auto sm:justify-end">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[130px] sm:w-[140px]"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                    <SelectItem value="terminated">Terminated</SelectItem>
                  </SelectContent>
                </Select>
                {(isManagement || role === "hr") && (
                  <Button variant="secondary" size="sm" onClick={exportEmployeeMasterlistToPDF} disabled={generatingPDF || employees.length === 0}>
                    <Icon name={generatingPDF ? "ArrowsClockwise" : "FilePdf"} size={IconSizes.sm} className={generatingPDF ? "animate-spin" : ""} />
                    {generatingPDF ? "Generating..." : "Export"}
                  </Button>
                )}
              </HStack>
            </HStack>

            {loading ? (
              <div className="flex items-center justify-center py-10">
                <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
              </div>
            ) : employeesCacheError && !employeesCacheData ? (
              <LoadError what="the employees" onRetry={() => refreshEmployeesCache({ force: true })} />
            ) : filteredEmployees.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">
                {searchTerm ? "No matching employees found." : "No employees yet."}
              </p>
            ) : (
              <>
              <DbMobileBlock>
                <div className="space-y-2">
                  {pagedEmployees.map((employee) => (
                    <div
                      key={employee.id}
                      className="rounded-lg border border-border/80 bg-card p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            href={`/employees/${employee.id}`}
                            className="text-sm font-medium text-primary hover:underline"
                          >
                            {fullName(employee)}
                          </Link>
                          {employee.email ? (
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">
                              {employee.email}
                            </p>
                          ) : null}
                        </div>
                        <Badge
                          variant="outline"
                          className={`shrink-0 text-xs capitalize ${
                            employee.employment_status === "active"
                              ? "border-primary/25 bg-primary/10 text-primary"
                              : employee.employment_status === "terminated"
                                ? "border-destructive/30 bg-destructive/10 text-destructive"
                                : "border-border bg-muted/70 text-foreground"
                          }`}
                        >
                          {employee.employment_status}
                        </Badge>
                      </div>
                      <div className="mt-2 space-y-1">
                        <DashboardMobileField
                          label="Company ID"
                          value={employee.company_id_no}
                          valueClassName="font-mono"
                        />
                        <DashboardMobileField
                          label="Time clock"
                          value={employee.employee_code || "—"}
                          valueClassName="font-mono text-muted-foreground"
                        />
                        <DashboardMobileField
                          label="Department"
                          value={
                            employee.departments?.name
                              ? toUpperDisplay(employee.departments.name)
                              : "—"
                          }
                        />
                        <DashboardMobileField
                          label="Position"
                          value={
                            employee.positions
                              ? toUpperDisplay(employee.positions.name)
                              : "—"
                          }
                        />
                        <DashboardMobileField
                          label="Type"
                          value={formatTypeDisplay(employee.employment_type)}
                        />
                      </div>
                      <HStack gap="2" justify="end" className="mt-3">
                        <Link href={`/employees/${employee.id}`}>
                          <Button size="sm" variant="outline" className="h-9 px-3">
                            <Icon name="Eye" size={IconSizes.sm} className="mr-1" />
                            View
                          </Button>
                        </Link>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditModal(employee)}
                          className="h-9 px-3"
                        >
                          <Icon name="PencilSimple" size={IconSizes.sm} className="mr-1" />
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant={
                            employee.employment_status === "active"
                              ? "destructive"
                              : "default"
                          }
                          onClick={() => toggleEmployeeStatus(employee)}
                          className="h-9 w-9 p-0"
                          aria-label={
                            employee.employment_status === "active"
                              ? "Deactivate"
                              : "Activate"
                          }
                        >
                          <Icon name="Power" size={IconSizes.sm} />
                        </Button>
                      </HStack>
                    </div>
                  ))}
                </div>
              </DbMobileBlock>
              <DbDesktopBlock className={dbTableShell}>
                <Table className="w-full min-w-[820px] 2xl:min-w-full">
                  <TableHeader>
                    <TableRow className="h-10">
                      <TableHead className="w-[120px] py-2 text-xs font-semibold">Company ID</TableHead>
                      <TableHead className="w-[78px] py-2 text-xs font-semibold">Time clock</TableHead>
                      <TableHead className="min-w-[160px] py-2 text-xs font-semibold">Employee</TableHead>
                      <TableHead className="hidden min-w-[110px] py-2 text-xs font-semibold lg:table-cell">Department</TableHead>
                      <TableHead className="min-w-[110px] py-2 text-xs font-semibold">Position</TableHead>
                      <TableHead className="hidden min-w-[110px] py-2 text-xs font-semibold 2xl:table-cell">Approval Group</TableHead>
                      <TableHead className="min-w-[90px] py-2 text-xs font-semibold">Type</TableHead>
                      <TableHead className="hidden min-w-[100px] py-2 text-xs font-semibold 2xl:table-cell">Shift</TableHead>
                      <TableHead className="w-[82px] py-2 text-xs font-semibold">Status</TableHead>
                      <TableHead className="w-[130px] py-2 text-right text-xs font-semibold">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                      {pagedEmployees.map((employee) => (
                        <TableRow key={employee.id} className="h-auto hover:bg-muted/50">
                          <TableCell className="whitespace-nowrap py-2 font-mono text-sm font-semibold">
                            {employee.company_id_no}
                          </TableCell>
                          <TableCell className="py-2 font-mono text-sm text-muted-foreground">
                            {employee.employee_code}
                          </TableCell>
                          <TableCell className="min-w-[160px] py-2">
                            <Link href={`/employees/${employee.id}`} className="hover:underline text-primary font-medium text-sm">
                              {fullName(employee)}
                            </Link>
                            {employee.email && (
                              <p className="text-xs text-muted-foreground mt-0.5">{employee.email}</p>
                            )}
                          </TableCell>
                          <TableCell className="hidden py-2 text-sm lg:table-cell">
                            {employee.departments?.name ? toUpperDisplay(employee.departments.name) : <span className="text-muted-foreground">—</span>}
                          </TableCell>
                          <TableCell className="py-2 text-sm">
                            {employee.positions ? (
                              <div>
                                <span className="break-words">{toUpperDisplay(employee.positions.name)}</span>
                                {employee.positions.job_grade && (
                                  <Badge variant="outline" className="ml-2 text-[10px]">{toUpperDisplay(employee.positions.job_grade)}</Badge>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="hidden py-2 text-sm 2xl:table-cell">
                            {(employee.overtime_group_id
                              ? overtimeGroupNameById[employee.overtime_group_id]
                              : null) || (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="py-2 text-sm uppercase">{formatTypeDisplay(employee.employment_type)}</TableCell>
                          <TableCell className="hidden py-2 text-sm 2xl:table-cell">
                            {employee.shift_start_time && employee.shift_end_time ? (
                              `${String(employee.shift_start_time).slice(0, 5)} - ${String(
                                employee.shift_end_time
                              ).slice(0, 5)}`
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="py-2">
                            <Badge
                              variant="outline"
                              className={`text-xs capitalize ${
                                employee.employment_status === "active"
                                  ? "border-primary/25 bg-primary/10 text-primary"
                                  : employee.employment_status === "terminated"
                                  ? "border-destructive/30 bg-destructive/10 text-destructive"
                                  : "border-border bg-muted/70 text-foreground"
                              }`}
                            >
                              {employee.employment_status}
                            </Badge>
                          </TableCell>
                          <TableCell className="w-[130px] py-2 text-right">
                            <HStack gap="2" justify="end" className="row-actions whitespace-nowrap">
                              <Link href={`/employees/${employee.id}`}>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 w-8 p-0"
                                  title="View employee"
                                  aria-label={`View ${fullName(employee)}`}
                                >
                                  <Icon name="Eye" size={IconSizes.sm} />
                                </Button>
                              </Link>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => openEditModal(employee)}
                                className="h-8 w-8 p-0"
                                title="Edit employee"
                                aria-label={`Edit ${fullName(employee)}`}
                              >
                                <Icon name="PencilSimple" size={IconSizes.sm} />
                              </Button>
                              <Button
                                size="sm"
                                variant={employee.employment_status === "active" ? "destructive" : "default"}
                                onClick={() => toggleEmployeeStatus(employee)}
                                className="h-8 w-8 p-0"
                                title={employee.employment_status === "active" ? "Deactivate" : "Activate"}
                                aria-label={`${employee.employment_status === "active" ? "Deactivate" : "Activate"} ${fullName(employee)}`}
                              >
                                <Icon name="Power" size={IconSizes.sm} />
                              </Button>
                            </HStack>
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </DbDesktopBlock>
              <DashboardTablePagination
                page={safePage}
                pageCount={pageCount}
                total={filteredEmployees.length}
                onPageChange={setPage}
              />
              </>
            )}
          </CardSection>
        </div>
      </div>

      {/* Add / Edit Employee Dialog */}
      <Dialog
        open={showModal}
        onOpenChange={(open) => {
          setShowModal(open);
          if (!open) {
            setModalClockOffices([]);
            setModalClockSelectedIds([]);
            setModalAllowClockAnywhere(false);
            setModalClockLoading(false);
          }
        }}
      >
        <DialogContent className={cn(dbDialogContent, "max-w-4xl flex flex-col p-0")}>
          <DialogHeader className="flex-shrink-0 px-6 pt-6 pb-4">
            <DialogTitle>{editingEmployee ? "Edit employee" : "New employee"}</DialogTitle>
            <DialogDescription>
              {editingEmployee
                ? "Update employee details and access settings."
                : "Create an employee record and set initial access."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="space-y-3 overflow-y-auto flex-1 px-6 pr-4 pb-2">
              {modalLoading ? (
                <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
                  <Icon name="ArrowsClockwise" size={IconSizes.sm} className="animate-spin" />
                  Loading employee details...
                </div>
              ) : (
              <>
              <EmployeeFormSection
                title="Work details"
                description="Company ID, biometric ID, hire date, and shift schedule."
                defaultOpen={!editingEmployee}
                sectionKey={`${modalFormKey}-work`}
              >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="company-id-no">Company ID no. *</Label>
                  <Input
                    id="company-id-no"
                    required
                    value={formData.company_id_no}
                    onChange={(e) => setUpperField("company_id_no", e.target.value)}
                    placeholder="e.g. AX-10001"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="employee-code">Biometric ID *</Label>
                  <Input
                    id="employee-code"
                    required
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={formData.employee_code}
                    onChange={(e) => setFormData({ ...formData, employee_code: e.target.value })}
                    placeholder="1, 2, 3…"
                  />
                  <p className="text-xs text-muted-foreground">
                    Digits only. Suggested next number is filled in for new employees.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="employment-type">Employment Type *</Label>
                  <Select value={formData.employment_type} onValueChange={(v) => setFormData({ ...formData, employment_type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="regular">Regular</SelectItem>
                      <SelectItem value="probationary">Probationary</SelectItem>
                      <SelectItem value="contractual">Contractual</SelectItem>
                      <SelectItem value="project_based">Project based</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="hire-date">Hire Date *</Label>
                  <Input id="hire-date" type="date" required value={formData.hire_date}
                    onChange={(e) => setFormData({ ...formData, hire_date: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="shift-start-time">Shift Start</Label>
                  <Input
                    id="shift-start-time"
                    type="time"
                    value={formData.shift_start_time}
                    onChange={(e) => setFormData({ ...formData, shift_start_time: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="shift-end-time">Shift End</Label>
                  <Input
                    id="shift-end-time"
                    type="time"
                    value={formData.shift_end_time}
                    onChange={(e) => setFormData({ ...formData, shift_end_time: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    Used to compute late and undertime in attendance UI.
                  </p>
                </div>
              </div>
              </EmployeeFormSection>

              <EmployeeFormSection
                title="Personal information"
                description="Legal name, demographics, and contact details."
                sectionKey={`${modalFormKey}-personal`}
              >
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="space-y-2">
                  <Label htmlFor="first-name">First Name *</Label>
                  <Input id="first-name" required value={formData.first_name}
                    onChange={(e) => setUpperField("first_name", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="middle-name">Middle Name</Label>
                  <Input id="middle-name" value={formData.middle_name}
                    onChange={(e) => setUpperField("middle_name", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="last-name">Last Name *</Label>
                  <Input id="last-name" required value={formData.last_name}
                    onChange={(e) => setUpperField("last_name", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="suffix">Suffix</Label>
                  <Input id="suffix" value={formData.suffix}
                    onChange={(e) => setUpperField("suffix", e.target.value)} placeholder="Jr., Sr." />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="date-of-birth">Date of Birth</Label>
                  <Input id="date-of-birth" type="date" value={formData.date_of_birth}
                    onChange={(e) => setFormData({ ...formData, date_of_birth: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label>Sex</Label>
                  <Select value={formData.sex} onValueChange={(v) => setFormData({ ...formData, sex: v })}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">Male</SelectItem>
                      <SelectItem value="female">Female</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Civil Status</Label>
                  <Select value={formData.civil_status} onValueChange={(v) => setFormData({ ...formData, civil_status: v })}>
                    <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="single">Single</SelectItem>
                      <SelectItem value="married">Married</SelectItem>
                      <SelectItem value="widowed">Widowed</SelectItem>
                      <SelectItem value="separated">Separated</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="mobile">Mobile</Label>
                  <Input id="mobile" value={formData.mobile}
                    onChange={(e) => setUpperField("mobile", e.target.value)} placeholder="09XX-XXX-XXXX" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" value={formData.email}
                    onChange={(e) => setUpperField("email", e.target.value)} />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="contact-person">Contact person</Label>
                  <Input id="contact-person" value={formData.contact_person}
                    onChange={(e) => setUpperField("contact_person", e.target.value)}
                    placeholder="Name of emergency or designated contact" />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="address">Address</Label>
                <Textarea id="address" value={formData.address} rows={2}
                  onChange={(e) => setUpperField("address", e.target.value)} />
              </div>
              </EmployeeFormSection>

              <EmployeeFormSection
                title="Team & role"
                description="Department, position, approval group, and employment status."
                sectionKey={`${modalFormKey}-team`}
              >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-2">
                  <Label>Department</Label>
                  <Select value={formData.department_id || "none"} onValueChange={(v) => setFormData({ ...formData, department_id: v === "none" ? "" : v })}>
                    <SelectTrigger><SelectValue placeholder="Select department" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {departments.map((d) => <SelectItem key={d.id} value={d.id}>{toUpperDisplay(d.name)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Position</Label>
                  <Select value={formData.position_id || "none"} onValueChange={(v) => setFormData({ ...formData, position_id: v === "none" ? "" : v })}>
                    <SelectTrigger><SelectValue placeholder="Select position" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {positions.map((p) => <SelectItem key={p.id} value={p.id}>{toUpperDisplay(p.name)}{p.job_grade ? ` (${toUpperDisplay(p.job_grade)})` : ""}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Approval Group</Label>
                  <Select
                    value={formData.overtime_group_id || "none"}
                    onValueChange={(v) =>
                      setFormData({
                        ...formData,
                        overtime_group_id: v === "none" ? "" : v,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select overtime group" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {overtimeGroups.map((group) => (
                        <SelectItem key={group.id} value={group.id}>
                          {toUpperDisplay(group.name)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Used for overtime approval routing by group.
                  </p>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>Employment Status</Label>
                  <Select value={formData.employment_status} onValueChange={(v) => setFormData({ ...formData, employment_status: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                      <SelectItem value="terminated">Terminated</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reg-date">Regularization Date</Label>
                  <Input id="reg-date" type="date" value={formData.regularization_date}
                    onChange={(e) => setFormData({ ...formData, regularization_date: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="eoc-date">End of Contract</Label>
                  <Input id="eoc-date" type="date" value={formData.end_of_contract}
                    onChange={(e) => setFormData({ ...formData, end_of_contract: e.target.value })} />
                </div>
              </div>
              </EmployeeFormSection>

              <EmployeeFormSection
                title="Government IDs"
                description="SSS, PhilHealth, Pag-IBIG, TIN, and NBI clearance."
                sectionKey={`${modalFormKey}-government`}
              >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="sss">SSS #</Label>
                  <Input id="sss" value={formData.sss_number} onChange={(e) => setUpperField("sss_number", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="philhealth">PhilHealth #</Label>
                  <Input id="philhealth" value={formData.philhealth_number} onChange={(e) => setUpperField("philhealth_number", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pagibig">Pag-IBIG #</Label>
                  <Input id="pagibig" value={formData.pagibig_number} onChange={(e) => setUpperField("pagibig_number", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="tin">TIN</Label>
                  <Input id="tin" value={formData.tin} onChange={(e) => setUpperField("tin", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="nbi-expiration">NBI Clearance (expiration date)</Label>
                  <Input id="nbi-expiration" type="date" value={formData.nbi_clearance_expiration_date}
                    onChange={(e) => setFormData({ ...formData, nbi_clearance_expiration_date: e.target.value })} />
                </div>
              </div>
              </EmployeeFormSection>

              {canAccessSalaryInfo && (
                <EmployeeFormSection
                  title="Pay"
                  description="Salary basis and base rate."
                  sectionKey={`${modalFormKey}-pay`}
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label>Salary Basis</Label>
                      <Select value={formData.salary_basis} onValueChange={(v) => setFormData({ ...formData, salary_basis: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="monthly">Monthly</SelectItem>
                          <SelectItem value="daily">Daily</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="base-rate">Base Rate (₱)</Label>
                      <Input id="base-rate" type="number" step="0.01" min="0" value={formData.base_rate}
                        onChange={(e) => setFormData({ ...formData, base_rate: e.target.value })} placeholder="0.00" />
                    </div>
                  </div>
                </EmployeeFormSection>
              )}

              <EmployeeFormSection
                title="Banking"
                description="Payroll disbursement account details."
                sectionKey={`${modalFormKey}-banking`}
              >
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="bank-name">Bank Name</Label>
                  <Input id="bank-name" value={formData.bank_name} onChange={(e) => setUpperField("bank_name", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bank-acct-name">Account Name</Label>
                  <Input id="bank-acct-name" value={formData.bank_account_name} onChange={(e) => setUpperField("bank_account_name", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bank-acct-no">Account Number</Label>
                  <Input id="bank-acct-no" value={formData.bank_account_number} onChange={(e) => setUpperField("bank_account_number", e.target.value)} />
                </div>
              </div>
              </EmployeeFormSection>

              {canAssignClockSites && (
                <EmployeeFormSection
                  title="OT & clock access"
                  description="OT punch tracking and allowed clock-in locations."
                  sectionKey={`${modalFormKey}-clock`}
                >
                  <label className="flex items-start gap-3 rounded-lg border bg-background p-3 cursor-pointer">
                    <Checkbox
                      checked={formData.requires_ot_punch}
                      onCheckedChange={(checked) =>
                        setFormData({
                          ...formData,
                          requires_ot_punch: Boolean(checked),
                        })
                      }
                      className="mt-0.5"
                    />
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-medium text-sm">Require OT punch in/out</p>
                      <p className="text-xs text-muted-foreground">
                        For field or on-site staff who must GPS clock OT separately before
                        approval. Most office employees leave this off.
                      </p>
                    </div>
                  </label>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-muted-foreground">
                      Select where this employee can clock in or out. Enable clock anywhere for
                      on-the-go employees.
                    </p>
                    <Badge variant="outline" className="shrink-0">
                      {modalClockSelectedIds.length} selected
                    </Badge>
                  </div>
                  <label className="flex items-start gap-3 rounded-lg border bg-background p-3">
                    <Checkbox
                      checked={modalAllowClockAnywhere}
                      onCheckedChange={(checked) =>
                        setModalAllowClockAnywhere(Boolean(checked))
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
                  <div className="rounded-xl border bg-muted/20 p-3">
                    {modalClockLoading ? (
                      <p className="text-sm text-muted-foreground">Loading locations...</p>
                    ) : !modalClockLoaded ? (
                      <div role="alert" className="flex flex-wrap items-center gap-3">
                        <p className="text-sm text-destructive">
                          Couldn&apos;t load the clock-in sites. Saving now leaves them as they are.
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void loadModalClockSites(editingEmployee?.id ?? null)}
                        >
                          Try again
                        </Button>
                      </div>
                    ) : modalClockOffices.length === 0 ? (
                      <p className="text-sm text-destructive">Clock locations are not set up yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {[...modalClockOffices]
                          .sort((a, b) => {
                            const ia = MODAL_CLOCK_SITE_ORDER.indexOf(
                              a.name as (typeof MODAL_CLOCK_SITE_ORDER)[number]
                            );
                            const ib = MODAL_CLOCK_SITE_ORDER.indexOf(
                              b.name as (typeof MODAL_CLOCK_SITE_ORDER)[number]
                            );
                            return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
                          })
                          .map((loc) => {
                            const checked = modalClockSelectedIds.includes(loc.id);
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
                                  onCheckedChange={() => toggleModalClockSite(loc.id)}
                                  disabled={modalAllowClockAnywhere}
                                  className="mt-0.5"
                                />
                                <div className="space-y-0.5 min-w-0">
                                  <p className="font-medium text-sm">{loc.name}</p>
                                  {loc.address ? (
                                    <p className="text-xs text-muted-foreground">{loc.address}</p>
                                  ) : null}
                                  <p className="text-xs text-muted-foreground font-mono">
                                    {Number(loc.latitude).toFixed(6)}, {Number(loc.longitude).toFixed(6)}{" "}
                                    · {loc.radius_meters}m radius
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                      </div>
                    )}
                  </div>
                </EmployeeFormSection>
              )}
              </>
              )}
            </div>

            <DialogFooter className={cn(dbDialogFooter, "flex-shrink-0 border-t bg-background px-4 py-4 sm:px-6")}>
              <Button type="button" variant="outline" className={dbHeaderButton} onClick={() => setShowModal(false)}>Cancel</Button>
              <Button type="submit" className={dbHeaderButton} disabled={submitting || modalLoading}>
                {submitting ? "Saving..." : editingEmployee ? "Save Changes" : "Create Employee"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
