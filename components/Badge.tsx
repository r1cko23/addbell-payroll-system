"use client";

import React from "react";

import {
  Badge as ShadBadge,
  type BadgeProps as ShadBadgeProps,
} from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type LegacyVariant = "success" | "warning" | "danger" | "info" | "default";

interface BadgeProps extends Omit<ShadBadgeProps, "variant"> {
  variant?: LegacyVariant | ShadBadgeProps["variant"];
  className?: string;
}

const variantClassMap: Record<LegacyVariant, string> = {
  success: "bg-success/10 text-success border border-success/30",
  warning: "bg-warning/10 text-foreground border border-warning/30",
  danger: "bg-destructive/10 text-destructive border border-destructive/20",
  info: "bg-info/10 text-info border border-info/30",
  default: "bg-muted text-muted-foreground border border-border",
};

export function Badge({
  children,
  variant = "default",
  className,
  ...props
}: BadgeProps) {
  const isLegacy = (val: unknown): val is LegacyVariant =>
    typeof val === "string" &&
    ["success", "warning", "danger", "info", "default"].includes(val);

  const resolvedVariant: ShadBadgeProps["variant"] = isLegacy(variant)
    ? "outline"
    : variant || "default";
  const extraClass = isLegacy(variant) ? variantClassMap[variant] : undefined;

  return (
    <ShadBadge
      variant={resolvedVariant}
      className={cn("inline-flex items-center gap-1", extraClass, className)}
      {...props}
    >
      {children}
    </ShadBadge>
  );
}