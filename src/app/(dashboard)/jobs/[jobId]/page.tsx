import { FragmentFocus } from "@/features/jobs/components/fragment-focus";
import { requireUser } from "@/features/auth/require-user";
import { issueDraft } from "@/lib/writes";
import { BackLink, DetailLink } from "@/features/jobs/components/record-link";
import { notFound } from "next/navigation";

import { ArrowUpRight, Flag } from "lucide-react";
import { ReminderControl } from "@/features/jobs/components/reminder-control";
import { pauseReasons } from "@/features/jobs/dashboard-focus";

import { buttonVariants } from "@/components/ui/button";
import { JobAnalysisCard } from "@/features/job-analysis/components/job-analysis-card";
import {
  hasAnalyzableJobDescription,
  isJobDescriptionTooLong,
} from "@/features/job-analysis/schemas";
import { analysisFreshness } from "@/features/job-analysis/staleness";
import { analysisRevision, guidanceRevision } from "@/features/job-analysis/revision";
import { getAiAvailability } from "@/features/ai-usage/availability";
import { JobManagementActions } from "@/features/jobs/components/job-management-actions";
import { AIInsightsPanel } from "@/features/jobs/components/ai-insights-panel";
import { JobDescription } from "@/features/jobs/components/job-description";
import { JobStatusForm } from "@/features/jobs/components/job-status-form";
import { getJobForCurrentUser, type JobDetail } from "@/features/jobs/queries";
import { NetworkingCard } from "@/features/contacts/components/networking-card";
import { getJobContactsForCurrentUser } from "@/features/contacts/queries";
import { NoteForm } from "@/features/notes/components/note-form";
import { NotesList } from "@/features/notes/components/notes-list";
import { getNotesForJobForCurrentUser } from "@/features/notes/queries";
import { getProfileForCurrentUser } from "@/features/profiles/queries";
import { isSafeExternalUrl } from "@/lib/url";
import { dayKey, formatDay, formatInstant } from "@/lib/calendar";
import { getCalendar } from "@/server/calendar";

type JobDetailPageProps = {
  params: Promise<{
    jobId: string;
  }>;
};

const remoteTypeLabels: Record<NonNullable<JobDetail["remoteType"]>, string> = {
  ONSITE: "Onsite",
  HYBRID: "Hybrid",
  REMOTE: "Remote",
};

const employmentTypeLabels: Record<
  NonNullable<JobDetail["employmentType"]>,
  string
> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACT: "Contract",
  INTERNSHIP: "Internship",
  TEMPORARY: "Temporary",
};

function formatSalary(job: JobDetail) {
  const currency = job.salaryCurrency ?? "USD";

  if (job.salaryMin !== null && job.salaryMax !== null) {
    return `${currency} ${job.salaryMin.toLocaleString()} - ${job.salaryMax.toLocaleString()}`;
  }

  if (job.salaryMin !== null) {
    return `${currency} ${job.salaryMin.toLocaleString()}+`;
  }

  if (job.salaryMax !== null) {
    return `Up to ${currency} ${job.salaryMax.toLocaleString()}`;
  }

  return null;
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="folio-meta">
        {label}
      </dt>
      <dd className="mt-1 text-sm font-semibold" dir="auto">
        {value}
      </dd>
    </div>
  );
}

export const metadata = { title: "Job details | Track My Apps" };

