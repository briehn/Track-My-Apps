"use client";

import { ContactStatusForm } from "./contact-status-form";

import { ReminderControl } from "@/features/jobs/components/reminder-control";
import { pauseReasons } from "@/features/jobs/dashboard-focus";
import { isSafeExternalUrl } from "@/lib/url";
import { ChildDeleteDialog } from "@/features/jobs/components/child-delete-dialog";
import { ContactSheet } from "@/features/contacts/components/contact-sheet";
import { jobContactTypeLabels } from "@/features/contacts/options";
import type { JobContact } from "@/features/contacts/queries";
import { dayKey, formatDay } from "@/lib/calendar";

type ContactsListProps = {
  jobId: string;
  today: string;
  status: import("@/features/jobs/status").ApplicationStatus;
  parentUpdatedAt: Date;
  company: string;
  contacts: JobContact[];
};

export function ContactsList({ today, status, jobId, company, contacts, parentUpdatedAt }: ContactsListProps) {
  return (
    <div className="divide-y">
      {contacts.map((contact) => {
        const type = jobContactTypeLabels[contact.contactType];
        const distinctType = contact.title && !type.toLowerCase().split(" / ").includes(contact.title.toLowerCase());
        const profile = contact.profileUrl && isSafeExternalUrl(contact.profileUrl) && contact.profileUrl;
        return (
          <article id={`contact-${contact.id}`} tabIndex={-1} key={contact.id}
            aria-labelledby={`person-${contact.id}`}
            data-day={contact.followUpAt ? dayKey(contact.followUpAt) : ""}
            data-dated={!!contact.followUpAt} className="space-y-3 py-4 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 flex-auto items-start gap-3">
                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold">
                  {contact.name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase()}
                </span>
                <div className="min-w-0">
                  <h3 id={`person-${contact.id}`} className="font-bold"><bdi>{contact.name}</bdi></h3>
                  <p className="text-sm text-muted-foreground">
                    <bdi>{contact.title || type}</bdi>
                    {contact.company && contact.company !== company && <> · <bdi>{contact.company}</bdi></>}
                    {distinctType && <> · {type}</>}
                  </p>
                  {contact.lastContactedAt && <p className="folio-meta mt-1">Last contacted {formatDay(contact.lastContactedAt)}</p>}
                </div>
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-1">
                <ContactStatusForm parentUpdatedAt={parentUpdatedAt} jobId={jobId} contact={contact} />
                <div className="flex items-center gap-1">
                  <ContactSheet status={status} parentUpdatedAt={parentUpdatedAt} jobId={jobId} company={company} contact={contact} />
                  <ChildDeleteDialog kind="contact" label={contact.name} jobId={jobId} id={contact.id}
                    updatedAt={contact.updatedAt} parentUpdatedAt={parentUpdatedAt} />
                </div>
              </div>
            </div>
            <ReminderControl jobId={jobId} updatedAt={contact.updatedAt} today={today}
              label={contact.name} date={contact.followUpAt} contact={{ id: contact.id, parentUpdatedAt }}
              reasons={pauseReasons(status, contact.outreachStatus === "CLOSED")} />
            {(contact.email || profile || contact.relevanceNotes || contact.notes) && (
              <details className="text-sm">
                <summary className="min-h-7 py-1 font-semibold text-accent-foreground hover:underline pointer-coarse:min-h-11">Contact details</summary>
                <dl className="grid grid-cols-1 gap-3 pt-2">
                  {contact.email && <div><dt className="folio-meta">Email</dt><dd><bdi>{contact.email}</bdi></dd></div>}
                  {profile && <div><dt className="folio-meta">Profile</dt>
                    <dd><a className="inline-block min-h-6 max-w-full break-all underline underline-offset-4 hover:text-accent-foreground" href={profile} target="_blank" rel="noreferrer"><bdi>{profile}</bdi> ↗</a></dd></div>}
                  {contact.relevanceNotes && <div><dt className="folio-meta">Connection</dt><dd className="whitespace-pre-wrap" dir="auto">{contact.relevanceNotes}</dd></div>}
                  {contact.notes && <div><dt className="folio-meta">Outreach notes</dt><dd className="whitespace-pre-wrap" dir="auto">{contact.notes}</dd></div>}
                </dl>
              </details>
            )}
          </article>
        );
      })}
    </div>
  );
}
