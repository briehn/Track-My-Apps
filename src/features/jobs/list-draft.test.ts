import { expect, it } from "vitest";
import { appliedChips, pendingChanges, removeChip } from "./list-draft";
import { normalizeJobsSearchParams } from "./list-params";

const filters = normalizeJobsSearchParams({
  q: "Harbor", statuses: "APPLIED,OFFER", remoteTypes: "REMOTE", sort: "followUpSoonest",
});

it("compares normalized sets and trimmed search", () => {
  const reordered = { ...filters, q: " Harbor ", statuses: [...filters.statuses].reverse() };
  expect(pendingChanges(filters, reordered)).toEqual([]);
});

it("names removals, additions, search and sort changes explicitly", () => {
  expect(pendingChanges(filters, {
    ...filters, q: "", remoteTypes: [], employmentTypes: ["TEMPORARY"], sort: "newest",
  })).toEqual([
    "Pending removal · Search: Harbor",
    "Pending removal · Remote",
    "Pending addition · Temporary",
    "Pending sort · Newest",
  ]);
});

it("removes only the chosen chip from applied and pending selections", () => {
  const applied = appliedChips(filters);
  const draft = normalizeJobsSearchParams({ statuses: "OFFER,APPLIED,SAVED", q: "different" });
  const chip = applied.find(item => item.label === "Applied")!;
  expect(removeChip(filters, chip)).toEqual({ ...filters, statuses: ["OFFER"] });
  expect(removeChip(draft, chip)).toEqual({ ...draft, statuses: ["OFFER", "SAVED"] });
  expect(removeChip(draft, applied[0]).q).toBe("");
  expect(removeChip(filters, applied.at(-1)!).sort).toBe("newest");
});
