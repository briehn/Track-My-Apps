import { newest, soonest } from "@/lib/calendar";
import { requireUser } from "@/features/auth/require-user";
import type { JobListFilters } from "@/features/jobs/list-params";
import { prisma } from "@/server/db/prisma";

type JobListStatusFilter = "active" | "archived";

function getJobStatusWhere(
  statusFilter: JobListStatusFilter,
  filters?: Omit<JobListFilters, "view">,
) {
  const statusWhereCondition =
    statusFilter === "archived"
      ? "ARCHIVED" as const
      : {
          not: "ARCHIVED" as const,
        };

  const normalizedStatuses =
    filters?.statuses.filter((statusValue) =>
      statusFilter === "archived"
        ? statusValue === "ARCHIVED"
        : statusValue !== "ARCHIVED",
    ) ?? [];

  const effectiveStatusFilter =
    normalizedStatuses.length > 0
      ? {
          in: normalizedStatuses,
        }
      : null;

  return effectiveStatusFilter ?? statusWhereCondition;
}

function jobOrder(sort?: JobListFilters["sort"]) {
  if (sort === "deadlineSoonest") return soonest("deadline");
  if (sort === "followUpSoonest") return soonest("followUpAt");
  return newest;
}

export async function countJobsInScope(scope: JobListStatusFilter) {
  const user = await requireUser();
  return prisma.job.count({
    where: { userId: user.id, status: getJobStatusWhere(scope) },
  });
}

function jobsWhere(
  userId: string,
  statusFilter: JobListStatusFilter,
  filters?: Omit<JobListFilters, "view">,
) {
  const q = filters?.q.trim();
  return {
    userId,
    status: getJobStatusWhere(statusFilter, filters),
    ...(filters?.remoteTypes.length ? { remoteType: { in: filters.remoteTypes } } : {}),
    ...(filters?.employmentTypes.length ? { employmentType: { in: filters.employmentTypes } } : {}),
    ...(q ? {
      OR: [
        { company: { contains: q, mode: "insensitive" as const } },
        { title: { contains: q, mode: "insensitive" as const } },
      ],
    } : {}),
  };
}

export async function getJobsForCurrentUser(
  statusFilter: JobListStatusFilter = "active",
  filters?: Omit<JobListFilters, "view">,
) {
  const user = await requireUser();
  const jobs = await prisma.job.findMany({
    where: jobsWhere(user.id, statusFilter, filters),
    select: {
      id: true,
      company: true,
      title: true,
      location: true,
      remoteType: true,
      employmentType: true,
      url: true,
      status: true,
      previousStatus: true,
      deadline: true,
      followUpAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return jobs.sort(jobOrder(filters?.sort));
}

export async function getJobsExportForCurrentUser(
  statusFilter: JobListStatusFilter = "active",
  filters?: Omit<JobListFilters, "view">,
) {
  const user = await requireUser();
  const jobs = await prisma.job.findMany({
    where: jobsWhere(user.id, statusFilter, filters),
    select: {
      id: true,
      company: true,
      title: true,
      status: true,
      location: true,
      remoteType: true,
      employmentType: true,
      url: true,
      source: true,
      salaryMin: true,
      salaryMax: true,
      salaryCurrency: true,
      deadline: true,
      followUpAt: true,
      createdAt: true,
      updatedAt: true,
      analysis: {
        select: {
          id: true,
        },
      },
      _count: {
        select: {
          notes: { where: { userId: user.id, job: { userId: user.id } } },
        },
      },
    },
  });
  return jobs.sort(jobOrder(filters?.sort));
}

export async function getJobForCurrentUser(jobId: string) {
  const user = await requireUser();

  return prisma.job.findFirst({
    where: {
      id: jobId,
      userId: user.id,
    },
    select: {
      id: true,
      company: true,
      title: true,
      location: true,
      remoteType: true,
      employmentType: true,
      source: true,
      url: true,
      salaryMin: true,
      salaryMax: true,
      salaryCurrency: true,
      description: true,
      status: true,
      previousStatus: true,
      deadline: true,
      appliedAt: true,
      followUpAt: true,
      createdAt: true,
      updatedAt: true,
      analysis: {
        select: {
          id: true,
          sourceDescriptionHash: true,
          summary: true,
          requiredSkills: true,
          preferredSkills: true,
          responsibilities: true,
          keywords: true,
          seniorityLevel: true,
          updatedAt: true,
        },
      },
    },
  });
}

export type JobListItem = Awaited<
  ReturnType<typeof getJobsForCurrentUser>
>[number];

export type JobDetail = NonNullable<
  Awaited<ReturnType<typeof getJobForCurrentUser>>
>;
