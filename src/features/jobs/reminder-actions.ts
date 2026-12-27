"use server";

import { z } from "zod";
import { requireUser } from "@/features/auth/require-user";
import { getJobContactScope } from "@/features/contacts/queries";
import { dayKey, parseDay } from "@/lib/calendar";
import { expectedVersion } from "@/lib/form-fields";
import { nextVersion } from "@/lib/writes";
import { saved, stale, writeChild, writeJob, type WriteResult } from "./form-writes";

const change = z.object({
  jobId: z.string().min(1),
  expectedUpdatedAt: expectedVersion,
  expectedDay: z.string().refine(value => value === "" || !!parseDay(value)),
  intent: z.enum(["schedule", "reschedule", "complete", "remove"]),
});

function read(form: FormData, target: "job" | "contact") {
  const input = change.safeParse(Object.fromEntries(form));
  if (!input.success || form.get("target") !== target) return;
  const { intent, expectedDay } = input.data;
  if ((intent === "schedule") !== (expectedDay === "")) return;
  if (intent === "complete" || intent === "remove") {
    if (form.get("confirm") !== intent || form.has("day")) return;
    return { ...input.data, followUpAt: null };
  }
  const day = form.get("day");
  const followUpAt = typeof day === "string" && parseDay(day);
  if (!followUpAt || day === expectedDay) return;
  return { ...input.data, followUpAt };
}

const invalid = { formError: "Choose a new valid date or confirm the requested change." };

export async function changeJobReminder(_: WriteResult, form: FormData): Promise<WriteResult> {
  const { id: userId } = await requireUser();
  const data = read(form, "job");
  if (!data || form.has("contactId")) return invalid;
  const { jobId: id, expectedUpdatedAt: updatedAt, expectedDay, followUpAt } = data;
  return writeJob(userId, id, async tx => {
    const where = { id, userId, updatedAt };
    const job = await tx.job.findFirst({ where, select: { followUpAt: true } });
    if (!job || (job.followUpAt ? dayKey(job.followUpAt) : "") !== expectedDay) return stale;
    const result = await tx.job.updateMany({
      where: { ...where, followUpAt: job.followUpAt },
      data: { followUpAt, updatedAt: nextVersion(updatedAt) },
    });
    return result.count === 1 ? saved : stale;
  });
}

export async function changeContactReminder(_: WriteResult, form: FormData): Promise<WriteResult> {
  const { id: userId } = await requireUser();
  const data = read(form, "contact");
  const id = form.get("contactId");
  if (!data || typeof id !== "string" || !id) return invalid;
  const { jobId, expectedUpdatedAt: updatedAt, expectedDay, followUpAt } = data;
  return writeChild(userId, jobId, form, async tx => {
    const where = { id, updatedAt, ...getJobContactScope(userId, jobId) };
    const contact = await tx.jobContact.findFirst({ where, select: { followUpAt: true } });
    if (!contact || (contact.followUpAt ? dayKey(contact.followUpAt) : "") !== expectedDay) return stale;
    const result = await tx.jobContact.updateMany({
      where: { ...where, followUpAt: contact.followUpAt },
      data: { followUpAt, updatedAt: nextVersion(updatedAt) },
    });
    return result.count === 1 ? saved : stale;
  });
}
