"use server";

import { returnPath } from "./return-path";
import { redirect } from "next/navigation";

import { requireUser } from "@/features/auth/require-user";
import {
  createJobSchema, deleteJobSchema, hasValidSalaryRange, jobIdSchema,
  salaryRangeRefinement, updateJobSchema, updateJobStatusSchema,
} from "@/features/jobs/schemas";
import {
  reviewAgain, sameDraft, saved, stale, version, writeJob, type WriteResult,
} from "@/features/jobs/form-writes";
import type { JobFormFieldErrors } from "@/features/jobs/job-form-state";
import { isApplicationStatus } from "@/features/jobs/status";
import { changedDay, formFields } from "@/lib/form-fields";
import { pauseReasons } from "./dashboard-focus";
import { reviewJobDates, type DateReview } from "./date-review";
import { lockJob, nextVersion, readDraft } from "@/lib/writes";

export type CreateJobActionState = WriteResult & { fieldErrors?: JobFormFieldErrors };
export type UpdateJobActionState = CreateJobActionState;
export type UpdateJobStatusActionState = WriteResult & { review?: DateReview };
export type JobManagementActionState = WriteResult;

export async function createJob(
  _previous: CreateJobActionState, form: FormData,
): Promise<CreateJobActionState> {
  const { id: userId } = await requireUser();
  const id = readDraft(form.get("draftToken"), userId, "job");
  if (!id || form.get("intent") !== "create-job") return stale;
  const parsed = createJobSchema.safeParse(formFields(form, createJobSchema));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  return writeJob(userId, id, async (tx) => {
    const existing = await tx.job.findFirst({ where: { id, userId } });
    if (existing) {
      return existing.status === "SAVED" && !existing.appliedAt &&
        sameDraft(Object.keys(createJobSchema.shape), parsed.data, existing) ? saved : stale;
    }
    if (form.has("checkOnly")) return reviewAgain;
    await tx.job.create({ data: { ...parsed.data, id, userId } });
    return saved;
  });
}

export async function updateJob(
  _previous: UpdateJobActionState, form: FormData,
): Promise<UpdateJobActionState> {
  const { id: userId } = await requireUser();
  const updatedAt = version(form, "update-job");
  if (!updatedAt) return stale;
  const parsed = updateJobSchema.safeParse(formFields(form, updateJobSchema));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const { jobId: id, deadline, followUpAt, ...patch } = parsed.data;
  if (deadline === undefined && followUpAt === undefined && !Object.keys(patch).length) return stale;
  const where = { id, userId, updatedAt };

  return writeJob(userId, id, async (tx) => {
    const current = await tx.job.findFirst({
      where, select: { salaryMax: true, salaryMin: true, deadline: true, followUpAt: true },
    });
    if (!current) return stale;
    if (!hasValidSalaryRange({ ...current, ...patch })) {
      const key = patch.salaryMax === undefined ? "salaryMin" : "salaryMax";
      return { saved: false, fieldErrors: { [key]: [salaryRangeRefinement.message] } };
    }
    if (followUpAt === null && current.followUpAt && form.get("confirmRemoveReminder") !== "yes") {
      return { formError: "Confirm removal of the existing reminder before saving." };
    }
    const reminder = changedDay(followUpAt, current.followUpAt);
    const day = changedDay(deadline, current.deadline);
    const { count } = await tx.job.updateMany({
      where,
      data: {
        ...patch,
        ...(reminder === undefined ? {} : { followUpAt: reminder }),
        ...(day === undefined ? {} : { deadline: day }),
        updatedAt: nextVersion(updatedAt),
      },
    });
    return count === 1 ? saved : stale;
  });
}

type StageIntent = "archive-job" | "restore-job" | "update-status";

async function transitionJob(intent: StageIntent, form: FormData): Promise<UpdateJobStatusActionState> {
  const { id: userId } = await requireUser();
  const updatedAt = version(form, intent);
  const before = form.get("expectedStatus");
  if (!updatedAt || typeof before !== "string" || !isApplicationStatus(before) ||
    (before === "ARCHIVED") !== (intent === "restore-job")) return stale;

  const input = jobIdSchema.safeParse(formFields(form, jobIdSchema));
  if (!input.success) return stale;
  const id = input.data.jobId;
  let status: typeof before = "ARCHIVED";
  if (intent === "archive-job") {
    if (form.has("status")) return stale;
  } else {
    const parsed = updateJobStatusSchema.safeParse(formFields(form, updateJobStatusSchema));
    if (!parsed.success || form.getAll("status").length !== 1) return stale;
    status = parsed.data.status;
  }

  const where = { id, userId, updatedAt, status: before };
  return writeJob(userId, id, async (tx) => {
    if (!await lockJob(tx, userId, id)) return stale;
    const job = await tx.job.findFirst({
      where, select: {
        appliedAt: true, title: true, company: true, location: true,
        status: true, previousStatus: true, deadline: true, followUpAt: true,
      },
    });
    if (!job) return stale;
    if (status === before) return saved;

    // Every restoration needs a signed destination, even when dates stay paused.
    if (intent === "restore-job" || (pauseReasons(before).length && !pauseReasons(status).length)) {
      const people = await tx.jobContact.findMany({
        where: { userId, jobId: id, job: { userId }, followUpAt: { not: null } },
        select: { id: true, name: true, outreachStatus: true, followUpAt: true, updatedAt: true },
        orderBy: { id: "asc" },
      });
      const review = await reviewJobDates(userId, form, job, people, status);
      if (review) return review;
    }
    const { count } = await tx.job.updateMany({
      where,
      data: {
        status,
        previousStatus: intent === "archive-job" ? job.status : intent === "restore-job" ? null : undefined,
        appliedAt: intent === "update-status" && status === "APPLIED" && !job.appliedAt ? new Date() : undefined,
        updatedAt: nextVersion(updatedAt),
      },
    });
    return count === 1 ? saved : stale;
  });
}

export async function updateJobStatus(
  _previous: UpdateJobStatusActionState, form: FormData,
): Promise<UpdateJobStatusActionState> {
  return transitionJob("update-status", form);
}

export async function restoreJob(
  _previous: UpdateJobStatusActionState, form: FormData,
): Promise<UpdateJobStatusActionState> {
  return transitionJob("restore-job", form);
}

export async function archiveJob(
  _previous: JobManagementActionState, form: FormData,
): Promise<JobManagementActionState> {
  const result = await transitionJob("archive-job", form);
  if (result.saved && form.has("returnTo")) redirect(returnPath(form.get("returnTo")));
  return result;
}

export async function deleteJob(
  _previous: JobManagementActionState, form: FormData,
): Promise<JobManagementActionState> {
  const { id: userId } = await requireUser();
  const parsed = deleteJobSchema.safeParse(formFields(form, deleteJobSchema));
  if (!parsed.success) return {
    formError: parsed.error.flatten().fieldErrors.confirmDelete?.[0] ?? stale.formError,
  };
  const updatedAt = version(form, "delete-job");
  if (!updatedAt) return stale;
  const id = parsed.data.jobId;
  const result = await writeJob(userId, id, async (tx) => {
    // A malformed cross-owner relation must never be removed by a cascade.
    const foreign = { none: { userId: { not: userId } } };
    const { count } = await tx.job.deleteMany({
      where: {
        id, userId, updatedAt, contacts: foreign, notes: foreign,
        analysisRuns: foreign, matchRuns: foreign,
      },
    });
    return count === 1 ? saved : stale;
  });
  if (result.saved) redirect(returnPath(form.get("returnTo")));
  return result;
}
