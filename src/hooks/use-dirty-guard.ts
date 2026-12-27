"use client";

import { useCallback, useEffect, useRef } from "react";

export function confirmDiscard() {
  return window.confirm("Discard unsaved changes? Choose Cancel to stay or OK to discard.");
}

/** Protect client-side links as well as document exits. Never persist private drafts. */
export function useDirtyGuard(dirty: boolean, discard: () => void) {
  const bypassed = useRef(false);
  useEffect(() => {
    if (!dirty) {
      bypassed.current = false;
      return;
    }
    function leave(event: Event) {
      if (bypassed.current || event.defaultPrevented) return;
      if (!confirmDiscard()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      bypassed.current = true;
      discard();
    }
    function onClick(event: MouseEvent) {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest("a");
      if (event.target.closest("[data-leaves-page]")) return leave(event);
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      if (link.pathname === location.pathname && link.search === location.search) return;
      leave(event);
    }
    function onNavigate(event: NavigateEvent) {
      if (event.navigationType === "traverse" && event.cancelable && !event.hashChange) leave(event);
    }
    function onUnload(event: BeforeUnloadEvent) {
      if (bypassed.current) return;
      event.preventDefault();
      event.returnValue = true;
    }
    document.addEventListener("click", onClick, true);
    window.navigation?.addEventListener("navigate", onNavigate);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.navigation?.removeEventListener("navigate", onNavigate);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty, discard]);
  return useCallback(() => { bypassed.current = true; }, []);
}
