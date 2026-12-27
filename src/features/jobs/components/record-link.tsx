"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { returnPath } from "../return-path";

type Position = { id: string; next?: string; previous?: string; top: number };
type Visit = { key: string; url: string; position?: Position };
type Memory = { owner: string; visits: Visit[] };
const storageKey = "folio.returns";
const empty = { list: "/jobs", back: "/jobs", suffix: "" };
const Navigation = createContext(empty);
export const useJobNavigation = () => useContext(Navigation);

export function clearReturns() {
  try { sessionStorage.removeItem(storageKey); sessionStorage.removeItem("folio.agenda"); sessionStorage.removeItem("folio.destination"); } catch { /* Storage is optional. */ }
}
function read(owner: string): Visit[] {
  try {
    const data: Memory = JSON.parse(sessionStorage.getItem(storageKey) || "null");
    if (data?.owner === owner && Array.isArray(data.visits)) return data.visits.filter(v =>
      typeof v?.key === "string" && /^[\da-f-]{36}$/.test(v.key) && v.url === returnPath(v.url));
    if (data) clearReturns();
  } catch { /* Fall back to URL parameters. */ }
  return [];
}
function remember(owner: string, visit: Visit) {
  try {
    const visits = [visit, ...read(owner).filter(v => v.key !== visit.key)].slice(0, 20);
    sessionStorage.setItem(storageKey, JSON.stringify({owner, visits}));
    return true;
  } catch { return false; }
}

function role(id?: string) {
  return id && typeof id === "string" ? document.querySelector<HTMLElement>(
    `[data-job-id="${CSS.escape(id)}"] [data-role-link]`,
  ) : null;
}
function restore(position: Position, notice: HTMLElement | null) {
  const target = role(position.id);
  const link = target ?? role(position.next) ?? role(position.previous);
  if (!target && notice) notice.textContent = "That job is no longer in these results. " +
    (link ? "Moved to a nearby job." : "Returned to the result count.");
  if (!link) {
    document.getElementById("results")?.focus();
    return;
  }
  const top = Number.isFinite(position.top) ? Math.min(innerHeight - 64, Math.max(60, position.top)) : 90;
  window.scrollBy(0, link.getBoundingClientRect().top - top);
  link.focus({ preventScroll: true });
}

function subscribe(callback: () => void) {
  window.addEventListener("folio-navigation", callback);
  return () => window.removeEventListener("folio-navigation", callback);
}

