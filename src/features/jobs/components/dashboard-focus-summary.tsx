import Link from "next/link";
import { ArrowRight, Bell, ChevronDown, ChevronRight, Flag, UserRound } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { formatDay } from "@/lib/calendar";
import type { Commitment } from "../dashboard-focus";
import type { DashboardSummary } from "../dashboard-queries";

const types = { all: "All commitments", contact: "Contact follow-ups", deadline: "Deadlines", reminder: "Job reminders" };
const icons = { contact: UserRound, deadline: Flag, reminder: Bell };
const names = { contact: "Contact follow-up", deadline: "Deadline", reminder: "Job reminder" };
const tones = { contact: "text-contact", deadline: "text-deadline", reminder: "text-reminder" };

function entry(item: Commitment, today: string, filter: string, lead = false) {
  const { job, person, day, date, kind, reasons, fragment, key } = item;
  const Icon = icons[kind];
  const elapsed = day < today;
  const overdue = !reasons.length && elapsed && kind !== "deadline";
  const label = overdue ? "Overdue" : elapsed ? "Past" : day === today ? "Today" : "";
  const stamp = formatDay(date);
  const href = `/jobs/${job.id}?from=agenda&kind=${filter}#${fragment}`;
  const time = (
    <time dateTime={day} aria-label={[label, stamp].filter(Boolean).join(", ")} className={overdue ? "text-destructive" : undefined}>
      {label && label + " · "}{day.slice(0, 4) === today.slice(0, 4) ? stamp.split(",")[0] : stamp}
    </time>
  );
  const company = <>{person && <><bdi>{person.name}</bdi> · </>}<bdi>{job.company}</bdi></>;
  const location = job.location && <> · <bdi>{job.location}</bdi></>;
  if (lead) return (
    <a key={key} id={"entry-" + key} data-commitment={key} href={href}
      className="group grid min-h-[89px] grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 rounded-lg border-l-4 border-accent-foreground bg-accent p-4 min-[731px]:grid-cols-[auto_1fr_auto] min-[731px]:gap-x-4 min-[731px]:px-5">
      <span className="grid size-9 place-items-center rounded-full bg-card text-accent-foreground min-[731px]:size-11"><Icon size={20} aria-hidden="true" /></span>
      <span>
        <span className="block text-[0.8125rem] font-bold tracking-wider text-accent-foreground uppercase">{names[kind]} · {time}</span>
        <strong className="block text-lg leading-tight tracking-tight min-[731px]:text-[1.3125rem]">{company} <span className="font-normal text-muted-foreground">/</span> <bdi>{job.title}</bdi></strong>
        {job.location && <span className="folio-meta"><bdi>{job.location}</bdi></span>}
      </span>
      <span className={buttonVariants({className:"col-start-2 w-fit group-hover:underline min-[731px]:col-start-auto"})}>
        {person ? "View contact" : "Review job"} <ArrowRight aria-hidden="true" />
      </span>
    </a>
  );
  return (
    <a key={key} data-commitment={key} id={"entry-" + key} href={href}
      className="grid grid-cols-[1fr_auto_auto] items-center gap-x-2 gap-y-1 border-t px-1 py-2.5 min-[731px]:gap-x-3 text-sm font-medium hover:bg-muted min-[731px]:grid-cols-[10.75rem_minmax(0,1fr)_auto_auto] min-[731px]:px-2">
      <span className={`flex items-center gap-1.5 font-semibold ${tones[kind]}`}><Icon size={16} aria-hidden="true" />{names[kind]}</span>
      <span className="max-[730px]:col-span-2 max-[730px]:row-start-2">
        <strong className="block text-[0.9375rem]">{company}</strong>
        <span className="text-muted-foreground"><bdi>{job.title}</bdi>{location}</span>
        {!!reasons.length && <span className="block">Paused · {reasons.join(" and ")}</span>}
      </span>
      <span className="text-right max-[730px]:max-w-[8.5rem] max-[730px]:text-[0.8125rem]">{time}</span>
      <ChevronRight aria-hidden="true" size={16} className="text-muted-foreground max-[730px]:col-start-3 max-[730px]:row-span-2 max-[730px]:row-start-1" />
    </a>
  );
}

export function DashboardFocusSummary({ summary, filter }: {summary: DashboardSummary; filter?: string}) {
  const { agenda, calendar: {today} } = summary;
  const selected = Object.keys(types).find(k => k === filter) ?? "all";
  const items = agenda.live.filter(item => selected === "all" || item.kind === selected);
  const [lead, ...rest] = items;
  const onlyJob = summary.activeTotal === 1 ? summary.recentJobs[0] : null;
  function group(title: string, events: Commitment[], open = true) {
    if (!events.length) return null;
    return (
      <details key={selected + title} open={open} className="group/group border-b">
        <summary className="flex min-h-11 list-none items-center gap-2 text-sm font-bold text-muted-foreground hover:underline">
          <ChevronDown className="-rotate-90 group-open/group:rotate-0" aria-hidden="true" size={16} />
          {title} <span className="rounded bg-muted px-1.5 text-[0.8125rem]">{events.length}</span>
        </summary>
        {events.map(item => entry(item, today, selected))}
      </details>
    );
  }
  return (
    <section aria-label="Agenda" className="min-w-0">
      {lead ? entry(lead, today, selected, true) : (
        <div className="rounded-lg border bg-card p-5">
          {selected !== "all" ? <>No matching commitments. <Link href="/dashboard" className="underline">Show all</Link></>
            : !summary.activeTotal ? <>All your jobs are archived. <Link href="/jobs?status=archived" className="underline">View archive</Link></>
            : <>
              <h2 className="folio-section">No upcoming dates</h2>
              <p className="mt-2 mb-4 text-sm text-muted-foreground">Set a deadline or reminder on a job to see it here.</p>
              <Link href={onlyJob ? `/jobs/${onlyJob.id}?from=agenda` : "/jobs"}
                className="inline-flex min-h-10 items-center gap-2 font-semibold text-accent-foreground underline underline-offset-4">
                <span>{onlyJob ? <>Open <bdi>{onlyJob.title}</bdi> at <bdi>{onlyJob.company}</bdi></> : "Choose a job"}</span>
                <ArrowRight size={16} aria-hidden />
              </Link>
            </>}
        </div>
      )}
      {agenda.live.length > 0 && <nav aria-label="Commitment types" className="mt-4 mb-1 grid grid-cols-2 gap-1 min-[731px]:flex min-[731px]:flex-wrap">
        {Object.entries(types).map(([kind, title]) => (
          <Link key={kind} href={kind === "all" ? "/dashboard" : "/dashboard?kind=" + kind}
            aria-current={kind === selected ? "page" : undefined} scroll={false}
            className="flex min-h-10 items-center justify-center gap-1.5 text-center pointer-coarse:min-h-11 rounded-md px-2 text-sm font-semibold text-muted-foreground hover:bg-muted aria-[current=page]:bg-foreground aria-[current=page]:text-background min-[731px]:px-3">
            {title} <span className="font-medium">{kind === "all" ? agenda.live.length : agenda.live.filter(item => item.kind === kind).length}</span>
          </Link>
        ))}
      </nav>}
      <p role="status" className="sr-only">{items.length} commitments in this view</p>
      {group("Closing today", rest.filter(item => item.band === 0))}
      {group("Needs attention", rest.filter(item => item.band === 1))}
      {group("Due today", rest.filter(item => item.band === 2 && item.day === today))}
      {group("Upcoming", rest.filter(item => item.day > today))}
      {group("Paused", agenda.paused, false)}
      {group("Past deadlines", agenda.past, false)}
    </section>
  );
}
