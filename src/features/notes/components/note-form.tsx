"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createNote, type CreateNoteActionState } from "@/features/notes/actions";
import { useDirtyGuard } from "@/hooks/use-dirty-guard";
import { useFormWrite } from "@/hooks/use-form-write";

type NoteFormProps = { jobId: string; draftToken: string; parentUpdatedAt: Date };
const initial: CreateNoteActionState = {};

export function NoteForm({ jobId, draftToken, parentUpdatedAt }: NoteFormProps) {
  const [draft, setDraft] = useState<{ body: string; token: string; parent: Date } | null>(null);
  useDirtyGuard(Boolean(draft?.body), () => setDraft(null));
  const { state, submit, pending } = useFormWrite(createNote, initial, () => setDraft(null));
  const error = state.fieldErrors?.body?.[0];
  useEffect(() => {
    if (state.fieldErrors?.body) document.getElementById("body")?.focus();
  }, [state, pending]);
  return (
    <form
      action={submit}
      className="flex flex-wrap items-end gap-3" aria-busy={pending}
    >
      <input type="hidden" name="intent" value="create-note" />
      <input type="hidden" name="jobId" value={jobId} />
      <input type="hidden" name="draftToken" value={draft?.token ?? draftToken} />
      <input type="hidden" name="parentUpdatedAt" value={(draft?.parent ?? parentUpdatedAt).toISOString()} />
      <div className="min-w-0 grow basis-80">
        <label htmlFor="body" className="sr-only">Add note</label>
        <Textarea
          id="body"
          name="body"
          value={draft?.body ?? ""}
          disabled={pending}
          onChange={(event) => {
            const body = event.currentTarget.value;
            setDraft(body ? { body, token: draft?.token ?? draftToken, parent: draft?.parent ?? parentUpdatedAt } : null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "body-error" : undefined}
          className="mt-0 min-h-20"
          placeholder="Interview notes, recruiter updates or your next step…"
        />
        {error ? <p id="body-error" className="mt-1 text-sm text-destructive">{error}</p> : null}
      </div>
      {state.formError ? (
        <p role="alert" className="text-sm text-destructive">
          {state.formError}{" "}
          <a className="underline" href={`/jobs/${jobId}#body`} target="_blank" rel="noreferrer">Compare in a new tab</a>
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add note"}</Button>
      <span className="sr-only" role="status">{state.saved && !draft && "Note added"}</span>
    </form>
  );
}
