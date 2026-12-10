"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, MagnifyingGlass, User } from "phosphor-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useDashboardNavGroups } from "@/lib/hooks/useDashboardNavGroups";
import { usePermissions } from "@/lib/hooks/usePermissions";
import { dbAppBarOutlineButton } from "@/lib/dashboard-ui";
import type { EmployeeSearchHit } from "@/lib/search/employee-search";
import { cn } from "@/lib/utils";

type Result = { key: string; kind: "page" | "person"; label: string; detail: string; href: string };

function isTypingTarget(el: EventTarget | null) {
  const t = el as HTMLElement | null;
  return !!t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
}

/** Top-bar search: ⌘K, Ctrl+K or / opens it. Finds employees (opens their 201) and pages. */
export function GlobalSearch({ className }: { className?: string }) {
  const router = useRouter();
  const listId = useId();
  const { groups } = useDashboardNavGroups();
  const { canRead } = usePermissions();
  const canSearchPeople = canRead("employees");
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<EmployeeSearchHit[]>([]);
  const [peopleState, setPeopleState] = useState<"idle" | "loading" | "error">("idle");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "/" && !isTypingTarget(e.target)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open) {
      setQ("");
      setPeople([]);
      setPeopleState("idle");
    }
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (!canSearchPeople || term.length < 2) {
      setPeople([]);
      setPeopleState("idle");
      return;
    }
    let cancelled = false;
    setPeopleState("loading");
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/employees/search?q=${encodeURIComponent(term)}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const json = (await res.json()) as { data: EmployeeSearchHit[] };
        if (!cancelled) {
          setPeople(json.data || []);
          setPeopleState("idle");
        }
      } catch {
        if (!cancelled) setPeopleState("error");
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, canSearchPeople]);

  const results = useMemo<Result[]>(() => {
    const needle = q.trim().toLowerCase();
    const pages: Result[] = groups
      .flatMap((g) => g.items.map((i) => ({ group: g.label, ...i })))
      .filter((p) => !needle || `${p.group} ${p.name}`.toLowerCase().includes(needle))
      .slice(0, needle ? 6 : 8)
      .map((p) => ({ key: `page:${p.href}`, kind: "page", label: p.name, detail: p.group, href: p.href }));
    const persons: Result[] = people.map((p) => ({
      key: `person:${p.id}`,
      kind: "person",
      label: `${p.full_name} · ${p.employee_id}`,
      detail: [p.position, p.is_active === false ? "Inactive" : null].filter(Boolean).join(" · "),
      href: `/employees/${p.id}`,
    }));
    return [...persons, ...pages];
  }, [groups, people, q]);

  useEffect(() => setActive(0), [results.length, q]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = (r: Result | undefined) => {
    if (!r) return;
    setOpen(false);
    router.push(r.href);
  };

  const onInputKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (results.length === 0) return;
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + step + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(results[active]);
    }
  };

  const placeholder = canSearchPeople ? "Search employees or pages" : "Jump to a page";
  const term = q.trim();
  const emptyText =
    peopleState === "error"
      ? "Couldn't search employees. Try again."
      : peopleState === "loading"
        ? "Searching…"
        : term.length >= 2
          ? "Nothing matches"
          : canSearchPeople
            ? "Type a name, employee ID or page"
            : "Type a page name";

  let lastKind: Result["kind"] | null = null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search"
        className={cn(
          "inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm",
          dbAppBarOutlineButton,
          className
        )}
      >
        <MagnifyingGlass className="h-4 w-4 shrink-0" weight="bold" aria-hidden />
        <span className="hidden truncate text-sidebar-foreground/80 2xl:inline">{placeholder}</span>
        <kbd className="ml-auto hidden rounded border border-sidebar-foreground/30 px-1.5 text-[11px] text-sidebar-foreground/70 2xl:inline">
          ⌘K
        </kbd>
      </button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          hideCloseButton
          className="top-[12vh] translate-y-0 gap-0 overflow-hidden p-0 data-[state=closed]:slide-out-to-top-0 data-[state=open]:slide-in-from-top-0 sm:max-w-xl"
        >
          <DialogTitle className="sr-only">Search</DialogTitle>
          <div className="flex items-center gap-2 border-b px-4">
            <MagnifyingGlass className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onInputKey}
              placeholder={placeholder}
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
              className="h-12 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
            />
          </div>
          <ul ref={listRef} id={listId} role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
            {results.length === 0 ? (
              <li className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyText}</li>
            ) : (
              results.map((r, i) => {
                const heading = r.kind !== lastKind ? (r.kind === "person" ? "Employees" : "Pages") : null;
                lastKind = r.kind;
                return (
                  <li key={r.key} role="presentation">
                    {heading ? (
                      <div className="px-3 pb-1 pt-2 text-xs font-medium text-muted-foreground">{heading}</div>
                    ) : null}
                    <div
                      id={`${listId}-${i}`}
                      data-index={i}
                      role="option"
                      aria-selected={i === active}
                      onMouseMove={() => setActive(i)}
                      onClick={() => go(r)}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm",
                        i === active && "bg-muted"
                      )}
                    >
                      {r.kind === "person" ? (
                        <User className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                      ) : (
                        <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                      )}
                      <span className="font-medium">{r.label}</span>
                      {r.detail ? <span className="ml-auto truncate text-muted-foreground">{r.detail}</span> : null}
                    </div>
                  </li>
                );
              })
            )}
            {results.length > 0 && term.length >= 2 && peopleState !== "idle" ? (
              <li className="px-3 py-2 text-xs text-muted-foreground">{emptyText}</li>
            ) : null}
          </ul>
          <div className="border-t px-4 py-2 text-xs text-muted-foreground">↑↓ to move · Enter to open · Esc to close</div>
        </DialogContent>
      </Dialog>
    </>
  );
}
