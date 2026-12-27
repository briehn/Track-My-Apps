import { ArrowUpRight } from "lucide-react";
import { ContactSheet } from "@/features/contacts/components/contact-sheet";
import { ContactsList } from "@/features/contacts/components/contacts-list";
import { getNetworkingSearchSuggestions, getWebSearchUrl } from "@/features/contacts/search-suggestions";
import type { JobContact } from "@/features/contacts/queries";

type NetworkingCardProps = {
  jobId: string;
  today: string;
  status: import("@/features/jobs/status").ApplicationStatus;
  parentUpdatedAt: Date;
  draftToken: string;
  company: string;
  title: string;
  contacts: JobContact[];
};

export function NetworkingCard({ today, status, jobId, parentUpdatedAt, draftToken, company, title, contacts }: NetworkingCardProps) {
  const suggestions = getNetworkingSearchSuggestions(company, title);

  return (
    <section aria-labelledby="contacts" className="space-y-3 rounded-lg bg-card p-4 min-[961px]:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="contacts" tabIndex={-1} className="folio-section">
          Contacts {contacts.length > 0 && <span className="folio-meta ml-1">{contacts.length}</span>}
        </h2>
        <ContactSheet status={status} draftToken={draftToken} parentUpdatedAt={parentUpdatedAt} jobId={jobId} company={company} />
      </div>
      {contacts.length ? (
        <ContactsList today={today} status={status} parentUpdatedAt={parentUpdatedAt} jobId={jobId} company={company} contacts={contacts} />
      ) : (
        <p className="text-sm text-muted-foreground">Add a recruiter or teammate to track conversations and set individual follow-ups.</p>
      )}
      <details className="text-sm">
        <summary className="min-h-7 py-1 font-semibold text-accent-foreground hover:underline pointer-coarse:min-h-11">Find people at <bdi>{company}</bdi></summary>
        <p className="mt-2 text-muted-foreground">
          Each link searches Google for <bdi>{company}</bdi> and <bdi>{title}</bdi> in a new tab. You decide whom to contact.
        </p>
        <div className="mt-2 flex flex-wrap gap-x-5">
          {suggestions.map(({ contactType, label, query }) => (
            <a key={contactType} href={getWebSearchUrl(query)} target="_blank" rel="noreferrer"
              className="inline-flex min-h-9 items-center gap-1 font-semibold underline underline-offset-4 hover:text-accent-foreground pointer-coarse:min-h-11">
              {label} <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          ))}
        </div>
      </details>
    </section>
  );
}
