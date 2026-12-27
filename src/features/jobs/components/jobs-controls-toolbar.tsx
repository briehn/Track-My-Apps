"use client";

import { Layers, Search, SlidersHorizontal, Table2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { appliedChips, pendingChanges, removeChip, sortLabels } from "@/features/jobs/list-draft";
import {
  buildJobsQueryString, normalizeJobsSearchParams,
  type JobListFilters, type JobListLayout, type JobListSort,
} from "@/features/jobs/list-params";
import { JobsFilterToolbar } from "./jobs-filter-toolbar";

type Props = {
  applied: JobListFilters;
  layout: JobListLayout;
  counts: Record<JobListFilters["view"], number>;
  resultCount: number;
  children: ReactNode;
};

function listHref(filters: JobListFilters, layout: JobListLayout) {
  return "/jobs" + buildJobsQueryString(filters, undefined, { layout });
}

export function JobsControlsToolbar({ applied, layout, counts, resultCount, children }: Props) {
  const router = useRouter();
  const [loading, start] = useTransition();
  const search = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const focus = useRef<"search" | number | null>(null);
  const secondaryCount = applied.statuses.length + applied.remoteTypes.length + applied.employmentTypes.length;
  const [expanded, setExpanded] = useState(secondaryCount > 0);

  // A local navigation carries only compatible draft edits to its exact destination.
  // Back/Forward and links from outside this toolbar always start from the URL.
  const href = listHref(applied, layout);
  const [edit, setEdit] = useState({ source: href, target: href, draft: applied });
  if (edit.source !== href) {
    setEdit({ source: href, target: href, draft: edit.target === href ? edit.draft : applied });
  }
  const draft = edit.draft;
  const active = appliedChips(applied);
  const pending = pendingChanges(applied, draft);
  const table = layout === "table";
  const nextLayout = table ? "cards" : "table";

  useLayoutEffect(() => {
    if (loading || focus.current === null) return;
    const buttons = chips.current?.querySelectorAll("button");
    const element = focus.current === "search" ? search.current
      : buttons?.[focus.current] ?? buttons?.[focus.current - 1] ?? toggle.current;
    focus.current = null;
    element?.focus();
  }, [href, loading]);

  function change(next: JobListFilters) {
    if (!loading) setEdit({ source: href, target: href, draft: next });
  }

  function switchView(target: string, nextDraft: JobListFilters) {
    if (loading || target === href) return;
    setEdit({ source: href, target, draft: nextDraft });
    start(() => router.push(target, { scroll: false }));
  }

  function update(filters: JobListFilters, nextDraft: JobListFilters, restore: "search" | number) {
    if (loading) return;
    const target = listHref(filters, layout);
    setEdit({ source: href, target, draft: nextDraft });
    if (target === href) {
      search.current?.focus();
      return;
    }
    focus.current = restore;
    start(() => router.replace(target, { scroll: false }));
  }

  return (
    <div id="jobs-controls" className="space-y-3 text-sm font-medium" aria-busy={loading}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <h1 className="folio-title">Jobs</h1>
        <nav aria-label="Job scope" className="flex flex-wrap gap-0.5 rounded-lg bg-muted p-0.5 max-[730px]:order-last max-[730px]:w-full">
          {(["active", "archived"] as const).map(view => {
            const current = applied.view === view;
            const target = listHref(current ? applied : { ...applied, view, statuses: [] }, layout);
            return (
              <Link
                key={view}
                href={target}
                scroll={false}
                onNavigate={event => {
                  event.preventDefault();
                  switchView(target, { ...draft, view, statuses: [] });
                }}
                aria-current={current ? "page" : undefined}
                className="flex min-h-8 flex-auto items-center justify-center gap-1 rounded-md px-3 font-semibold text-muted-foreground hover:underline aria-[current=page]:bg-card aria-[current=page]:ring-1 aria-[current=page]:ring-border aria-[current=page]:shadow-xs aria-[current=page]:text-foreground pointer-coarse:min-h-11"
              >
                {view === "active" ? "Active" : "Archived"} {counts[view]}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
          <Link
            className="hidden min-h-10 items-center gap-2 rounded-md px-3 hover:bg-muted min-[856px]:flex"
            href={listHref(applied, nextLayout)}
            scroll={false}
            onNavigate={event => {
              event.preventDefault();
              switchView(listHref(applied, nextLayout), draft);
            }}
            aria-label={"Show " + nextLayout}
            title={"Show " + nextLayout}
          >
            {table ? <Layers size={18} aria-hidden /> : <Table2 size={18} aria-hidden />}
            {table ? "Cards" : "Table"}
          </Link>
          {children}
        </div>
      </div>
      <form
        className="space-y-2"
        onSubmit={event => {
          event.preventDefault();
          if (!pending.length) return;
          const next = { ...draft, q: draft.q.trim() };
          update(next, next, "search");
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative w-full min-[731px]:w-[min(35%,390px)]">
            <span className="sr-only">Search company or role</span>
            <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" id="q" name="q" ref={search} className="mt-0 pl-9"
              placeholder="Search company or role" value={draft.q}
              onChange={event => change({ ...draft, q: event.currentTarget.value })}
            />
          </label>
          <Button
            type="button"
            ref={toggle}
            variant="secondary"
            className="min-h-10 max-sm:gap-1 max-sm:px-1.5"
            aria-expanded={expanded}
            aria-controls="secondary-filters-panel"
            onClick={() => setExpanded(open => !open)}
          >
            <SlidersHorizontal aria-hidden /> Filters{secondaryCount > 0 ? " · " + secondaryCount : ""}
          </Button>
          <label className="min-w-0 max-w-full max-[730px]:flex-auto">
            <span className="sr-only">Sort</span>
            <select id="sort" name="sort" className="folio-field field-sizing-content min-w-32 max-w-full max-sm:px-1" value={draft.sort}
              onChange={event => change({ ...draft, sort: event.currentTarget.value as JobListSort })}
            >
              {Object.entries(sortLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <p id="results" tabIndex={-1} role="status" className="ml-auto text-muted-foreground max-[730px]:text-[0.8125rem]">
            {loading ? "Updating…" : resultCount + (resultCount === 1 ? " result" : " results")}
          </p>
        </div>
        <div id="secondary-filters-panel" hidden={!expanded}>
          <JobsFilterToolbar draft={draft} onChange={change} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1" hidden={!active.length && !pending.length}>
          {active.length > 0 && (
            <div ref={chips} className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="folio-meta">Applied</span>
              {active.map((chip, index) => (
                <button
                  key={chip.field + ":" + chip.value}
                  type="button"
                  aria-label={"Remove " + chip.label + " filter"}
                  className="inline-flex min-h-8 min-w-0 max-w-full items-center gap-2 rounded-md border bg-muted px-2.5 py-1 text-left font-semibold hover:underline pointer-coarse:min-h-11"
                  onClick={() => update(removeChip(applied, chip), removeChip(draft, chip), index)}
                >
                  <bdi className="min-w-0 wrap-anywhere">{chip.label}</bdi>
                  <X aria-hidden size={16} className="shrink-0" />
                </button>
              ))}
            </div>
          )}
          {(active.length > 0 || pending.length > 0) && (
            <Button type="button" variant="ghost" aria-label="Clear filters" className="px-1 text-accent-foreground underline"
              onClick={() => {
                const cleared = normalizeJobsSearchParams({ status: applied.view });
                update(cleared, cleared, "search");
              }}
            >
              Clear
            </Button>
          )}
          <div role="status" className="ml-auto min-w-0 border-l-2 border-deadline pl-3 text-deadline empty:hidden max-[730px]:w-full">
            {draft.sort !== applied.sort && <p className="text-muted-foreground">Applied sort · {sortLabels[applied.sort]}</p>}
            {pending.map(label => <p key={label} className="font-semibold wrap-anywhere"><bdi>{label}</bdi></p>)}
          </div>
          {pending.length > 0 && (
            <>
              <Button type="button" variant="ghost" className="max-[730px]:ml-auto"
                onClick={() => { change(applied); toggle.current?.focus(); }}
              >
                Discard
              </Button>
              <Button type="submit" disabled={loading}>{loading ? "Applying…" : "Apply"}</Button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
