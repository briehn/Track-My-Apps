"use client";

import { useJobNavigation } from "./record-link";

import { useRef, useState, type RefObject } from "react";
import { useJobStage } from "./use-job-stage";
import { Menu } from "@base-ui/react/menu";
import {
  ArchiveIcon,
  CheckIcon,
  ChevronRightIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";

import { JobDeleteDialog } from "@/features/jobs/components/job-delete-dialog";
import {
  getJobQuickActions,
  type JobQuickActionTarget,
} from "@/features/jobs/job-quick-actions";
import { restoreDestination, statusLabels } from "@/features/jobs/status";

type JobQuickActionsProps = {
  job: JobQuickActionTarget & { updatedAt: Date };
};

const menuItemClassName = "folio-item";

export function JobQuickActions({ job }: JobQuickActionsProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  // Keep the trigger interactive, but set up writes only for menus someone uses.
  // Keep them mounted after closing so pending writes and date reviews survive.
  const [activated, setActivated] = useState(false);

  return (
    <div className="relative flex justify-end">
      <Menu.Root modal={false} onOpenChange={open => { if (open) setActivated(true); }}>
        <Menu.Trigger
          ref={trigger}
          aria-label={`Actions for ${job.title} at ${job.company}`}
          className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground pointer-coarse:size-11"
        >
          <EllipsisIcon aria-hidden="true" className="size-4" />
        </Menu.Trigger>
        {activated && <ActionMenu job={job} trigger={trigger} />}
      </Menu.Root>
    </div>
  );
}

function ActionMenu({ job, trigger }: JobQuickActionsProps & {
  trigger: RefObject<HTMLButtonElement | null>;
}) {
  const { suffix } = useJobNavigation();
  const quickActions = getJobQuickActions(job);
  const { state, choose, pending, dialog } = useJobStage(job, trigger);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const formError = state.formError;

  return (
    <>
      <Menu.Portal>
        <Menu.Positioner className="z-50" side="bottom" align="end" sideOffset={6}>
          <Menu.Popup className="folio-menu">
            <Menu.SubmenuRoot>
              <Menu.SubmenuTrigger className={menuItemClassName}>
                Change status
                <ChevronRightIcon aria-hidden="true" className="ml-auto size-4" />
              </Menu.SubmenuTrigger>
              <Menu.Portal>
                <Menu.Positioner className="z-50" side="right" align="start" sideOffset={4}>
                  <Menu.Popup className="folio-menu">
                    {quickActions.statusOptions.map(({ status, isCurrent }) => (
                      <Menu.Item
                        key={status}
                        nativeButton
                        disabled={isCurrent || pending || state.conflict}
                        onClick={() => choose(status)}
                        render={<button type="button" className={menuItemClassName} />}
                      >
                        <span>{statusLabels[status]}</span>
                        {isCurrent ? (
                          <span className="ml-auto flex items-center gap-1 folio-meta">
                            <CheckIcon aria-hidden="true" className="size-3.5" />
                            Current
                          </span>
                        ) : null}
                      </Menu.Item>
                    ))}
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.SubmenuRoot>

            <Menu.LinkItem
              href={`/jobs/${job.id}/edit${suffix}`}
              className={menuItemClassName}
              closeOnClick
            >
              <PencilIcon aria-hidden="true" className="size-4" />
              Edit job
            </Menu.LinkItem>

            {quickActions.jobPostingUrl ? (
              <Menu.LinkItem
                href={quickActions.jobPostingUrl}
                target="_blank"
                rel="noreferrer"
                className={menuItemClassName}
                closeOnClick
              >
                <ExternalLinkIcon aria-hidden="true" className="size-4" />
                Open job posting
              </Menu.LinkItem>
            ) : null}

            <Menu.Separator className="my-1 h-px bg-border" />

            <Menu.Item
              nativeButton
              disabled={pending || state.conflict}
              onClick={() => choose(job.status === "ARCHIVED" ? restoreDestination(job.previousStatus) : "ARCHIVED")}
              render={<button type="button" className={menuItemClassName} />}
            >
              <ArchiveIcon aria-hidden="true" className="size-4" />
              {quickActions.archiveLabel}
            </Menu.Item>

            <Menu.Separator className="my-1 h-px bg-border" />
            <Menu.Item
              nativeButton
              onClick={() => setIsDeleteDialogOpen(true)}
              render={
                <button
                  type="button"
                  className="folio-item text-destructive"
                />
              }
            >
              <Trash2Icon aria-hidden="true" className="size-4" />
              Delete
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
      {dialog}
      {pending && !dialog && <span role="status" className="sr-only">Checking status…</span>}
      {formError && !dialog ? (
        <p
          role="alert"
          className="absolute top-full right-0 z-40 mt-1 w-56 rounded-md border bg-card p-2 text-sm text-destructive shadow-md"
        >
          {formError}{" "}
          <a className="underline" href={`/jobs/${job.id}`} target="_blank" rel="noreferrer">Compare in a new tab</a>
        </p>
      ) : null}
      <JobDeleteDialog
        trigger={trigger}
        updatedAt={job.updatedAt}
        company={job.company}
        jobId={job.id}
        open={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        title={job.title}
      />
    </>
  );
}
