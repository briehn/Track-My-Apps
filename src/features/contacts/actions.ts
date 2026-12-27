"use server";

import { requireUser } from "@/features/auth/require-user";
import {
  createJobContactSchema, deleteJobContactSchema, updateJobContactSchema, updateOutreachStatusSchema,
} from "@/features/contacts/schemas";
import { getJobContactScope } from "@/features/contacts/queries";
import {
  reviewAgain, sameDraft, saved, stale, version, writeChild, type WriteResult,
} from "@/features/jobs/form-writes";
import { reviewContactDates, type DateReview } from "@/features/jobs/date-review";
import { changedDay, formFields } from "@/lib/form-fields";
import { nextVersion, readDraft } from "@/lib/writes";

export type ContactActionState = WriteResult & {
  review?: DateReview;
  fieldErrors?: Partial<Record<keyof typeof createJobContactSchema.shape, string[]>>;
};

export async function createJobContact(
  _previous: ContactActionState, form: FormData,
): Promise<ContactActionState> {
  const { id: userId } = await requireUser();
  const parsed = createJobContactSchema.safeParse(formFields(form, createJobContactSchema));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const { jobId } = parsed.data;
  const id = readDraft(form.get("draftToken"), userId, "contact", jobId);
  if (!id || form.get("intent") !== "create-contact") return stale;

  return writeChild(userId, jobId, form, async (tx) => {
    const existing = await tx.jobContact.findFirst({
      where: { id, ...getJobContactScope(userId, jobId) },
    });
    if (existing) {
      return sameDraft(Object.keys(createJobContactSchema.shape), parsed.data, existing) ? saved : stale;
    }
    if (form.has("checkOnly")) return reviewAgain;
    await tx.jobContact.create({ data: { ...parsed.data, id, userId } });
    return saved;
  });
}

const reviewFields = {
  name: true, outreachStatus: true, followUpAt: true,
  job: { select: { title: true, company: true, location: true, status: true } },
} as const;

export async function updateJobContact(
  _previous: ContactActionState, form: FormData,
): Promise<ContactActionState> {
  const { id: userId } = await requireUser();
  const updatedAt = version(form, "update-contact");
  if (!updatedAt) return stale;
  const parsed = updateJobContactSchema.safeParse(formFields(form, updateJobContactSchema));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const { contactId: id, jobId, followUpAt, lastContactedAt, ...patch } = parsed.data;
  if (followUpAt === undefined && lastContactedAt === undefined && !Object.keys(patch).length) return stale;
  const where = { id, updatedAt, ...getJobContactScope(userId, jobId) };
  return writeChild(userId, jobId, form, async (tx) => {
    const current = await tx.jobContact.findFirst({
      where, select: { ...reviewFields, lastContactedAt: true },
    });
    if (!current) return stale;
    const followUp = changedDay(followUpAt, current.followUpAt);
    const review = await reviewContactDates(userId, form, current, patch.outreachStatus, followUp);
    if (review) return review;
    const lastContact = changedDay(lastContactedAt, current.lastContactedAt);
    const { count } = await tx.jobContact.updateMany({
      where,
      data: {
        ...patch,
        ...(followUp === undefined ? {} : { followUpAt: followUp }),
        ...(lastContact === undefined ? {} : { lastContactedAt: lastContact }),
        updatedAt: nextVersion(updatedAt),
      },
    });
    return count === 1 ? saved : stale;
  });
}

export async function updateOutreachStatus(
  _previous: ContactActionState, form: FormData,
): Promise<ContactActionState> {
  const { id: userId } = await requireUser();
  const updatedAt = version(form, "update-outreach");
  const before = updateOutreachStatusSchema.shape.outreachStatus.safeParse(form.get("expectedOutreachStatus"));
  if (!updatedAt || !before.success) return stale;
  const parsed = updateOutreachStatusSchema.safeParse(formFields(form, updateOutreachStatusSchema));
  if (!parsed.success) return { formError: "Choose a valid outreach status." };
  const { contactId: id, jobId, outreachStatus } = parsed.data;
  return writeChild(userId, jobId, form, async (tx) => {
    const where = { id, updatedAt, outreachStatus: before.data, ...getJobContactScope(userId, jobId) };
    if (before.data === "CLOSED" && outreachStatus !== "CLOSED") {
      const current = await tx.jobContact.findFirst({ where, select: reviewFields });
      if (!current) return stale;
      const review = await reviewContactDates(userId, form, current, outreachStatus);
      if (review) return review;
    }
    const { count } = await tx.jobContact.updateMany({
      where,
      data: { outreachStatus, updatedAt: nextVersion(updatedAt) },
    });
    return count === 1 ? saved : stale;
  });
}

export async function deleteJobContact(
  _previous: ContactActionState, form: FormData,
): Promise<ContactActionState> {
  const { id: userId } = await requireUser();
  const updatedAt = version(form, "delete-contact");
  const parsed = deleteJobContactSchema.safeParse(formFields(form, deleteJobContactSchema));
  if (!parsed.success || !updatedAt) return stale;
  const { contactId: id, jobId } = parsed.data;
  return writeChild(userId, jobId, form, async (tx) => {
    const { count } = await tx.jobContact.deleteMany({
      where: { id, updatedAt, ...getJobContactScope(userId, jobId) },
    });
    return count === 1 ? saved : stale;
  });
}
