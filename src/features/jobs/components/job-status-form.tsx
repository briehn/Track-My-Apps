"use client";

import { useRef } from "react";
import { stageStyles } from "./stage-label";
import { useJobStage } from "./use-job-stage";

import type { JobDetail } from "@/features/jobs/queries";
import { applicationStatusOptions, statusLabels } from "@/features/jobs/status";

type JobStatusFormProps = {
  jobId: string;
  updatedAt: Date;
  currentStatus: JobDetail["status"];
  previousStatus: JobDetail["previousStatus"];
};

export function JobStatusForm({
  jobId,
  currentStatus,
  previousStatus,
  updatedAt,
}: JobStatusFormProps) {
  const [Icon, tone] = stageStyles[currentStatus];
  const trigger = useRef<HTMLSelectElement>(null);
  const { state, choose, pending, dialog } = useJobStage({ id: jobId, status: currentStatus, updatedAt }, trigger);

  return (
    <div className="max-w-[19rem] space-y-1">
      <label htmlFor="status" className="sr-only">
        Application status
      </label>
      <div className="relative">
        <Icon aria-hidden="true" className={`pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 ${tone}`} />
        <select
          ref={trigger}
          id="status"
          name="status"
          value={currentStatus}
          disabled={pending || state.conflict}
          onChange={(event) => choose(event.currentTarget.value)}
          className="folio-field pl-9 font-semibold"
        >
          {applicationStatusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {currentStatus === "ARCHIVED" && (
        <p className="folio-meta">{previousStatus ? "Previous stage · " + statusLabels[previousStatus] : "Previous stage unknown."}</p>
      )}
      {currentStatus === "ARCHIVED" || currentStatus === "REJECTED" ? (
        <p className="folio-meta">Dates stay paused. Review them before reopening this job.</p>
      ) : null}
      {pending ? (
        <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
          {currentStatus === "ARCHIVED" ? "Checking dates…" : "Updating status…"}
        </p>
      ) : null}
      {dialog}
      {state.formError && !dialog ? (
        <p className="text-sm text-destructive" role="alert">
          {state.formError}{" "}
          <a className="underline" href={`/jobs/${jobId}`} target="_blank" rel="noreferrer">Compare in a new tab</a>
        </p>
      ) : null}
    </div>
  );
}
