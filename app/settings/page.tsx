"use client";

import { askConfirm } from "@/components/ui/confirm-dialog";
import { LoadError } from "@/components/ui/load-error";
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useSessionLoader } from "@/lib/hooks/useSessionLoader";
import { useProfile } from "@/lib/hooks/useProfile";
import { bustCache } from "@/lib/cache-client";
import { DashboardLayout } from "@/components/DashboardLayout";
import { CardSection } from "@/components/ui/card-section";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { H1, H3, H4, BodySmall, Caption, PageSubtitle } from "@/components/ui/typography";
import { HStack, VStack } from "@/components/ui/stack";
import { Icon, IconSizes } from "@/components/ui/phosphor-icon";
import { toast } from "sonner";
import { formatDateDisplay } from "@/utils/holidays";
import { formatRoleName } from "@/lib/formatRoleName";
import { ASSIGNABLE_STAFF_ROLES } from "@/lib/user-roles";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ProfilePictureUpload } from "@/components/ProfilePictureUpload";
import { PermissionsManager } from "@/components/PermissionsManager";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPageHeader";
import { DbDesktopBlock, DbMobileBlock } from "@/components/dashboard/DashboardViewport";
import { DashboardMobileField } from "@/components/dashboard/DashboardMobileField";
import { dbDialogContent, dbDialogFooter, dbHeaderButton, dbPageWrapper } from "@/lib/dashboard-ui";
import { cn } from "@/lib/utils";
import { getManilaTodayYmd } from "@/lib/bundy-business-day";

interface User {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  can_access_salary?: boolean | null;
  can_manage_clock_access?: boolean | null;
  avatar_url: string | null;
  permissions: any | null;
  created_at: string;
  assigned_ot_groups?: {
    id: string;
    name: string;
    approver_id: string | null;
    viewer_id: string | null;
  }[];
  employee_specific_assignments?: {
    id: string;
    employee_id: string;
    full_name: string;
    overtime_approver_id: string | null;
    overtime_viewer_id: string | null;
  }[];
}

interface Holiday {
  id: string;
  holiday_date: string;
  name: string;
  is_regular: boolean;
}

type SettingsPayload = {
  currentUser: any;
  users: User[];
  /** Null when they failed to load. */
  holidays: Holiday[] | null;
};

