"use server";

import { requireUser } from "@/features/auth/require-user";
import {
  reviewAgain, saved, stale, version, writeChild, type WriteResult,
} from "@/features/jobs/form-writes";
import { createNoteSchema, deleteNoteSchema } from "@/features/notes/schemas";
import { formFields } from "@/lib/form-fields";
import { readDraft } from "@/lib/writes";

export type CreateNoteActionState = WriteResult & { fieldErrors?: { body?: string[] } };
export type DeleteNoteActionState = WriteResult;

export async function createNote(
  _previous: CreateNoteActionState, form: FormData,
): Promise<CreateNoteActionState> {
  const { id: userId } = await requireUser();
  const parsed = createNoteSchema.safeParse(formFields(form, createNoteSchema));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const { jobId, body } = parsed.data;
  const id = readDraft(form.get("draftToken"), userId, "note", jobId);
  if (!id || form.get("intent") !== "create-note") return stale;

  return writeChild(userId, jobId, form, async (tx) => {
    const existing = await tx.note.findFirst({
      where: { id, jobId, userId, job: { userId } }, select: { body: true },
    });
    if (existing) return existing.body === body ? saved : stale;
    if (form.has("checkOnly")) return reviewAgain;
    await tx.note.create({ data: { id, userId, jobId, body } });
    return saved;
  });
}

export async function deleteNote(
  _previous: DeleteNoteActionState, form: FormData,
): Promise<DeleteNoteActionState> {
  const { id: userId } = await requireUser();
  const parsed = deleteNoteSchema.safeParse(formFields(form, deleteNoteSchema));
  const updatedAt = version(form, "delete-note");
  if (!parsed.success || !updatedAt) return stale;
  const { noteId: id, jobId } = parsed.data;
  return writeChild(userId, jobId, form, async (tx) => {
    const { count } = await tx.note.deleteMany({
      where: { id, jobId, userId, job: { userId }, updatedAt },
    });
    return count === 1 ? saved : stale;
  });
}
