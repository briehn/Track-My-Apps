import "server-only";

import type { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { expectedVersion } from "@/lib/form-fields";
import { lockJob, withOwner } from "@/lib/writes";

export type WriteResult = {
  saved?: boolean;
  formError?: string;
  uncertain?: boolean;
  conflict?: boolean;
};

export const stale = {
  conflict: true,
  formError: "This record changed or is unavailable. Compare the latest saved version before trying again.",
};
export const reviewAgain = {
  formError: "No matching save was found. Review your draft before submitting again.",
};
export const saved = { saved: true };

export function version(form: FormData, intent: string) {
  if (form.get("intent") !== intent) return null;
  return expectedVersion.safeParse(form.get("expectedUpdatedAt")).data ?? null;
}

export function sameDraft(
  keys: string[], input: Record<string, unknown>, stored: Record<string, unknown>,
) {
  return keys.every((key) => {
    const value = input[key] ?? null;
    const actual = stored[key] ?? null;
    if (value instanceof Date && actual instanceof Date) return value.getTime() === actual.getTime();
    return value === actual;
  });
}

/** Serialize all role and child writes with reviewed imports, then refresh committed reads. */
export async function writeJob(
  userId: string,
  jobId: string,
  operation: (tx: Prisma.TransactionClient) => Promise<WriteResult>,
): Promise<WriteResult> {
  try {
    const result = await withOwner(userId, operation);
    if (result.saved) {
      revalidatePath("/dashboard");
      revalidatePath("/jobs");
      revalidatePath(`/jobs/${jobId}`);
      revalidatePath(`/jobs/${jobId}/edit`);
    }
    return result;
  } catch {
    return {
      uncertain: true,
      formError: "The change could not be verified. Check the saved record and try again.",
    };
  }
}

export function writeChild(
  userId: string,
  jobId: string,
  form: FormData,
  operation: (tx: Prisma.TransactionClient) => Promise<WriteResult>,
) {
  const parent = expectedVersion.safeParse(form.get("parentUpdatedAt"));
  if (!parent.success) return Promise.resolve(stale);
  return writeJob(userId, jobId, async (tx) => {
    if (!await lockJob(tx, userId, jobId)) return stale;
    const job = await tx.job.findFirst({
      where: { id: jobId, userId, updatedAt: parent.data },
      select: { id: true },
    });
    return job ? operation(tx) : stale;
  });
}
