import { Bell, Flag } from "lucide-react";
import type { ReactElement } from "react";
import { dayKey, formatDay, instantFormatter } from "@/lib/calendar";
import { getCalendar } from "@/server/calendar";
import { JobQuickActions } from "./job-quick-actions";
import { RecordLink } from "./record-link";
import { StageLabel } from "./stage-label";
import { JobsTable } from "./jobs-table";
import { optionLabels } from "../list-draft";
import type { JobListLayout, JobListSort } from "../list-params";
import type { JobListItem } from "../queries";
import styles from "./jobs-records.module.css";

function CompanyMark({ company }: { company: string }) {
  const initial = Array.from(company)[0]?.toUpperCase();
  return (
    <span aria-hidden className={`${styles.mark} grid size-6 shrink-0 place-items-center rounded-sm bg-muted font-bold text-muted-foreground`}>
      {initial}
    </span>
  );
}

function DateField({ date, today, paused, deadline = false }: {
  date: Date | null; today: string; paused: boolean; deadline?: boolean;
}) {
  const Icon = deadline ? Flag : Bell;
  const day = date && dayKey(date);
  const elapsed = day && day < today;
  const label = elapsed ? deadline || paused ? "Past" : "Overdue" : day === today ? "Today" : "";
  const tone = paused ? "text-muted-foreground" : label === "Overdue" ? "text-destructive"
    : deadline ? "text-deadline" : "text-reminder";
  const full = date && formatDay(date);
  return (
    <>
      <span className={styles.caption}>{deadline ? "Deadline" : "Job reminder"}</span>
      {full && day ? (
        <span className={`inline-flex max-w-full items-start gap-1 ${tone}`}>
          <Icon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>
            <time dateTime={day} aria-label={full}>
              {day.slice(0, 4) === today.slice(0, 4) ? full.split(",")[0] : full}
            </time>
            {label && " · " + label}{paused && " · Paused"}
          </span>
        </span>
      ) : <span className={styles.missing}><span aria-hidden>—</span><span className="sr-only">None</span></span>}
    </>
  );
}

export async function JobList({ jobs, layout, sort }: {
  jobs: JobListItem[]; layout: JobListLayout; sort: JobListSort;
}) {
  const { zone, today } = await getCalendar();
  const saved = instantFormatter(zone);
  const table = layout === "table";

  // Reuse identical presentation within this render. Flight can reference the
  // same elements instead of serializing the icons and labels for every row.
  const stages = new Map<JobListItem["status"], ReactElement>();
  const dates = new Map<string, ReactElement>();
  function dateField(date: Date | null, paused: boolean, deadline = false) {
    const key = [deadline, date && dayKey(date), paused].join("/");
    let field = dates.get(key);
    if (!field) {
      field = <DateField date={date} paused={paused} today={today} deadline={deadline} />;
      dates.set(key, field);
    }
    return field;
  }

  const records = jobs.map(job => {
    const savedOn = saved.format(job.createdAt);
    const paused = job.status === "REJECTED" || job.status === "ARCHIVED";
    if (!stages.has(job.status)) stages.set(job.status, <StageLabel status={job.status} />);
    const name = `View ${job.title} at ${job.company}${job.location ? ", " + job.location : ""}`;
    const company = (
      <div className="flex items-center gap-2">
        <CompanyMark company={job.company} />
        <div className="min-w-0">
          <bdi className="font-bold">{job.company}</bdi>
          <div className="folio-meta">
            Saved{" "}
            <time dateTime={job.createdAt.toISOString()} aria-label={savedOn}>
              {savedOn.endsWith(today.slice(0, 4)) ? savedOn.split(",")[0] : savedOn}
            </time>
          </div>
        </div>
      </div>
    );
    const employment = job.employmentType && <span className="folio-meta"> · {optionLabels[job.employmentType]}</span>;
    const location = (job.location || job.remoteType) && (
      <>
        {job.location && <bdi>{job.location}</bdi>}
        {job.remoteType && <span className="folio-meta">{job.location && " · "}{optionLabels[job.remoteType]}</span>}
      </>
    );
    const actions = (
      <JobQuickActions job={{
        id: job.id,
        company: job.company,
        title: job.title,
        status: job.status,
        previousStatus: job.previousStatus,
        url: job.url,
        updatedAt: job.updatedAt,
      }} />
    );

    if (table) return (
      <tr key={job.id} data-job-id={job.id} className={styles.record}>
        <td className={styles.company}>{company}</td>
        <td className={styles.role}>
          <RecordLink jobId={job.id} data-role-link aria-label={name} className={styles.rowLink}>
            <bdi>{job.title}</bdi>
          </RecordLink>{employment}
        </td>
        <td className={styles.stage}>{stages.get(job.status)}</td>
        <td className={styles.location}>{location || <span className={styles.missing}>—</span>}</td>
        <td className={styles.reminder}>{dateField(job.followUpAt, paused)}</td>
        <td className={styles.deadline}>{dateField(job.deadline, paused, true)}</td>
        <td className={styles.actions}>{actions}</td>
      </tr>
    );

    return (
      <article key={job.id} data-job-id={job.id} className={styles.card}>
        <RecordLink jobId={job.id} data-role-link aria-label={name} draggable={false} className={styles.record}>
          <div className={styles.company}>{company}</div>
          <div className={styles.role}><bdi>{job.title}</bdi>{employment}</div>
          <div className={styles.stage}>{stages.get(job.status)}</div>
          {location && <div className={styles.location}>{location}</div>}
          {job.followUpAt && <div className={styles.reminder}>{dateField(job.followUpAt, paused)}</div>}
          {job.deadline && <div className={styles.deadline}>{dateField(job.deadline, paused, true)}</div>}
        </RecordLink>
        <div className={styles.actions}>{actions}</div>
      </article>
    );
  });

  return table ? <JobsTable sort={sort}>{records}</JobsTable> : <div className={styles.cards}>{records}</div>;
}
