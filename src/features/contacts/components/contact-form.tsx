"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  createJobContact, updateJobContact,
} from "@/features/contacts/actions";
import {
  JOB_CONTACT_TYPES, OUTREACH_STATUSES, jobContactTypeLabels, outreachStatusLabels,
} from "@/features/contacts/options";
import type { JobContact } from "@/features/contacts/queries";
import { useDirtyGuard } from "@/hooks/use-dirty-guard";
import { pauseReasons } from "@/features/jobs/dashboard-focus";
import type { ApplicationStatus } from "@/features/jobs/status";
import { useDateReview } from "@/features/jobs/components/use-date-review";
import { dayKey } from "@/lib/calendar";

type ContactFormProps = {
  status: ApplicationStatus;
  jobId: string;
  defaultCompany: string;
  parentUpdatedAt: Date;
  draftToken?: string;
  contact?: JobContact;
  onBusy: (pending: boolean) => void;
  onDirty: (dirty: boolean) => void;
  onSaved: () => void;
};

const labels = {
  name: "Name",
  contactType: "Contact type",
  title: "Role / title",
  company: "Company",
  profileUrl: "Profile URL",
  email: "Email",
  outreachStatus: "Outreach status",
  lastContactedAt: "Last contacted",
  followUpAt: "Follow-up",
  relevanceNotes: "Why they are relevant",
  notes: "Outreach notes",
};
type Field = keyof typeof labels;
const fields = Object.keys(labels) as Field[];
const selectClass = "folio-field mt-1";

function initialValues(company: string, contact?: JobContact): Record<Field, string> {
  return {
    name: contact?.name ?? "",
    contactType: contact?.contactType ?? "RECRUITER",
    title: contact?.title ?? "",
    company: contact ? contact.company ?? "" : company,
    profileUrl: contact?.profileUrl ?? "",
    email: contact?.email ?? "",
    outreachStatus: contact?.outreachStatus ?? "NOT_CONTACTED",
    lastContactedAt: contact?.lastContactedAt ? dayKey(contact.lastContactedAt) : "",
    followUpAt: contact?.followUpAt ? dayKey(contact.followUpAt) : "",
    relevanceNotes: contact?.relevanceNotes ?? "",
    notes: contact?.notes ?? "",
  };
}

export function ContactForm(props: ContactFormProps) {
  const { jobId, onSaved, onDirty, onBusy } = props;
  // A router refresh must never move an open draft onto another version.
  const [{ status, contact, draftToken, parentUpdatedAt, defaultCompany }] = useState(props);
  const [baseline] = useState(() => initialValues(defaultCompany, contact));
  const [values, setValues] = useState(baseline);
  const reasons = pauseReasons(status, values.outreachStatus === "CLOSED");
  const dirty = fields.some((field) => values[field] !== baseline[field]);
  const ref = useRef<HTMLFormElement>(null);
  const bypass = useDirtyGuard(dirty, () => setValues(baseline));
  const save = useRef<HTMLButtonElement>(null);
  const { state, submit, pending, dialog } = useDateReview(
    contact ? updateJobContact : createJobContact,
    save,
    () => { bypass(); onSaved(); },
  );

  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  useEffect(() => onBusy(pending), [pending, onBusy]);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [state, pending]);

  function field(name: Field) {
    const error = state.fieldErrors?.[name]?.[0];
    const id = `contact-${contact?.id ?? "new"}-${name}`;
    const control = {
      id, name, value: values[name],
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? id + "-error" : undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const value = event.currentTarget.value;
        setValues((current) => ({ ...current, [name]: value }));
      },
    };
    const multiline = name === "relevanceNotes" || name === "notes";
    return (
      <div key={name} className={multiline ? "min-[480px]:col-span-2" : "min-w-0"}>
        <label htmlFor={id} className="text-sm font-semibold">
          {labels[name]}{name === "name" && <span className="folio-meta"> · Required</span>}
        </label>
        {name === "contactType" ? (
          <select {...control} className={selectClass}>
            {JOB_CONTACT_TYPES.map((key) => <option key={key} value={key}>{jobContactTypeLabels[key]}</option>)}
          </select>
        ) : name === "outreachStatus" ? (
          <select {...control} className={selectClass}>
            {OUTREACH_STATUSES.map((key) => <option key={key} value={key}>{outreachStatusLabels[key]}</option>)}
          </select>
        ) : multiline ? (
          <Textarea
            {...control}
            className="min-h-20"
            placeholder={name === "notes" ? "What did you discuss?"
              : "Former colleague, team lead…"}
          />
        ) : (
          <Input
            {...control}
            required={name === "name"}
            autoComplete="off"
            spellCheck={name === "profileUrl" || name === "email" ? false : undefined}
            type={name.endsWith("At") ? "date" : name === "profileUrl" ? "url" : name === "email" ? "email" : "text"}
            placeholder={name === "profileUrl" ? "https://…" : undefined}
          />
        )}
        {name === "contactType" && values.contactType === "ENGINEER" && (
          <p className="folio-meta mt-1">Choose Other for teammates outside engineering.</p>
        )}
        {name === "followUpAt" && values.followUpAt && reasons.length > 0 ? (
          <p className="folio-meta mt-1">Stays paused · {reasons.join(" · ")}</p>
        ) : null}
        {name === "outreachStatus" && values.outreachStatus === "CLOSED" ? (
          <p className="folio-meta mt-1">Closed pauses this person’s follow-up. It does not record outreach.</p>
        ) : null}
        {error ? <p id={id + "-error"} className="mt-1 text-sm text-destructive">{error}</p> : null}
      </div>
    );
  }

  return (
    <form
      ref={ref}
      noValidate
      action={submit}
      className="space-y-4"
    >
      <input type="hidden" name="jobId" value={jobId} />
      <input type="hidden" name="parentUpdatedAt" value={parentUpdatedAt.toISOString()} />
      <input type="hidden" name="intent" value={contact ? "update-contact" : "create-contact"} />
      {contact ? (
        <>
          <input type="hidden" name="contactId" value={contact.id} />
          <input type="hidden" name="expectedUpdatedAt" value={contact.updatedAt.toISOString()} />
        </>
      ) : <input type="hidden" name="draftToken" value={draftToken} />}
      <fieldset disabled={pending} className="grid min-w-0 gap-4 min-[480px]:grid-cols-2">
        <legend className="sr-only">Contact details</legend>
        {fields.slice(0, 6).map(field)}
      </fieldset>
      <fieldset disabled={pending} className="grid min-w-0 gap-4 min-[480px]:grid-cols-2">
        <legend className="mb-2 w-full border-t pt-4 font-bold">Outreach</legend>
        <div className="min-[480px]:col-span-2">{field("outreachStatus")}</div>
        {fields.slice(7).map(field)}
      </fieldset>
      {dialog}
      {state.formError && !dialog ? (
        <p role="alert" className="text-sm text-destructive">
          {state.formError}{" "}
          <a className="underline" href={`/jobs/${jobId}#contacts`} target="_blank" rel="noreferrer">Compare in a new tab</a>
        </p>
      ) : null}
      <Button type="submit" ref={save} disabled={pending}>{pending ? "Saving…" : contact ? "Save contact" : "Add contact"}</Button>
    </form>
  );
}
