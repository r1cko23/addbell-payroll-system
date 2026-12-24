"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { askConfirm } from "@/components/ui/confirm-dialog";

/**
 * Asks before typed work is lost: closing or reloading the tab, clicking any link in the app,
 * and (through the returned function) switching record inside the page.
 * shortcut: the browser's Back button is not caught, Next 14 has no hook for it.
 */
export function useUnsavedGuard(dirty: boolean, what = "changes") {
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const router = useRouter();

  /** True when nothing would be lost, or the user agrees to lose it. */
  const confirmLeave = useCallback(async () => {
    if (!dirtyRef.current) return true;
    return askConfirm({
      title: `Leave without saving?`,
      description: `Your unsaved ${what} will be lost.`,
      confirmLabel: "Leave without saving",
      cancelLabel: "Keep editing",
      destructive: true,
    });
  }, [what]);

  useEffect(() => {
    const onUnload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const onClick = async (event: MouseEvent) => {
      if (!dirtyRef.current || event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      if (await confirmLeave()) {
        dirtyRef.current = false;
        router.push(url.pathname + url.search + url.hash);
      }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [confirmLeave, router]);

  return confirmLeave;
}
