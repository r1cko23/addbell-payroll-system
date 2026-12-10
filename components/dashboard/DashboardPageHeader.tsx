"use client";

import type { ReactNode } from "react";
import { H1, PageSubtitle } from "@/components/ui/typography";
import { cn } from "@/lib/utils";
import { dbPageHeaderRow, dbPageHeaderRule, dbPageTitle } from "@/lib/dashboard-ui";

export type DashboardPageHeaderProps = {
  title: string;
  description?: ReactNode;
  /** Row above the title (e.g. back link) */
  above?: ReactNode;
  actions?: ReactNode;
  className?: string;
  titleClassName?: string;
};

export function DashboardPageHeader({
  title,
  description,
  above,
  actions,
  className,
  titleClassName,
}: DashboardPageHeaderProps) {
  return (
    <header
      className={cn(
        dbPageHeaderRow,
        dbPageHeaderRule,
        className
      )}
    >
      <div className="min-w-0 space-y-1.5 sm:space-y-2">
        {above ? <div className="pb-0.5">{above}</div> : null}
        <H1
          className={cn(dbPageTitle, titleClassName)}
        >
          {title}
        </H1>
        {description != null && description !== "" ? (
          typeof description === "string" ? (
            <PageSubtitle className="max-w-2xl text-pretty">
              {description}
            </PageSubtitle>
          ) : (
            <div className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {description}
            </div>
          )
        ) : null}
      </div>
      {actions ? (
        <div className="w-full shrink-0 sm:w-auto sm:pt-1">{actions}</div>
      ) : null}
    </header>
  );
}