export default async function JobDetailPage({ params }: JobDetailPageProps) {
  const { jobId } = await params;
  const user = await requireUser();
  const { zone, today } = await getCalendar();
  const [job, notes, profile, contacts, availability] = await Promise.all([
    getJobForCurrentUser(jobId),
    getNotesForJobForCurrentUser(jobId),
    getProfileForCurrentUser(),
    getJobContactsForCurrentUser(jobId),
    getAiAvailability(),
  ]);

  if (!job) {
    notFound();
  }

  const safeJobUrl = job.url && isSafeExternalUrl(job.url) ? job.url : null;
  const analysis = job.analysis;
  const freshness = analysis && analysisFreshness(job.description, analysis.sourceDescriptionHash);
  const descriptionError = !hasAnalyzableJobDescription(job.description)
    ? "Add a fuller description."
    : isJobDescriptionTooLong(job.description)
      ? "Shorten this " + job.description.length.toLocaleString("en-US") + "-character description."
      : null;
  const reasons = pauseReasons(job.status);
  const deadline = job.deadline && dayKey(job.deadline);
  const salary = formatSalary(job);
  const saved = formatInstant(job.createdAt, zone);
  const updated = formatInstant(job.updatedAt, zone);
  return (
    <div className="space-y-5">
      <FragmentFocus />
      <BackLink />
      <div className="flex flex-wrap items-center gap-3 min-[961px]:gap-5">
        <div className="min-w-0 grow basis-96 space-y-1">
          <h1 className="folio-identity" data-role><bdi>{job.title}</bdi></h1>
          <p className="text-muted-foreground">
            <strong className="text-foreground"><bdi>{job.company}</bdi></strong>
            {job.location && <> · <bdi>{job.location}</bdi></>}
            {job.remoteType && " · " + remoteTypeLabels[job.remoteType]}
            {job.employmentType && " · " + employmentTypeLabels[job.employmentType]}
            {safeJobUrl && (
              <a className="ml-3 inline-flex min-h-7 items-center gap-1 text-sm font-semibold text-accent-foreground underline underline-offset-4 hover:text-foreground pointer-coarse:min-h-11"
                href={safeJobUrl} target="_blank" rel="noreferrer">
                Open posting <ArrowUpRight size={16} aria-hidden />
              </a>
            )}
          </p>
        </div>
        <div className="min-w-0 max-w-full">
          <JobStatusForm previousStatus={job.previousStatus} updatedAt={job.updatedAt} jobId={job.id} currentStatus={job.status} />
        </div>
        <DetailLink edit jobId={job.id} className={buttonVariants({variant:"secondary"})}>Edit job</DetailLink>
      </div>
      <div className="grid items-start gap-5 min-[731px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] min-[961px]:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <section aria-label="Job dates" className="grid min-w-0 gap-5 rounded-lg bg-card p-4 min-[961px]:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] min-[961px]:p-5">
            <div id="deadline" tabIndex={-1} data-day={deadline ?? ""} data-dated={!!deadline}>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-deadline"><Flag size={16} className="shrink-0" aria-hidden="true" />Application deadline</h2>
              <p className="mt-1 text-base leading-6">
                {job.deadline ? <time className="font-bold" dateTime={deadline ?? undefined}>{formatDay(job.deadline)}</time> : <span className="text-sm text-muted-foreground">Not set</span>}
                {deadline && deadline < today ? " · Past" : deadline === today ? " · Today" : ""}
              </p>
              {!!reasons.length && <p className="folio-meta">Stays paused · {reasons.join(" and ")}</p>}
              <div className="mt-2 flex">
                <DetailLink className={buttonVariants({ variant: "outline" })} edit="deadline" jobId={job.id}>
                  {deadline ? "Edit deadline" : "Set deadline"}
                </DetailLink>
              </div>
            </div>
            <ReminderControl jobId={job.id} label={job.title + " at " + job.company}
              date={job.followUpAt} updatedAt={job.updatedAt} today={today} reasons={reasons} />
          </section>
          <NetworkingCard today={today} status={job.status} parentUpdatedAt={job.updatedAt}
            draftToken={issueDraft(user.id, "contact", job.id)}
            jobId={job.id} company={job.company} title={job.title} contacts={contacts} />
          <section aria-labelledby="notes" className="space-y-3 rounded-lg bg-card p-4 min-[961px]:p-5">
            <h2 className="folio-section" id="notes" tabIndex={-1}>
              Notes {notes.length > 0 && <span className="folio-meta ml-1">{notes.length}</span>}
            </h2>
            <NoteForm
              jobId={job.id}
              parentUpdatedAt={job.updatedAt}
              draftToken={issueDraft(user.id, "note", job.id)}
            />
            {notes.length > 0 && (
              <NotesList parentUpdatedAt={job.updatedAt} jobId={job.id} notes={notes} zone={zone} />
            )}
          </section>
        </div>
        <section aria-label="Job details" className="min-w-0 space-y-5 rounded-lg bg-card p-4 min-[961px]:p-5">
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-4">
            {salary && <DetailItem label="Salary" value={salary} />}
            {job.source && <DetailItem label="Source" value={job.source} />}
            <DetailItem label="Saved" value={saved} />
            {updated !== saved && <DetailItem label="Updated" value={updated} />}
            {job.appliedAt && <DetailItem label="Applied" value={formatInstant(job.appliedAt, zone)} />}
          </dl>
          {job.description ? (
            <div className="space-y-2">
              <h2 className="folio-section">Job description</h2>
              <JobDescription description={job.description} jobId={job.id} />
            </div>
          ) : (
            <DetailLink edit="description" jobId={job.id} className="inline-flex min-h-9 items-center text-sm font-semibold text-accent-foreground underline underline-offset-4 hover:text-foreground pointer-coarse:min-h-11">
              Add job description
            </DetailLink>
          )}
        </section>
      </div>
      <details className="rounded-lg bg-card" id="guidance" tabIndex={-1}>
        <summary className="folio-section rounded-lg p-4 hover:text-accent-foreground min-[961px]:px-5">
          Optional AI insights
          {analysis && <span className="folio-meta ml-2">Saved analysis</span>}
        </summary>
        <div className="px-4 pb-4 min-[961px]:px-5 min-[961px]:pb-5">
          <AIInsightsPanel
            key={job.id}
            jobId={job.id}
            availability={availability}
            freshness={freshness}
            descriptionError={descriptionError}
            analysisVersion={analysisRevision(user.id, job)}
            guidanceVersion={guidanceRevision(user.id, job, profile)}
            hasProfile={Boolean(profile)}
            hasResumeText={Boolean(profile?.resumeText?.trim())}
            analysisContent={analysis && (
              <JobAnalysisCard key="saved-analysis" zone={zone} analysis={{
                summary: analysis.summary, requiredSkills: analysis.requiredSkills,
                preferredSkills: analysis.preferredSkills, responsibilities: analysis.responsibilities,
                keywords: analysis.keywords, seniorityLevel: analysis.seniorityLevel, updatedAt: analysis.updatedAt,
              }} />
            )}
          />
        </div>
      </details>
      <section className="space-y-3 border-t pt-4">
        <h2 className="folio-section">Manage job</h2>
            <JobManagementActions
              company={job.company}
              jobId={job.id}
              status={job.status}
              previousStatus={job.previousStatus}
              updatedAt={job.updatedAt}
              title={job.title}
            />
      </section>
    </div>
  );
}
