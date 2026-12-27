import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Clock3, Flag } from "lucide-react";
import { JobSnapshot } from "@/features/jobs/components/application-pipeline";
import { DashboardFocusSummary } from "@/features/jobs/components/dashboard-focus-summary";
import { FirstJob } from "@/features/jobs/components/first-job";
import { FragmentFocus } from "@/features/jobs/components/fragment-focus";
import { getDashboardSummaryForCurrentUser } from "@/features/jobs/dashboard-queries";
import { requireUser } from "@/features/auth/require-user";
import { issueDraft } from "@/lib/writes";
import { formatDay } from "@/lib/calendar";

type Props = { searchParams: Promise<{kind?: string}> };

export const metadata = { title: "Agenda | Track My Apps" };

export default async function Dashboard({ searchParams }: Props) {
  const [summary, {kind}, user] = await Promise.all([getDashboardSummaryForCurrentUser(), searchParams, requireUser()]);
  const { calendar, total, agenda, note, recentJobs, prep } = summary;
  const { closing, nearest, week } = agenda;
  const date = new Intl.DateTimeFormat("en-US", {
    weekday: "long", month: "long", day: "numeric", timeZone: calendar.zone,
  }).format(calendar.now);
  const year = calendar.today.slice(0, 4);
  if (!total) return (
    <div className="mx-auto max-w-[58rem]">
      <div className="grid items-center gap-6 min-[731px]:grid-cols-2 min-[731px]:gap-14 min-[731px]:py-16">
        <div>
          <Image src="/folio/files.svg" alt="" width={176} height={120} className="mb-6 max-[730px]:w-28" />
          <h1 className="folio-identity mb-3">Start with one job</h1>
          <p className="max-w-[40ch] text-base text-muted-foreground">
            Save the company and role now. Add a deadline, a contact or a note whenever you’re ready.
          </p>
        </div>
        <FirstJob token={issueDraft(user.id, "job")} />
      </div>
      <details className="mt-4">
        <summary className="py-2 text-sm font-semibold hover:underline">Explore job stages</summary>
        <JobSnapshot summary={summary} />
      </details>
    </div>
  );
  const nextDate = nearest && formatDay(nearest.date);
  return (
    <>
      <FragmentFocus />
      <div className="mb-4 grid items-center gap-x-4 gap-y-1 min-[961px]:grid-cols-[1fr_auto]">
        <h1 className="folio-identity" id="agenda" tabIndex={-1}>{date}</h1>
        <p className="flex flex-wrap gap-x-1 text-sm text-muted-foreground min-[961px]:justify-end">
          <span>{year}</span>
          {agenda.live.length > 0 && <span>· {agenda.live.length} {agenda.live.length === 1 ? "commitment" : "commitments"}</span>}
          {agenda.due > 0 && <span>· {agenda.due} due today</span>}
          {agenda.overdue > 0 && <span>· <strong className="text-destructive">{agenda.overdue} overdue</strong></span>}
        </p>
        <div className="folio-meta flex flex-wrap items-center gap-x-4 max-[960px]:order-last empty:hidden min-[961px]:col-start-1">
          {closing > 0 && <a className="inline-flex min-h-7 items-center gap-1.5 font-semibold text-deadline underline-offset-4 hover:underline" href={"/dashboard?kind=deadline#entry-" + agenda.live[0].key}>
            <Flag size={15} aria-hidden />{closing} closing today
          </a>}
          {nearest && nextDate && <>
            <a className="inline-flex min-h-7 items-center max-[730px]:order-last text-deadline underline decoration-from-font underline-offset-4 hover:decoration-2" href={"/dashboard?kind=deadline#entry-" + nearest.key}>
              <span>Next deadline · <bdi>{nearest.job.company}</bdi> · <time dateTime={nearest.day} aria-label={nextDate}>{nearest.day.startsWith(year) ? nextDate.split(",")[0] : nextDate}</time></span>
            </a>
            {week > 0 && <span>{week} in the next 7 days</span>}
          </>}
        </div>
        <div className="folio-meta flex flex-wrap items-center justify-between gap-x-2 min-[961px]:col-start-2 min-[961px]:justify-end">
          <span className="inline-flex items-center gap-1.5"><Clock3 size={14} aria-hidden />{calendar.zone}{calendar.fallback && " (fallback)"}</span>
          <a href="#job-status" className="inline-flex min-h-7 items-center gap-1 hover:underline min-[961px]:hidden">Job status <ArrowDown size={14} aria-hidden /></a>
        </div>
      </div>
      <div className="grid items-start gap-7 min-[961px]:grid-cols-[minmax(0,1fr)_28%] min-[961px]:gap-10">
        <DashboardFocusSummary filter={kind} summary={summary} />
        <aside className="min-w-0 space-y-4">
          <JobSnapshot summary={summary} />
          {note && <Link href={`/jobs/${note.job.id}?from=agenda#notes`} className="group block rounded-lg border bg-card p-5 hover:border-input">
            <h2 className="folio-section mb-3">Latest note</h2>
            <div>
              <strong className="group-hover:underline"><bdi>{note.job.company}</bdi> <ArrowUpRight size={16} className="inline text-muted-foreground" aria-hidden /></strong>
              <span className="folio-meta mt-1 block"><bdi>{note.job.title}</bdi>{note.job.location && " · " + note.job.location}</span>
            </div>
            <p className="mt-2 line-clamp-5 text-sm leading-[1.375rem] whitespace-pre-wrap" dir="auto">{note.body}</p>
            <span className="mt-2 inline-block text-sm font-semibold underline underline-offset-4">View notes</span>
          </Link>}
          {recentJobs.length > 0 && (recentJobs.length > 1 || agenda.live.length > 0 || prep.length > 0 || kind) && <section className="rounded-lg border bg-card p-5">
            <h2 className="folio-section mb-3">Recently saved</h2>
            {recentJobs.map(job => <Link key={job.id} href={`/jobs/${job.id}?from=agenda`} className="-mx-2 block rounded-md px-2 py-2.5 text-sm hover:bg-muted hover:underline pointer-coarse:min-h-11">
              <strong><bdi>{job.company}</bdi></strong> · <bdi>{job.title}</bdi>{job.location && <span className="folio-meta block"><bdi>{job.location}</bdi></span>}
            </Link>)}
            {prep.length > 0 && <details className="border-t pt-2 text-sm">
              <summary className="py-1">Optional preparation · {prep.length} with analysis</summary>
              <p className="folio-meta mb-2">Interview prep needs a saved analysis. Open a job to review optional AI tools.</p>
              {prep.map(job => <Link key={job.id} className="block py-1 underline" href={`/jobs/${job.id}?from=agenda#guidance`}>{job.company} · {job.title}</Link>)}
            </details>}
          </section>}
        </aside>
      </div>
    </>
  );
}
