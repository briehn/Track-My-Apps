"use client";

import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { deleteJobContact } from "@/features/contacts/actions";
import { deleteNote } from "@/features/notes/actions";
import { useFormWrite } from "@/hooks/use-form-write";

type Target = {
  kind: "contact" | "note";
  label: string;
  jobId: string;
  id: string;
  updatedAt: Date;
  parentUpdatedAt: Date;
};

export function ChildDeleteDialog(props: Target) {
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [target, setTarget] = useState<Target>();
  const { kind, label } = props;
  const { submit, pending, state } = useFormWrite(kind === "note" ? deleteNote : deleteJobContact, {}, () => {
    setTarget(undefined);
    requestAnimationFrame(() => document.getElementById(kind === "note" ? "body" : "contacts")?.focus());
  });

  return (
    <>
      <Button
        type="button"
        ref={trigger}
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete ${kind} ${label}`}
        onClick={() => setTarget(props)}
        title={`Delete ${kind}`}
        className="text-destructive hover:bg-muted"
      >
        <Trash2 aria-hidden="true" />
      </Button>
      <Dialog open={Boolean(target)} onOpenChange={(open) => { if (!pending && !open) setTarget(undefined); }}>
        <DialogContent initialFocus={cancel} finalFocus={trigger} className="[overflow-wrap:anywhere]">
          <DialogTitle className="break-words">Delete {kind} “<bdi>{target?.label}</bdi>”?</DialogTitle>
          <DialogDescription className="mt-3">
            This permanently removes this {kind}{kind === "contact" ? " and its outreach details" : ""}.
            The job stays in your tracker. This cannot be undone.
          </DialogDescription>
          <form
            action={submit}
            className="mt-5 flex flex-wrap justify-end gap-2"
          >
            <input type="hidden" name="intent" value={`delete-${kind}`} />
            <input type="hidden" name="jobId" value={target?.jobId ?? ""} />
            <input type="hidden" name={kind + "Id"} value={target?.id ?? ""} />
            <input type="hidden" name="parentUpdatedAt" value={target?.parentUpdatedAt.toISOString() ?? ""} />
            <input type="hidden" name="expectedUpdatedAt" value={target?.updatedAt.toISOString() ?? ""} />
            <input type="hidden" name="confirmDelete" value="on" />
            <DialogClose render={<Button ref={cancel} type="button" variant="secondary" disabled={pending} />}>
              Cancel
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Deleting…" : `Delete ${kind}`}
            </Button>
          </form>
          {state.formError ? <p className="mt-3 text-destructive" role="alert">{state.formError}</p> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
