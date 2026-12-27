"use client";

import { useJobNavigation } from "./record-link";

import { useRef, useState } from "react";
import { useJobStage } from "./use-job-stage";
import { restoreDestination, statusLabels, type ApplicationStatus } from "@/features/jobs/status";

import { Button } from "@/components/ui/button";
import { JobDeleteDialog } from "@/features/jobs/components/job-delete-dialog";
type JobManagementActionsProps = {
  company: string;
  jobId: string;
  status: ApplicationStatus;
  previousStatus: ApplicationStatus | null;
  updatedAt: Date;
  title: string;
};

export function JobManagementActions({
  company,
  jobId,
  status,
  previousStatus,
  updatedAt,
  title,
}: JobManagementActionsProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const stageTrigger = useRef<HTMLButtonElement>(null);
  const { back } = useJobNavigation();
  const { state, choose, pending, dialog } = useJobStage({ id: jobId, status, updatedAt }, stageTrigger);
  const archived = status === "ARCHIVED";
  const destination = restoreDestination(previousStatus);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 grow basis-80 text-sm text-muted-foreground">
          {archived
            ? (previousStatus ? "Previous stage · " + statusLabels[previousStatus] + ". " : "Previous stage unknown. ") +
              "Choose a stage and review dates before restoring."
            : "Archiving pauses all dates on this job and its contacts. They stay available in the archive."}
        </p>
        {state.formError && !dialog && (
          <p className="text-sm text-destructive" role="alert">
            {state.formError}{" "}
            <a className="underline" href={`/jobs/${jobId}`} target="_blank" rel="noreferrer">Compare in a new tab</a>
          </p>
        )}
        <Button
          ref={stageTrigger}
          data-leaves-page={archived ? undefined : true}
          type="button"
          variant="secondary"
          disabled={pending || state.conflict}
          onClick={() => archived ? choose(destination) : choose("ARCHIVED", back)}
        >
          {archived ? (pending ? "Checking dates…" : "Restore to " + statusLabels[destination])
            : (pending ? "Archiving…" : "Archive Job")}
        </Button>
        {dialog}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <p className="min-w-0 grow basis-80 text-sm text-muted-foreground">
          Deleting removes the job, contacts, notes and analysis permanently.
        </p>
        <Button
          type="button"
          ref={trigger}
          variant="secondary"
          className="text-destructive"
          onClick={() => setIsDeleteDialogOpen(true)}
        >
          Delete job
        </Button>
      </div>

      <JobDeleteDialog
        trigger={trigger}
        updatedAt={updatedAt}
        company={company}
        jobId={jobId}
        open={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        title={title}
      />
    </div>
  );
}
