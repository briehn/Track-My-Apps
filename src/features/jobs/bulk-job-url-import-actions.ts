"use server";

import { readDraft } from "@/lib/writes";
import { sourceProof } from "./job-persistence";
import { z } from "zod";

import { requireUser } from "@/features/auth/require-user";
import {
  JOB_URL_IMPORT_MAX_BATCH_SIZE,
  parseBulkJobUrls,
} from "@/features/jobs/bulk-job-url-import";
import { prepareBulkJobUrlImport } from "@/features/jobs/bulk-job-url-import-service";
import { importJobFromUrl } from "@/features/jobs/importers/import-job-url";
import { canStartBulkJobUrlImport } from "@/features/jobs/import-rate-limit";
import { prisma } from "@/server/db/prisma";

const bulkJobUrlImportTextSchema = z.string().max(50_000, "Paste a smaller URL list.");

export type BulkJobUrlImportActionResult =
  | { formError: string; success: false }
  | ({ success: true; proof: string } & Awaited<ReturnType<typeof prepareBulkJobUrlImport>>);

async function getJobsForDuplicateDetection(userId: string) {
  return prisma.job.findMany({
    where: { userId },
    select: { company: true, id: true, title: true, url: true },
  });
}

export async function reviewBulkJobUrls(
  submittedText: string,
  draftToken: string,
): Promise<BulkJobUrlImportActionResult> {
  const user = await requireUser();
  if (!readDraft(draftToken, user.id, "bulk"))
    return { success: false, formError: "Account changed. Reload before importing." };
  const parsedText = bulkJobUrlImportTextSchema.safeParse(submittedText);

  if (!parsedText.success) {
    return {
      formError: parsedText.error.issues[0]?.message ?? "Paste a smaller URL list.",
      success: false,
    };
  }

  const parsedUrls = parseBulkJobUrls(parsedText.data);

  if (parsedUrls.entries.length === 0) {
    return { formError: "Paste at least one job URL.", success: false };
  }

  if (parsedUrls.entries.length > JOB_URL_IMPORT_MAX_BATCH_SIZE) {
    return {
      formError: `Import up to ${JOB_URL_IMPORT_MAX_BATCH_SIZE} job URLs at a time.`,
      success: false,
    };
  }

  if (!(await canStartBulkJobUrlImport(user.id))) {
    return {
      formError: "Bulk URL imports are temporarily limited. Please try again in a minute.",
      success: false,
    };
  }

  const review = await prepareBulkJobUrlImport(parsedText.data, {
    findExistingJobs: () => getJobsForDuplicateDetection(user.id),
    importJob: importJobFromUrl,
  });

  return {
    ...review,
    success: true,
    proof: sourceProof(
      user.id,
      "bulk",
      review,
      review.items.filter((i) => i.status === "success").map((i) => i.lineNumber),
    ),
  };
}
