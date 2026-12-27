"use client";

import type { RefObject } from "react";
import { archiveJob, restoreJob, updateJobStatus, type UpdateJobStatusActionState } from "../actions";
import { isApplicationStatus, type ApplicationStatus } from "../status";
import { useDateReview } from "./use-date-review";

type StageTarget = { id: string; status: ApplicationStatus; updatedAt: Date };

async function changeStage(previous: UpdateJobStatusActionState, data: FormData): Promise<UpdateJobStatusActionState> {
  switch (data.get("intent")) {
    case "archive-job": return archiveJob(previous, data);
    case "restore-job": return restoreJob(previous, data);
    default: return updateJobStatus(previous, data);
  }
}

// All stage controls keep their committed value until the guarded write succeeds.
export function useJobStage(job: StageTarget, trigger: RefObject<HTMLElement | null>) {
  const { submit, ...review } = useDateReview(changeStage, trigger);
  function choose(status: string, returnTo?: string) {
    if (!isApplicationStatus(status) || status === job.status) return;
    const intent = status === "ARCHIVED" ? "archive-job"
      : job.status === "ARCHIVED" ? "restore-job" : "update-status";
    const data = new FormData();
    data.set("jobId", job.id);
    data.set("intent", intent);
    data.set("expectedStatus", job.status);
    data.set("expectedUpdatedAt", job.updatedAt.toISOString());
    if (intent !== "archive-job") data.set("status", status);
    if (returnTo) data.set("returnTo", returnTo);
    submit(data);
  }
  return { ...review, choose };
}
