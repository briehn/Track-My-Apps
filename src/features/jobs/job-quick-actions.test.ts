import { describe, expect, it } from "vitest";

import { getJobQuickActions } from "@/features/jobs/job-quick-actions";

const baseJob = {
  id: "job_123",
  company: "Algolia",
  title: "Software Engineer",
  status: "APPLIED" as const,
  previousStatus: null,
  url: "https://jobs.example.com/roles/123",
};

describe("getJobQuickActions", () => {
  it("uses the canonical status set and marks the current status", () => {
    const actions = getJobQuickActions(baseJob);

    expect(actions.statusOptions.map(({ status }) => status)).toEqual([
      "SAVED",
      "APPLIED",
      "INTERVIEWING",
      "OFFER",
      "REJECTED",
      "ARCHIVED",
    ]);
    expect(actions.statusOptions.find(({ status }) => status === "APPLIED")).toEqual({
      status: "APPLIED",
      isCurrent: true,
    });
  });

  it("names the destination, defaulting unknown archive history to Saved", () => {
    expect(getJobQuickActions(baseJob).archiveLabel).toBe("Archive");
    expect(
      getJobQuickActions({ ...baseJob, status: "ARCHIVED" }).archiveLabel,
    ).toBe("Restore to Saved");
    expect(
      getJobQuickActions({ ...baseJob, status: "ARCHIVED", previousStatus: "REJECTED" }).archiveLabel,
    ).toBe("Restore to Rejected");
  });

  it("only exposes safe job-posting URLs", () => {
    expect(getJobQuickActions({ ...baseJob, url: null }).jobPostingUrl).toBeUndefined();
    expect(
      getJobQuickActions({ ...baseJob, url: "javascript:alert(1)" }).jobPostingUrl,
    ).toBeUndefined();
    expect(getJobQuickActions(baseJob).jobPostingUrl).toBe(baseJob.url);
  });
});