export default function SettingsPage() {
  const { profile, loading: profileLoading } = useProfile();
  const supabase = createClient();
  const userId = profile?.id ?? null;
  const settingsCacheKey = userId ? `settings-users:${userId}` : null;

  const loadSettingsData = useCallback(async (): Promise<SettingsPayload> => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    let currentUserData: any = null;
    if (user) {
      const { data: userData, error: userError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();
      if (userError) throw userError;
      currentUserData = userData;
    }

    const { data: usersData, error: usersError } = await supabase
      .from("profiles")
      .select(
        "id, email, full_name, role, is_active, avatar_url, permissions, can_access_salary, can_manage_clock_access, created_at, updated_at"
      )
      .order("full_name", { ascending: true });

    if (usersError) throw usersError;

    const thisYear = Number(getManilaTodayYmd().slice(0, 4));
    const { data: holidayRows, error: holidaysError } = await supabase
      .from("holidays")
      .select("id, holiday_date, name, is_regular")
      .gte("holiday_date", `${thisYear}-01-01`)
      .lte("holiday_date", `${thisYear + 1}-12-31`)
      .order("holiday_date");
    if (holidaysError) console.error("Loading holidays failed:", holidaysError);

    const usersWithEmptyGroups = (usersData || []).map((user: any) => ({
      ...user,
      assigned_ot_groups: [] as any[],
      employee_specific_assignments: [] as any[],
    }));

    return {
      currentUser: currentUserData,
      users: usersWithEmptyGroups,
      holidays: holidaysError ? null : ((holidayRows ?? []) as Holiday[]),
    };
  }, [supabase]);

  const {
    data: settingsData,
    loading: settingsLoading,
    error: settingsError,
    refresh: refreshSettings,
  } = useSessionLoader(settingsCacheKey, loadSettingsData, {
    enabled: !!settingsCacheKey,
  });

  const currentUser = settingsData?.currentUser ?? null;
  const users = settingsData?.users ?? [];
  const loading = profileLoading || settingsLoading;
  const holidays = settingsData?.holidays ?? [];
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [selectedOTGroups, setSelectedOTGroups] = useState<string[]>([]);
  const [showUserModal, setShowUserModal] = useState(false);
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [showOTDetailsModal, setShowOTDetailsModal] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [newUser, setNewUser] = useState<{
    email: string;
    full_name: string;
    password: string;
    /** profiles.role — may include values beyond the add-user Select (e.g. upper_management) */
    role: string;
    ot_groups: string[];
  }>({
    email: "",
    full_name: "",
    password: "",
    role: "hr",
    ot_groups: [],
  });
  const [userToDeactivate, setUserToDeactivate] = useState<User | null>(null);
  const [userToActivate, setUserToActivate] = useState<User | null>(null);
  const [userToDelete, setUserToDelete] = useState<User | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deletingUser, setDeletingUser] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    if (settingsError) {
      console.error("Error loading settings:", settingsError);
    }
  }, [settingsError]);

  async function loadData() {
    await bustCache();
    await refreshSettings({ force: true });
  }

  const isAdmin = currentUser?.role === "admin";
  const canManageUsers = isAdmin;
  const canManageAccessControl = isAdmin;

  function openEditUser(user: User) {
    setEditingUser(user);
    setNewUser({ email: user.email, full_name: user.full_name, password: "", role: user.role, ot_groups: [] });
    setShowUserModal(true);
  }

  async function handleCreateUser() {

    // Client-side validation
    const trimmedEmail = newUser.email?.trim() || "";
    const trimmedFullName = newUser.full_name?.trim() || "";
    const trimmedPassword = newUser.password?.trim() || "";


    if (
      !trimmedEmail ||
      !trimmedFullName ||
      !trimmedPassword ||
      !newUser.role
    ) {
      toast.error("Please fill in all required fields");
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      toast.error("Please enter a valid email address");
      return;
    }

    // Validate password length
    if (trimmedPassword.length < 8) {
      toast.error(
        `Password must be at least 8 characters long (currently ${trimmedPassword.length})`
      );
      return;
    }


    setCreatingUser(true);
    try {
      const response = await fetch("/api/users/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(newUser),
      });

      const data = await response.json();

      if (!response.ok) {
        const errorMessage = data.details
          ? `${data.error}: ${data.details}`
          : data.error || "Failed to create user";
        throw new Error(errorMessage);
      }

      toast.success(`User created successfully!`, {
        description: `${data.user.full_name} • ${data.user.email} • Role: ${data.user.role}`,
      });
      setShowUserModal(false);
      setNewUser({
        email: "",
        full_name: "",
        password: "",
        role: "hr",
        ot_groups: [],
      });
      setSelectedOTGroups([]);
      setEditingUser(null);
      // Reload users list
      await loadData();
    } catch (error: any) {
      console.error("Error creating user:", error);
      toast.error(error.message || "Failed to create user");
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleUpdateUserStatus(userId: string, isActive: boolean) {
    setUpdatingStatus(true);
    try {
      const response = await fetch("/api/users/update-status", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId,
          is_active: isActive,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to update user status");
      }

      toast.success(
        `User ${isActive ? "activated" : "deactivated"} successfully!`,
        {
          description: "User status has been updated",
        }
      );
      setUserToDeactivate(null);
      setUserToActivate(null);
      // Reload users list
      await loadData();
    } catch (error: any) {
      console.error("Error updating user status:", error);
      toast.error(error.message || "Failed to update user status");
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleDeleteUser() {
    if (!userToDelete) return;

    if (deleteConfirmText.toLowerCase() !== "delete") {
      toast.error('Please type "delete" to confirm');
      return;
    }

    setDeletingUser(true);
    try {
      const response = await fetch("/api/users/delete", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: userToDelete.id,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to delete user");
      }

      toast.success(`User deleted successfully!`, {
        description: `${userToDelete.full_name} • ${userToDelete.email}`,
      });
      setUserToDelete(null);
      setDeleteConfirmText("");
      // Reload users list
      await loadData();
    } catch (error: any) {
      console.error("Error deleting user:", error);
      toast.error(error.message || "Failed to delete user");
    } finally {
      setDeletingUser(false);
    }
  }

  function validateEmail(email: string) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim()) {
      setEmailError("Email is required");
      return false;
    }
    if (!emailRegex.test(email.trim())) {
      setEmailError("Please enter a valid email address");
      return false;
    }
    setEmailError("");
    return true;
  }

  function validatePassword(password: string) {
    if (!password.trim()) {
      setPasswordError("Password is required");
      return false;
    }
    if (password.trim().length < 8) {
      setPasswordError(
        `Password must be at least 8 characters long (currently ${
          password.trim().length
        })`
      );
      return false;
    }
    setPasswordError("");
    return true;
  }

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <Icon
            name="ArrowsClockwise"
            size={IconSizes.lg}
            className="animate-spin text-muted-foreground"
          />
        </div>
      </DashboardLayout>
    );
  }

  if (settingsError && !settingsData) {
    return (
      <DashboardLayout>
        <div className={cn("w-full", dbPageWrapper)}>
          <DashboardPageHeader title="Settings" />
          <LoadError what="the settings" onRetry={() => refreshSettings({ force: true })} />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className={cn("w-full", dbPageWrapper)}>
        <DashboardPageHeader
          title="Settings"
        />
        {/* User Info */}
        <CardSection title="Your Account">
          <VStack gap="6" align="center" className="w-full">
            {currentUser?.id ? (
              <ProfilePictureUpload
                currentPictureUrl={currentUser?.avatar_url || null}
                userId={currentUser.id}
                userName={currentUser?.full_name || "User"}
                userType="user"
                onUploadComplete={async () => {
                  await loadData();
                }}
                size="lg"
              />
            ) : (
              <div className="flex flex-col items-center gap-4">
                <div className="h-32 w-32 rounded-full bg-muted flex items-center justify-center border-2 border-border">
                  <span className="text-muted-foreground text-lg">US</span>
                </div>
                <Caption className="text-xs text-muted-foreground">
                  Loading user information...
                </Caption>
              </div>
            )}
            <VStack gap="3" align="center" className="w-full">
              <div className="flex flex-col items-center">
                <VStack gap="3" align="start">
                  <HStack gap="3" align="center">
                    <BodySmall className="w-16 text-left">Name:</BodySmall>
                    <span className="font-semibold">
                      {currentUser?.full_name}
                    </span>
                  </HStack>
                  <HStack gap="3" align="center">
                    <BodySmall className="w-16 text-left">Email:</BodySmall>
                    <span className="font-semibold">{currentUser?.email}</span>
                  </HStack>
                  <HStack gap="3" align="center">
                    <BodySmall className="w-16 text-left">Role:</BodySmall>
                    <Badge variant="secondary">
                      {formatRoleName(currentUser?.role || "")}
                    </Badge>
                  </HStack>
                </VStack>
              </div>
            </VStack>
          </VStack>
        </CardSection>

        {/* User Management (system admin only) */}
        {canManageUsers && (
          <CardSection
            title="User Management"
            description="Manage system users."
          >
            <HStack justify="end" align="center" className="mb-4">
              <Button size="sm" onClick={() => setShowUserModal(true)}>
                <Icon name="Plus" size={IconSizes.sm} />
                Add User
              </Button>
            </HStack>
            {users.length > 0 ? (
              <DbMobileBlock>
                <div className="space-y-2">
                  {users.map((user) => (
                    <div
                      key={user.id}
                      className="rounded-lg border border-border/80 bg-card p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">{user.full_name}</p>
                          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                        </div>
                        <Badge variant={user.is_active ? "default" : "secondary"}>
                          {user.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <div className="mt-2 space-y-1">
                        <DashboardMobileField
                          label="Role"
                          value={formatRoleName(user.role)}
                        />
                        <DashboardMobileField
                          label="Salary access"
                          value={
                            user.role === "admin" || user.role === "upper_management"
                              ? "Yes (full access)"
                              : user.can_access_salary
                                ? "Yes"
                                : "No"
                          }
                        />
                        {user.employee_specific_assignments &&
                        user.employee_specific_assignments.length > 0 ? (
                          <DashboardMobileField
                            label="OT assignments"
                            value={`${user.employee_specific_assignments.length} employee(s)`}
                          />
                        ) : null}
                      </div>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <Button variant="outline" className={dbHeaderButton} onClick={() => openEditUser(user)}>
                          Edit
                        </Button>
                        {user.is_active ? (
                          <Button
                            variant="outline"
                            className={dbHeaderButton}
                            disabled={user.id === currentUser?.id}
                            onClick={() => setUserToDeactivate(user)}
                          >
                            Deactivate
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            className={dbHeaderButton}
                            onClick={() => setUserToActivate(user)}
                          >
                            Activate
                          </Button>
                        )}
                        <Button
                          variant="destructive"
                          className={dbHeaderButton}
                          disabled={user.id === currentUser?.id}
                          onClick={() => setUserToDelete(user)}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </DbMobileBlock>
            ) : null}
            <DbDesktopBlock>
            <div className="w-full max-w-full overflow-x-auto rounded-lg border border-border/80">
              <table className="w-full min-w-[980px] divide-y divide-border/70">
                <thead className="bg-muted/60">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase">
                      Name
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase">
                      Email
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase">
                      Role
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase">
                      Salary Access
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase">
                      OT Groups
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-card divide-y divide-gray-200">
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-8 text-center text-sm text-muted-foreground">
                        {loading ? (
                          <div className="flex items-center justify-center">
                            <Icon name="ArrowsClockwise" size={IconSizes.sm} className="animate-spin mr-2" />
                            Loading users...
                          </div>
                        ) : (
                          <div>
                            <Icon name="User" size={IconSizes.md} className="mx-auto mb-2 opacity-50" />
                            <p>No users found.</p>
                          </div>
                        )}
                      </td>
                    </tr>
                  ) : (
                    <>
                      {users.map((user) => (
                    <tr key={user.id}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-foreground">
                        {user.full_name}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-foreground">
                        {user.email}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <Badge variant="secondary">
                          {formatRoleName(user.role)}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <Badge
                          variant={user.is_active ? "default" : "secondary"}
                        >
                          {user.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {user.role === "admin" || user.role === "upper_management" ? (
                          <Badge variant="default">Yes (Full access)</Badge>
                        ) : user.can_access_salary ? (
                          <Badge variant="default">Yes</Badge>
                        ) : (
                          <Badge variant="secondary">No</Badge>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        {user.role === "approver" || user.role === "viewer" || user.role === "admin" || user.role === "upper_management" ? (
                          <div className="flex items-center gap-2">
                            {/* Summary badges */}
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {user.employee_specific_assignments && user.employee_specific_assignments.length > 0 && (
                                <Badge
                                  variant="outline"
                                  className="text-xs bg-purple-50 text-purple-700 border-purple-200"
                                >
                                  <Icon name="User" size={IconSizes.xs} className="mr-1" />
                                  {user.employee_specific_assignments.length} {user.employee_specific_assignments.length === 1 ? 'employee' : 'employees'}
                                </Badge>
                              )}
                              {(user.role === "admin" || user.role === "upper_management") &&
                               (!user.employee_specific_assignments || user.employee_specific_assignments.length === 0) && (
                                <Caption className="text-muted-foreground">Full access</Caption>
                              )}
                              {(user.role === "approver" || user.role === "viewer") &&
                               (!user.employee_specific_assignments || user.employee_specific_assignments.length === 0) && (
                                <Caption className="text-muted-foreground">None</Caption>
                              )}
                            </div>
                            {/* View details button */}
                            {(user.employee_specific_assignments && user.employee_specific_assignments.length > 0) && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-6 w-6 p-0"
                                onClick={() => {
                                  setEditingUser(user);
                                  setShowOTDetailsModal(true);
                                }}
                                title="View assignment details"
                              >
                                <Icon name="Info" size={IconSizes.sm} />
                              </Button>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 w-8 p-0"
                              disabled={user.id === currentUser?.id}
                            >
                              <Icon
                                name="DotsThreeVertical"
                                size={IconSizes.sm}
                                className="h-4 w-4"
                              />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEditUser(user)}>
                              <Icon name="PencilSimple" size={IconSizes.sm} className="mr-2" />
                              Edit
                            </DropdownMenuItem>
                            {user.is_active ? (
                              <DropdownMenuItem
                                onClick={() => setUserToDeactivate(user)}
                                disabled={user.id === currentUser?.id}
                                className="text-destructive focus:text-destructive"
                              >
                                <Icon
                                  name="UserMinus"
                                  size={IconSizes.sm}
                                  className="mr-2"
                                />
                                Deactivate
                              </DropdownMenuItem>
                            ) : (
                              <DropdownMenuItem
                                onClick={() => setUserToActivate(user)}
                              >
                                <Icon
                                  name="UserPlus"
                                  size={IconSizes.sm}
                                  className="mr-2"
                                />
                                Activate
                              </DropdownMenuItem>
                            )}
                            {(user.role !== "admin" && user.role !== "upper_management") && (
                              <>
                                <DropdownMenuItem
                                  onClick={async () => {
                                    const granting = !user.can_access_salary;
                                    const ok = await askConfirm({
                                      title: granting ? `Let ${user.full_name} see salaries?` : `Stop ${user.full_name} from seeing salaries?`,
                                      description: granting
                                        ? "They will see every employee's pay, payslips and payroll totals."
                                        : "They will no longer see pay, payslips or payroll totals.",
                                      confirmLabel: granting ? "Give access" : "Remove access",
                                      destructive: true,
                                    });
                                    if (!ok) return;
                                    try {
                                      const response = await fetch(
                                        "/api/users/update-profile",
                                        {
                                          method: "PATCH",
                                          headers: {
                                            "Content-Type": "application/json",
                                          },
                                          body: JSON.stringify({
                                            userId: user.id,
                                            can_access_salary: !user.can_access_salary,
                                          }),
                                        }
                                      );
                                      const data = await response.json();
                                      if (!response.ok) {
                                        throw new Error(
                                          data.details ||
                                            data.error ||
                                            "Failed to update salary access"
                                        );
                                      }

                                      toast.success(
                                        `Salary access ${
                                          !user.can_access_salary
                                            ? "granted"
                                            : "revoked"
                                        } for ${user.full_name}`
                                      );
                                      loadData();
                                      const { clearUserRoleCache } = await import(
                                        "@/lib/hooks/useUserRole"
                                      );
                                      clearUserRoleCache();
                                    } catch (error: any) {
                                      console.error(
                                        "Error updating salary access:",
                                        error
                                      );
                                      toast.error(
                                        error.message ||
                                          "Failed to update salary access"
                                      );
                                    }
                                  }}
                                >
                                  <Icon
                                    name={user.can_access_salary ? "Lock" : "Key"}
                                    size={IconSizes.sm}
                                    className="mr-2"
                                  />
                                  {user.can_access_salary
                                    ? "Revoke Salary Access"
                                    : "Grant Salary Access"}
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={async () => {
                                    const granting = !user.can_manage_clock_access;
                                    const ok = await askConfirm({
                                      title: granting ? `Let ${user.full_name} manage clock access?` : `Stop ${user.full_name} from managing clock access?`,
                                      description: granting
                                        ? "They will be able to change where employees are allowed to clock in."
                                        : "They will no longer be able to change where employees may clock in.",
                                      confirmLabel: granting ? "Give access" : "Remove access",
                                      destructive: true,
                                    });
                                    if (!ok) return;
                                    try {
                                      const response = await fetch(
                                        "/api/users/update-profile",
                                        {
                                          method: "PATCH",
                                          headers: {
                                            "Content-Type": "application/json",
                                          },
                                          body: JSON.stringify({
                                            userId: user.id,
                                            can_manage_clock_access:
                                              !user.can_manage_clock_access,
                                          }),
                                        }
                                      );
                                      const data = await response.json();
                                      if (!response.ok) {
                                        throw new Error(
                                          data.details ||
                                            data.error ||
                                            "Failed to update clock access"
                                        );
                                      }

                                      toast.success(
                                        `Clock access management ${
                                          !user.can_manage_clock_access
                                            ? "granted"
                                            : "revoked"
                                        } for ${user.full_name}`
                                      );
                                      loadData();
                                      const { clearUserRoleCache } = await import(
                                        "@/lib/hooks/useUserRole"
                                      );
                                      clearUserRoleCache();
                                    } catch (error: any) {
                                      console.error(
                                        "Error updating clock access:",
                                        error
                                      );
                                      toast.error(
                                        error.message ||
                                          "Failed to update clock access"
                                      );
                                    }
                                  }}
                                >
                                  <Icon
                                    name={user.can_manage_clock_access ? "Lock" : "MapPin"}
                                    size={IconSizes.sm}
                                    className="mr-2"
                                  />
                                  {user.can_manage_clock_access
                                    ? "Revoke Clock Access Management"
                                    : "Grant Clock Access Management"}
                                </DropdownMenuItem>
                              </>
                            )}
                            <DropdownMenuItem
                              onClick={() => setUserToDelete(user)}
                              disabled={user.id === currentUser?.id}
                              className="text-destructive focus:text-destructive"
                            >
                              <Icon
                                name="Trash"
                                size={IconSizes.sm}
                                className="mr-2"
                              />
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </div>
            </DbDesktopBlock>
          </CardSection>
        )}

        {/* Permissions / CRUD Matrix (system admin only) */}
        {canManageAccessControl && (
          <CardSection
            title="Access Control (CRUD Matrix)"
            description="Configure create, read, update, and delete per page for each user with dashboard access."
          >
            <PermissionsManager
              users={users}
              onPermissionsUpdate={loadData}
            />
          </CardSection>
        )}

        {/* Holidays */}
        <CardSection
          title="Philippine holidays"
          description="The saved holidays payroll uses for this year and next."
        >
          {settingsData?.holidays === null && <LoadError what="the holidays" onRetry={() => refreshSettings({ force: true })} />}
          {settingsData?.holidays?.length === 0 && <BodySmall className="mb-3 text-muted-foreground">No holidays are saved for this year or next.</BodySmall>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <VStack gap="3" align="start">
              <H4>Regular Holidays (2x Pay)</H4>
              <VStack gap="2" className="w-full">
                {holidays
                  .filter((h) => h.is_regular)
                  .map((holiday) => (
                    <HStack
                      key={holiday.id}
                      justify="between"
                      align="center"
                      className="p-2 bg-destructive/10 rounded w-full"
                    >
                      <BodySmall>{holiday.name}</BodySmall>
                      <Caption>
                        {formatDateDisplay(holiday.holiday_date)}
                      </Caption>
                    </HStack>
                  ))}
              </VStack>
            </VStack>

            <VStack gap="3" align="start">
              <H4>Non-Working Holidays (1.3x Pay)</H4>
              <VStack gap="2" className="w-full">
                {holidays
                  .filter((h) => !h.is_regular)
                  .map((holiday) => (
                    <HStack
                      key={holiday.id}
                      justify="between"
                      align="center"
                      className="p-2 bg-warning/10 rounded w-full"
                    >
                      <BodySmall>{holiday.name}</BodySmall>
                      <Caption>
                        {formatDateDisplay(holiday.holiday_date)}
                      </Caption>
                    </HStack>
                  ))}
              </VStack>
            </VStack>
          </div>
        </CardSection>
      </div>

      {/* Add User Modal */}
      <Dialog
        open={showUserModal}
        onOpenChange={(open) => {
          setShowUserModal(open);
          if (!open) {
            // Clear form and errors when closing
            setNewUser({
              email: "",
              full_name: "",
              password: "",
              role: "hr",
              ot_groups: [],
            });
            setSelectedOTGroups([]);
            setEditingUser(null);
            setEmailError("");
            setPasswordError("");
          } else if (editingUser) {
            // Pre-populate form when editing
            setNewUser({
              email: editingUser.email,
              full_name: editingUser.full_name,
              password: "", // Don't pre-fill password
              role: editingUser.role,
              ot_groups: [],
            });
            setSelectedOTGroups([]);
          }
        }}
      >
        <DialogContent className={dbDialogContent}>
          <DialogHeader>
            <DialogTitle>{editingUser ? "Edit user" : "Add new user"}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              e.stopPropagation();

              // If editing, update user without password
              if (editingUser) {
                setCreatingUser(true);
                try {
                  const response = await fetch("/api/users/update-profile", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      userId: editingUser.id,
                      // Some roles can't be assigned here, so send the role only when it was changed.
                      ...(newUser.role !== editingUser.role ? { role: newUser.role } : {}),
                      full_name: newUser.full_name,
                    }),
                  });
                  const data = await response.json();
                  if (!response.ok) {
                    throw new Error(data.details || data.error || "Failed to update user");
                  }

                  toast.success("User updated successfully!");
                  setShowUserModal(false);
                  setNewUser({ email: "", full_name: "", password: "", role: "hr", ot_groups: [] });
                  setEditingUser(null);
                  setSelectedOTGroups([]);
                  await loadData();
                  return;
                } catch (error: any) {
                  console.error("Error updating user:", error);
                  toast.error(error.message || "Failed to update user");
                  return;
                } finally {
                  setCreatingUser(false);
                }
              }

              const formData = {
                email: newUser.email,
                full_name: newUser.full_name,
                password: newUser.password,
                role: newUser.role,
                ot_groups: selectedOTGroups,
              };


              if (creatingUser) {
                console.warn("Form submission blocked - already creating user");
                toast.error("Please wait, user creation in progress...");
                return;
              }

              // Call handleCreateUser
              handleCreateUser().catch((error) => {
                console.error("Error in form submit handler:", error);
                toast.error(error.message || "Failed to create user");
              });
            }}
          >
            <VStack gap="4" className="mt-4">
              <VStack gap="2" align="start" className="w-full">
                <Label htmlFor="email">Email *</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="user@example.com"
                  value={newUser.email}
                  onChange={(e) => {
                    setNewUser({ ...newUser, email: e.target.value });
                    if (e.target.value) {
                      validateEmail(e.target.value);
                    } else {
                      setEmailError("");
                    }
                  }}
                  onBlur={(e) => validateEmail(e.target.value)}
                  disabled={creatingUser || !!editingUser}
                  className={emailError ? "border-destructive" : ""}
                />
                {emailError && (
                  <Caption className="text-destructive">{emailError}</Caption>
                )}
              </VStack>

              <VStack gap="2" align="start" className="w-full">
                <Label htmlFor="full_name">Full Name *</Label>
                <Input
                  id="full_name"
                  type="text"
                  placeholder="John Doe"
                  value={newUser.full_name}
                  onChange={(e) =>
                    setNewUser({ ...newUser, full_name: e.target.value })
                  }
                  disabled={creatingUser}
                />
              </VStack>

              {!editingUser && (
                <VStack gap="2" align="start" className="w-full">
                  <Label htmlFor="password">Password *</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="Minimum 8 characters"
                    value={newUser.password}
                    onChange={(e) => {
                      setNewUser({ ...newUser, password: e.target.value });
                      if (e.target.value) {
                        validatePassword(e.target.value);
                      } else {
                        setPasswordError("");
                      }
                    }}
                    onBlur={(e) => validatePassword(e.target.value)}
                    disabled={creatingUser}
                    className={passwordError ? "border-destructive" : ""}
                  />
                  {passwordError ? (
                    <Caption className="text-destructive">
                      {passwordError}
                    </Caption>
                  ) : (
                    <Caption className="text-muted-foreground">
                      Password must be at least 8 characters long
                    </Caption>
                  )}
                </VStack>
              )}

              <VStack gap="2" align="start" className="w-full">
                <Label htmlFor="role">Role *</Label>
                <Select
                  value={newUser.role}
                  onValueChange={(value: string) =>
                    setNewUser({ ...newUser, role: value })
                  }
                  disabled={creatingUser || (!!editingUser && editingUser.id === currentUser?.id)}
                >
                  <SelectTrigger id="role">
                    <SelectValue placeholder="Select a role" />
                  </SelectTrigger>
                  <SelectContent>
                    {editingUser && !(ASSIGNABLE_STAFF_ROLES as readonly string[]).includes(editingUser.role) && (
                      <SelectItem value={editingUser.role}>{formatRoleName(editingUser.role)}</SelectItem>
                    )}
                    {ASSIGNABLE_STAFF_ROLES.map((role) => (
                      <SelectItem key={role} value={role}>
                        {formatRoleName(role)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </VStack>

            </VStack>
            <DialogFooter className={cn(dbDialogFooter, "mt-6")}>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setShowUserModal(false);
                  setNewUser({
                    email: "",
                    full_name: "",
                    password: "",
                    role: "hr",
                    ot_groups: [],
                  });
                  setSelectedOTGroups([]);
                  setEditingUser(null);
                }}
                disabled={creatingUser}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={creatingUser || (!editingUser && !newUser.password)}
                className={creatingUser ? "opacity-50 cursor-not-allowed" : ""}
              >
                {creatingUser ? (
                  <>
                    <Icon
                      name="ArrowsClockwise"
                      size={IconSizes.sm}
                      className="animate-spin mr-2"
                    />
                    {editingUser ? "Updating..." : "Creating..."}
                  </>
                ) : editingUser ? (
                  "Update User"
                ) : (
                  "Create User"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deactivate User Confirmation Dialog */}
      <AlertDialog
        open={!!userToDeactivate}
        onOpenChange={(open) => !open && setUserToDeactivate(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Deactivate user</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to deactivate{" "}
              <strong>{userToDeactivate?.full_name}</strong>? They will not be
              able to log in until reactivated.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={updatingStatus}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                userToDeactivate &&
                handleUpdateUserStatus(userToDeactivate.id, false)
              }
              disabled={updatingStatus}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {updatingStatus ? (
                <>
                  <Icon
                    name="ArrowsClockwise"
                    size={IconSizes.sm}
                    className="animate-spin mr-2"
                  />
                  Deactivating...
                </>
              ) : (
                "Deactivate"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Activate User Confirmation Dialog */}
      <AlertDialog
        open={!!userToActivate}
        onOpenChange={(open) => !open && setUserToActivate(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Activate user</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to activate{" "}
              <strong>{userToActivate?.full_name}</strong>? They will be able to
              log in again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={updatingStatus}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                userToActivate &&
                handleUpdateUserStatus(userToActivate.id, true)
              }
              disabled={updatingStatus}
            >
              {updatingStatus ? (
                <>
                  <Icon
                    name="ArrowsClockwise"
                    size={IconSizes.sm}
                    className="animate-spin mr-2"
                  />
                  Activating...
                </>
              ) : (
                "Activate"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete User Confirmation Dialog */}
      <AlertDialog
        open={!!userToDelete}
        onOpenChange={(open) => {
          if (!open) {
            setUserToDelete(null);
            setDeleteConfirmText("");
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete user</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete{" "}
              <strong>{userToDelete?.full_name}</strong> and remove all their
              data from the system.
              <br />
              <br />
              Type <strong className="text-destructive">delete</strong> to
              confirm:
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Input
              type="text"
              placeholder="Type 'delete' to confirm"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              disabled={deletingUser}
              className={
                deleteConfirmText &&
                deleteConfirmText.toLowerCase() !== "delete"
                  ? "border-destructive"
                  : ""
              }
            />
            {deleteConfirmText &&
              deleteConfirmText.toLowerCase() !== "delete" && (
                <Caption className="text-destructive mt-1">
                  Please type "delete" exactly to confirm
                </Caption>
              )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingUser}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUser}
              disabled={
                deletingUser || deleteConfirmText.toLowerCase() !== "delete"
              }
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingUser ? (
                <>
                  <Icon
                    name="ArrowsClockwise"
                    size={IconSizes.sm}
                    className="animate-spin mr-2"
                  />
                  Deleting...
                </>
              ) : (
                "Delete User"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* OT Assignment Details Modal */}
      <Dialog open={showOTDetailsModal} onOpenChange={setShowOTDetailsModal}>
        <DialogContent className={cn(dbDialogContent, "max-w-2xl")}>
          <DialogHeader>
            <DialogTitle>
              OT assignments for {editingUser?.full_name}
            </DialogTitle>
          </DialogHeader>

          <VStack gap="6" className="mt-4">
            {/* Employee-specific assignments */}
            {editingUser?.employee_specific_assignments && editingUser.employee_specific_assignments.length > 0 && (
              <div>
                <H4 className="mb-3 flex items-center gap-2">
                  <Icon name="User" size={IconSizes.md} className="text-purple-600" />
                  Employee-Specific Assignments ({editingUser.employee_specific_assignments.length})
                </H4>
                <div className="space-y-2">
                  {editingUser.employee_specific_assignments.map((emp) => (
                    <Card key={emp.id} className="p-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={
                              emp.overtime_approver_id === editingUser.id
                                ? "bg-purple-50 text-purple-700 border-purple-200"
                                : "bg-orange-50 text-orange-700 border-orange-200"
                            }
                          >
                            {emp.overtime_approver_id === editingUser.id ? "Approver" : "Viewer"}
                          </Badge>
                          <div>
                            <BodySmall className="font-medium">{emp.full_name}</BodySmall>
                            <Caption className="text-muted-foreground">ID: {emp.employee_id}</Caption>
                          </div>
                        </div>
                        <Caption className="text-muted-foreground">
                          {emp.overtime_approver_id === editingUser.id
                            ? "Can approve OT requests"
                            : "Can view OT requests"}
                        </Caption>
                      </div>
                    </Card>
                  ))}
                </div>
              </div>
            )}

            {/* No assignments */}
            {(!editingUser?.employee_specific_assignments || editingUser.employee_specific_assignments.length === 0) && (
              <div className="text-center py-8">
                <Icon name="User" size={IconSizes.lg} className="mx-auto mb-2 opacity-50 text-muted-foreground" />
                <BodySmall className="text-muted-foreground">No OT assignments</BodySmall>
              </div>
            )}
          </VStack>

          <DialogFooter className={dbDialogFooter}>
            <Button variant="outline" onClick={() => setShowOTDetailsModal(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}