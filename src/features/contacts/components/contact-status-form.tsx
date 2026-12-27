"use client";

import { useRef } from "react";
import { updateOutreachStatus } from "@/features/contacts/actions";
import { OUTREACH_STATUSES, outreachStatusLabels } from "@/features/contacts/options";
import type { JobContact } from "@/features/contacts/queries";
import { useDateReview } from "@/features/jobs/components/use-date-review";

export function ContactStatusForm({ jobId, contact, parentUpdatedAt }: {
  jobId: string; contact: JobContact; parentUpdatedAt: Date;
}) {
  const trigger = useRef<HTMLSelectElement>(null);
  const { state, submit, pending, dialog } = useDateReview(updateOutreachStatus, trigger);
  return (
    <form method="post" onSubmit={(event) => event.preventDefault()} className="flex min-w-0 flex-wrap items-center gap-2">
      <input type="hidden" name="intent" value="update-outreach" />
      <input type="hidden" name="expectedUpdatedAt" value={contact.updatedAt.toISOString()} />
      <input type="hidden" name="parentUpdatedAt" value={parentUpdatedAt.toISOString()} />
      <input type="hidden" name="expectedOutreachStatus" value={contact.outreachStatus} />
      <input type="hidden" name="jobId" value={jobId} />
      <input type="hidden" name="contactId" value={contact.id} />
      <label htmlFor={`contact-${contact.id}-status`} className="sr-only">Outreach status for {contact.name}</label>
      <select ref={trigger} id={`contact-${contact.id}-status`} name="outreachStatus"
        value={contact.outreachStatus} disabled={pending} className="folio-field max-w-[12em] font-medium"
        onChange={(event) => submit(new FormData(event.currentTarget.form!))}>
        {OUTREACH_STATUSES.map((status) => <option key={status} value={status}>{outreachStatusLabels[status]}</option>)}
      </select>
      {pending && <span className="folio-meta" role="status">Updating…</span>}
      {state.formError && !dialog ? <p className="text-sm text-destructive" role="alert">{state.formError}</p> : null}
      {dialog}
    </form>
  );
}
