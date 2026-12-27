import { addDays, dayKey, ordinal } from "@/lib/calendar";
import { statusLabels, type ApplicationStatus } from "./status";

type AgendaJob = {
  id: string;
  company: string;
  title: string;
  location: string | null;
  status: ApplicationStatus;
  deadline: Date | null;
  followUpAt: Date | null;
};

type Person = {
  id: string;
  jobId: string;
  name: string;
  outreachStatus: string;
  followUpAt: Date | null;
};

export function pauseReasons(status: ApplicationStatus, closed = false) {
  const causes: string[] = [];
  if (status === "ARCHIVED" || status === "REJECTED") causes.push(statusLabels[status]);
  if (closed) causes.push("Outreach closed");
  return causes;
}

const rank = { deadline: 0, contact: 1, reminder: 2 };
export type Commitment = {
  key: string;
  kind: keyof typeof rank;
  job: AgendaJob;
  person?: Person;
  date: Date;
  day: string;
  reasons: string[];
  band: number;
  fragment: string;
};

function byDay(a: Commitment, b: Commitment) {
  return ordinal(a.day, b.day) || rank[a.kind] - rank[b.kind] ||
    ordinal(a.job.id, b.job.id) || ordinal(a.person?.id ?? "", b.person?.id ?? "");
}

export function projectAgenda(jobs: AgendaJob[], people: Person[], today: string) {
  const live: Commitment[] = [], paused: Commitment[] = [], past: Commitment[] = [];
  const parents = new Map(jobs.map(job => [job.id, job]));
  function add(job: AgendaJob, kind: Commitment["kind"], date: Date | null, person?: Person) {
    if (!date) return;
    const day = dayKey(date);
    const reasons = pauseReasons(job.status, person?.outreachStatus === "CLOSED");
    const deadline = kind === "deadline";
    const target = reasons.length ? paused : deadline && day < today ? past : live;
    target.push({
      key: [kind, job.id, person?.id].filter(Boolean).join(":"),
      kind, job, person, date, day, reasons,
      band: deadline && day === today ? 0 : day < today ? 1 : 2,
      fragment: person ? "contact-" + person.id : deadline ? "deadline" : "job-reminder",
    });
  }
  for (const job of jobs) {
    add(job, "deadline", job.deadline);
    add(job, "reminder", job.followUpAt);
  }
  for (const person of people) {
    const parent = parents.get(person.jobId);
    if (parent) add(parent, "contact", person.followUpAt, person);
  }
  live.sort((a, b) => a.band - b.band || byDay(a, b));
  const through = addDays(today, 7);
  const future = live.filter(item => item.kind === "deadline" && item.day > today);
  return {
    live, paused: paused.sort(byDay), past: past.sort(byDay),
    due: live.filter(item => item.day === today).length,
    overdue: live.filter(item => item.day < today).length,
    closing: live.filter(item => item.band === 0).length,
    nearest: future[0], week: future.filter(item => item.day <= through).length,
  };
}