export function WorkspaceNavigation({owner, children}: {owner: string; children: ReactNode}) {
  const path = usePathname();
  const query = useSearchParams();
  const url = returnPath(path + "?" + query.toString());
  const notice = useRef<HTMLParagraphElement>(null);

  const snapshot = useSyncExternalStore(subscribe, () => {
    const records = read(owner);
    const current = path === "/jobs" ? records.find(v => v.url === url) : records.find(v => v.key === query.get("from"));
    const list = path === "/jobs" ? url : records[0]?.url ?? "/jobs";
    const agenda = query.get("from") === "agenda";
    const destination = agenda ? returnPath("/dashboard?" + query.toString()) :
      current?.url ?? returnPath(query.get("list"));
    let back = destination;
    if (agenda) {
      try {
        const saved = JSON.parse(sessionStorage.getItem("folio.agenda") || "null");
        if (saved?.owner === owner && saved.path === path && /^entry-[a-zA-Z0-9:_-]+$/.test(saved.anchor)) {
          back += "#" + saved.anchor;
        }
      } catch { /* The filtered agenda is still available. */ }
    }
    const suffix = agenda ? "?from=agenda" + (destination.includes("?") ? "&" + destination.split("?")[1] : "") :
      current ? "?from=" + current.key : path === "/jobs" || query.has("list") ? "?list=" + encodeURIComponent(path === "/jobs" ? url : back) : "";
    return JSON.stringify({list, back, suffix});
  }, () => JSON.stringify(empty));

  useEffect(() => {
    if (notice.current) notice.current.textContent = "";
    if (path === "/dashboard") {
      function saveSource(event: Event) {
        const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>("a[data-commitment]");
        try {
          if (link) sessionStorage.setItem("folio.agenda", JSON.stringify({owner, path: link.pathname, anchor: link.id, day: link.querySelector("time")?.dateTime}));
          else sessionStorage.removeItem("folio.agenda");
        } catch { /* No storage. */ }
      }
      document.addEventListener("click", saveSource, true);
      return () => document.removeEventListener("click", saveSource, true);
    }
    if (path !== "/jobs") return;
    // Match only the applied URL. A plain Jobs link must never load an older query.
    const previous = read(owner).find(v => v.url === url);
    const current: Visit = previous ?? {key: crypto.randomUUID(), url};

    remember(owner, current);
    window.dispatchEvent(new Event("folio-navigation"));
    let reverse = false;
    let frame = 0;
    let restored = false;
    const traversal = sessionStorageReturn() || history.state?.folioKey === current.key;
    function sessionStorageReturn() {
      try {
        const requested = sessionStorage.getItem("folio.destination");
        sessionStorage.removeItem("folio.destination");
        return requested === current.key;
      } catch { return false; }
    }
    history.replaceState({...history.state, folioKey: current.key}, "");
    function capture(row: HTMLElement) {
      const link = row.querySelector<HTMLElement>("[data-role-link]");
      if (!link || !row.dataset.jobId) return;
      current.position = {
        id: row.dataset.jobId, top: link.getBoundingClientRect().top,
        next: row.nextElementSibling?.getAttribute("data-job-id") ?? undefined,
        previous: row.previousElementSibling?.getAttribute("data-job-id") ?? undefined,
      };
      remember(owner, current);
    }
    function key(event: KeyboardEvent) { reverse = event.key === "Tab" && event.shiftKey; }
    function focus(event: Event) {
      const row = event.target instanceof Element && event.target.closest<HTMLElement>("[data-job-id]");
      if (row && (!reverse || !current.position)) capture(row);
    }
    function click(event: MouseEvent) {
      reverse = false;
      if (!(event.target instanceof Element)) return;
      const row = event.target.closest<HTMLElement>("[data-job-id]");
      if (row) capture(row);
      else if (!current.position && event.target.closest("header a")) {
        const visible = Array.from(document.querySelectorAll<HTMLElement>("[data-job-id]"))
          .find(el => el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().top < innerHeight);
        if (visible) capture(visible);
      }
    }
    function ready() {
      if (!document.getElementById("results") || returnPath(location.pathname + location.search) !== url) return;
      const position = current.position;
      if (position && ((!restored && traversal) || (restored && !role(position.id)))) {
        if (!role(position.id)) current.position = undefined;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          if (location.pathname === "/jobs") restore(position, notice.current);
        });
      }
      restored = true;
    }
    ready();
    const observer = new MutationObserver(ready);
    observer.observe(document.getElementById("workspace")!, { childList:true, subtree:true });
    document.addEventListener("focusin", focus);
    document.addEventListener("keydown", key);
    document.addEventListener("click", click, true);
    function leaving() {
      try { sessionStorage.setItem("folio.destination", current.key); } catch { /* Normal history. */ }
    }
    window.addEventListener("pagehide", leaving);
    return () => {
      if (location.pathname !== "/jobs") leaving();
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("keydown", key);
      document.removeEventListener("click", click, true);
      window.removeEventListener("pagehide", leaving);
    };
  }, [owner, path, url]);

  return (
    <Navigation.Provider value={JSON.parse(snapshot)}>
      <p ref={notice} className="sr-only" role="status" />
      {children}
    </Navigation.Provider>
  );
}

export function RecordLink({jobId, onClick, ...props}: Omit<ComponentProps<typeof Link>, "href"> & {jobId:string}) {
  const {suffix} = useJobNavigation();
  return (
    <Link prefetch={false} href={`/jobs/${jobId}${suffix}`} {...props}
      onClick={event => {
        // A drag ending inside an anchor can still dispatch a click.
        const selection = window.getSelection();
        if (event.detail && selection && !selection.isCollapsed &&
          event.currentTarget.contains(selection.anchorNode)) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    />
  );
}

export function BackLink() {
  const {back} = useJobNavigation();
  const className = "inline-flex min-h-7 items-center text-sm font-bold text-accent-foreground hover:underline";
  // Keep fragment navigation native in both directions. Reusing a cached route
  // after reload can otherwise append the previous contact anchor twice.
  if (back.startsWith("/dashboard")) return <a href={back} className={className}>← Back to Agenda</a>;
  return <Link href={back} className={className}>← Back to Jobs</Link>;
}

export function ReturnField() {
  const {list, back} = useJobNavigation();
  return <input type="hidden" name="returnTo" value={usePathname() === "/jobs" ? list : back} />;
}

export function DetailLink({jobId, edit = false, ...props}: Omit<ComponentProps<typeof Link>, "href"> & {
  jobId: string; edit?: boolean | "deadline" | "description";
}) {
  const {suffix} = useJobNavigation();
  const anchor = typeof edit === "string" ? "#" + edit : "";
  return <Link href={`/jobs/${jobId}${edit ? "/edit" : ""}${suffix}${anchor}`} {...props} />;
}

export function ForgetWorkspace() {
  useEffect(clearReturns, []);
  return null;
}
