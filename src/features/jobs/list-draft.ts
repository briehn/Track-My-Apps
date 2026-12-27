import type { JobListFilters, JobListSort } from "./list-params";
import { statusLabels } from "./status";

export const sortLabels: Record<JobListSort, string> = {
  newest: "Newest",
  deadlineSoonest: "Deadline soonest",
  followUpSoonest: "Job reminder soonest",
};

export const optionLabels = {
  ...statusLabels,
  REMOTE: "Remote", HYBRID: "Hybrid", ONSITE: "Onsite",
  FULL_TIME: "Full-time", PART_TIME: "Part-time", CONTRACT: "Contract",
  INTERNSHIP: "Internship", TEMPORARY: "Temporary",
};

type Chip = { field: Exclude<keyof JobListFilters, "view">; value: string; label: string };

export function appliedChips(filters: JobListFilters): Chip[] {
  const chips: Chip[] = [];
  const query = filters.q.trim();
  if (query) chips.push({ field: "q", value: query, label: "Search: " + query });
  for (const field of ["statuses", "remoteTypes", "employmentTypes"] as const) {
    for (const value of filters[field]) chips.push({ field, value, label: optionLabels[value] });
  }
  if (filters.sort !== "newest") {
    chips.push({ field: "sort", value: filters.sort, label: "Sort: " + sortLabels[filters.sort] });
  }
  return chips;
}

export function removeChip(filters: JobListFilters, { field, value }: Chip): JobListFilters {
  if (field === "q") return { ...filters, q: "" };
  if (field === "sort") return { ...filters, sort: "newest" };
  return { ...filters, [field]: filters[field].filter(item => item !== value) };
}

export function pendingChanges(applied: JobListFilters, draft: JobListFilters) {
  const changes: string[] = [];
  const query = draft.q.trim();
  if (applied.q !== query) {
    changes.push(query ? "Pending search · " + query : "Pending removal · Search: " + applied.q);
  }
  for (const field of ["statuses", "remoteTypes", "employmentTypes"] as const) {
    const prior: readonly string[] = applied[field];
    const next: readonly string[] = draft[field];
    for (const value of applied[field]) {
      if (!next.includes(value)) changes.push("Pending removal · " + optionLabels[value]);
    }
    for (const value of draft[field]) {
      if (!prior.includes(value)) changes.push("Pending addition · " + optionLabels[value]);
    }
  }
  if (applied.sort !== draft.sort) changes.push("Pending sort · " + sortLabels[draft.sort]);
  return changes;
}
