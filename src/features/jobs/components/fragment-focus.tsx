"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export function FragmentFocus() {
  const notice = useRef<HTMLParagraphElement>(null);
  const path = usePathname();
  const query = useSearchParams();
  useEffect(() => {
    function focus() {
      const id = location.hash.slice(1);
      if (!/^(entry-|contact-|job-reminder$|deadline$|notes$|guidance$)/.test(id)) return;
      const target = document.getElementById(id);
      let changed = false;
      if (query.get("from") === "agenda" && target?.hasAttribute("data-day")) {
        try {
          const source = JSON.parse(sessionStorage.getItem("folio.agenda") || "null");
          changed = source?.path === path && source.day !== target.dataset.day;
        } catch { /* Missing reminders are still reported without tab storage. */ }
      }
      if (notice.current) {
        notice.current.hidden = !changed && !!target && target.dataset.dated !== "false";
        if (!target) notice.current.focus();
      }
      if (!target) return;
      const group = target.closest("details");
      if (group) group.open = true;
      target.focus({preventScroll:true});
      target.scrollIntoView({block:"nearest"});
    }
    const frame = requestAnimationFrame(focus);
    window.addEventListener("hashchange", focus);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", focus);
    };
  }, [path, query]);
  return <p ref={notice} hidden role="status" tabIndex={-1}>This commitment has moved or is no longer scheduled. Check the current dates below.</p>;
}
