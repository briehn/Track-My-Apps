import { requireUser } from "@/features/auth/require-user";
import { projectAgenda } from "./dashboard-focus";
import type { ApplicationStatus } from "./status";
import { newest } from "@/lib/calendar";
import { getCalendar } from "@/server/calendar";
import { prisma } from "@/server/db/prisma";

export type DashboardSummary = Awaited<ReturnType<typeof getDashboardSummaryForCurrentUser>>;

export async function getDashboardSummaryForCurrentUser() {
  const {id: userId} = await requireUser();
  const calendar = await getCalendar();
  const child = { userId, job: { userId } };
  const [jobs, people, note] = await prisma.$transaction([
    prisma.job.findMany({
      where: { userId },
      select: {
        id: true, company: true, title: true, location: true, status: true,
        createdAt: true, deadline: true, followUpAt: true, analysis: { select: { id: true } },
      },
    }),
    prisma.jobContact.findMany({
      where: { ...child, followUpAt: { not: null } },
      select: { id: true, name: true, jobId: true, followUpAt: true, outreachStatus: true },
    }),
    prisma.note.findFirst({
      where: child, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: { body: true, job: { select: { id: true, company: true, title: true, location: true } } },
    }),
  ], { isolationLevel: "RepeatableRead" });

  const statusCounts: Record<ApplicationStatus, number> = {
    SAVED: 0, APPLIED: 0, INTERVIEWING: 0, OFFER: 0, REJECTED: 0, ARCHIVED: 0,
  };
  for (const job of jobs) statusCounts[job.status]++;
  const active = jobs.filter(job => job.status !== "ARCHIVED").sort(newest);
  return {
    calendar, activeTotal: active.length, total: jobs.length, statusCounts, note,
    recentJobs: active.slice(0, 5),
    prep: active.filter(job => job.analysis && (job.status === "INTERVIEWING" || job.status === "OFFER")),
    agenda: projectAgenda(jobs, people, calendar.today),
  };
}
