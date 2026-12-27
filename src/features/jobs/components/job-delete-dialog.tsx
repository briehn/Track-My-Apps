"use client";

import { ReturnField } from "./record-link";

import { useRef, useState, type RefObject } from "react";
import { useFormWrite } from "@/hooks/use-form-write";

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  deleteJob,
  type JobManagementActionState,
} from "@/features/jobs/actions";

type JobDeleteDialogProps = {
  trigger: RefObject<HTMLButtonElement | null>;
  updatedAt: Date;
  company: string;
  jobId: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  title: string;
};

const initialDeleteState: JobManagementActionState = {};

export function JobDeleteDialog(props: JobDeleteDialogProps) {
  return props.open ? <ConfirmJobDelete {...props} /> : null;
}

function ConfirmJobDelete(props: JobDeleteDialogProps) {
  const [{ company, jobId, title, updatedAt }] = useState(props);
  const cancel = useRef<HTMLButtonElement>(null);
  const { state: deleteState, submit: deleteAction, pending: isDeleting } = useFormWrite(
    deleteJob,
    initialDeleteState,
  );

  return (
    <Dialog open onOpenChange={(open) => { if (!isDeleting) props.onOpenChange(open); }}>
      <DialogContent initialFocus={cancel} finalFocus={props.trigger} className="[overflow-wrap:anywhere]">
        <DialogTitle>Delete job<span className="sr-only"> {title} at {company}</span>?</DialogTitle>
        <div className="mt-4 rounded-md border-l-4 border-destructive bg-muted p-3">
          <p className="font-semibold" dir="auto">{title}</p>
          <p className="mt-0.5 text-muted-foreground" dir="auto">{company}</p>
        </div>
        <DialogDescription className="mt-4">
          This permanently deletes the job and its related notes, contacts, and analysis. This action cannot be undone.
        </DialogDescription>

        <form action={deleteAction} className="mt-5 flex flex-wrap justify-end gap-2">
          <ReturnField />
          <input type="hidden" name="intent" value="delete-job" />
          <input type="hidden" name="expectedUpdatedAt" value={updatedAt.toISOString()} />
          <input type="hidden" name="jobId" value={jobId} />
          <input type="hidden" name="confirmDelete" value="on" />
          <DialogClose render={<Button ref={cancel} type="button" variant="secondary" disabled={isDeleting} />}>
            Cancel
          </DialogClose>
          <Button data-leaves-page type="submit" variant="destructive" disabled={isDeleting}>
            {isDeleting ? "Deleting…" : "Delete job"}
          </Button>
        </form>
        {deleteState.formError ? (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {deleteState.formError}
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
