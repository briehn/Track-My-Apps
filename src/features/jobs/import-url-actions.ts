"use server";

import { readDraft } from "@/lib/writes";
import { sourceProof } from "./job-persistence";
import { requireUser } from "@/features/auth/require-user";
import {
  findJobImportDuplicateForUser,
  type JobImportDuplicateWarning,
} from "@/features/jobs/importers/duplicate-detection";
import { importJobFromUrl } from "@/features/jobs/importers/import-job-url";
import { canStartSingleJobUrlImport } from "@/features/jobs/import-rate-limit";
import type { JobImportWarning } from "@/features/jobs/importers/types";
import { getJobImportFailureMessage } from "@/features/jobs/job-import-error-message";
import type { JobImportSeed } from "@/features/jobs/schemas";
import { prisma } from "@/server/db/prisma";

export type JobUrlImportActionResult =
  | {
      seed: JobImportSeed;
      proof: string;
      duplicate?: JobImportDuplicateWarning;
      success: true;
      warnings: JobImportWarning[];
    }
  | {
      message: string;
      unavailable?: true;
      success: false;
    };

async function getJobsForDuplicateDetection(userId: string) {
  return prisma.job.findMany({
    where: { userId },
    select: {
      company: true,
      id: true,
      title: true,
      url: true,
    },
  });
}

export async function importJobUrlForCurrentUser(
  submittedUrl: string,
  draftToken: string,
): Promise<JobUrlImportActionResult> {
  const user = await requireUser();
  if (!readDraft(draftToken, user.id, "job"))
    return { success: false, message: "Account changed. Reload before importing." };

  if (typeof submittedUrl !== "string" || submittedUrl.length > 50000)
    return { success: false, message: "Enter a valid posting URL." };
  if (!(await canStartSingleJobUrlImport(user.id))) {
    return {
      message: "URL imports are temporarily limited. Please try again in a minute.",
      success: false,
    };
  }

  const result = await importJobFromUrl(submittedUrl);

  if (!result.success) {
    return {
      message: getJobImportFailureMessage(result.error.code),
      ...(result.error.code === "POSTING_UNAVAILABLE" ? { unavailable: true } : {}),
      success: false,
    };
  }

  const duplicate = await findJobImportDuplicateForUser(
    user.id,
    result.seed,
    getJobsForDuplicateDetection,
  );

  return {
    seed: result.seed,
    proof: sourceProof(user.id, "single", result, [1]),
    ...(duplicate ? { duplicate } : {}),
    success: true,
    warnings: result.warnings,
  };
}
