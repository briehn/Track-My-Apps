import "server-only";

import { outreachStatusLabels, type OutreachStatus } from "@/features/contacts/options";
import { dayKey, formatDay } from "@/lib/calendar";
import { matchesSignature, signature } from "@/lib/writes";
import { getCalendar } from "@/server/calendar";
import { pauseReasons } from "./dashboard-focus";
import { statusLabels, type ApplicationStatus } from "./status";

export type DateReview = {
  title: string;
  description: string;
  lines: string[];
  removing: boolean;
  confirm: string;
  changed: boolean;
  token: string;
  restore?: { destination: ApplicationStatus; previous: ApplicationStatus | null };
};

type Job = {
  title: string; company: string; location: string | null; status: ApplicationStatus;
};
type Person = {
  name: string; outreachStatus: OutreachStatus; followUpAt: Date | null;
};

function identity(job: Job) {
  return [job.title, job.company, job.location].filter(Boolean).join(" · ");
}

// Rebuild inside the writer's transaction. A confirmation is only good for the
// exact owner, draft, target versions, calendar day and set of affected rows.
function check(
  userId: string, form: FormData, evidence: unknown,
  prompt: Omit<DateReview, "changed" | "token">,
) {
  const draft = [...form].filter(([key]) => key !== "dateReview" && key !== "confirmDates");
  const parts = ["review-dates-v1", userId, JSON.stringify(draft), JSON.stringify(evidence)];
  const offered = form.get("dateReview");
  if (form.get("confirmDates") === "on" && typeof offered === "string" && matchesSignature(offered, ...parts)) {
    return null;
  }
  return { saved: false, review: { ...prompt, changed: !!offered, token: signature(...parts) } };
}

function dateLine(label: string, value: Date, today: string, reasons: string[], deadline = false) {
  const day = dayKey(value);
  const when = day < today ? (deadline || reasons.length ? "Past" : "Overdue")
    : day === today ? "Today" : "Upcoming";
  return [label, formatDay(value), when, ...(reasons.length ? ["Stays paused", ...reasons] : [])].join(" · ");
}

export async function reviewJobDates(
  userId: string, form: FormData, job: Job & { deadline: Date | null; followUpAt: Date | null; previousStatus: ApplicationStatus | null },
  people: Person[], status: ApplicationStatus,
) {
  const { today } = await getCalendar();
  const lines: string[] = [];
  const reasons = pauseReasons(status);
  if (job.deadline) lines.push(dateLine("Application deadline", job.deadline, today, reasons, true));
  if (job.followUpAt) lines.push(dateLine("Job reminder", job.followUpAt, today, reasons));
  for (const contact of people) {
    if (contact.followUpAt) lines.push(dateLine(
      `Follow-up with ${contact.name}`, contact.followUpAt, today,
      pauseReasons(status, contact.outreachStatus === "CLOSED"),
    ));
  }
  const restoring = job.status === "ARCHIVED";
  const consequence = reasons.length
    ? "All dates stay paused while this job is Rejected."
    : "Overdue prompts return to Agenda. Past deadlines stay in Past.";
  return check(userId, form, { job, people, today }, {
    title: `${restoring ? "Restore" : "Reopen"} ${identity(job)}?`,
    description: `${statusLabels[job.status]} → ${statusLabels[status]}. ${consequence} Cancel to edit dates first.`,
    lines: lines.length ? lines : ["No dates scheduled."],
    removing: false,
    confirm: restoring ? `Restore to ${statusLabels[status]}` : "Reopen and keep dates",
    restore: restoring ? { destination: status, previous: job.previousStatus } : undefined,
  });
}

export async function reviewContactDates(
  userId: string, form: FormData, person: Person & { job: Job },
  destination?: OutreachStatus, nextDay?: Date | null,
) {
  const reopening = person.outreachStatus === "CLOSED" && destination && destination !== "CLOSED";
  const removing = !!person.followUpAt && nextDay === null;
  if (!reopening && !removing) return null;

  const { today } = await getCalendar();
  const lines: string[] = [];
  if (person.followUpAt && nextDay !== undefined) {
    lines.push(`${removing ? "Remove" : "Replace"} follow-up · ${formatDay(person.followUpAt)}`);
  }
  const date = nextDay === undefined ? person.followUpAt : nextDay;
  if (date) lines.push(dateLine("Follow-up", date, today, pauseReasons(person.job.status)));
  const action = removing ? "Remove follow-up" : "Reopen outreach";
  const change = reopening ? `Closed → ${outreachStatusLabels[destination]}. ` : "";
  return check(userId, form, { person, today }, {
    title: `${action} for ${person.name}?`,
    description: `${identity(person.job)}. ${change}This saves your edits. No outreach is recorded automatically.`,
    lines: lines.length ? lines : ["No follow-up scheduled."],
    removing,
    confirm: removing ? (reopening ? "Reopen and remove follow-up" : "Remove follow-up")
      : nextDay ? "Reopen and schedule" : "Reopen and keep dates",
  });
}
