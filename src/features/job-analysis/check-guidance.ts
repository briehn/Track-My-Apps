import "server-only";

import type { GenerationState } from "@/features/ai-usage/generate";
import { discardedResult } from "@/features/ai-usage/generate";
import { lockJob, withOwner } from "@/lib/writes";
import { guidanceRevision } from "./revision";

// Only report usage metadata is persisted. Lock in the same order as all
// profile and job writers, after generation and quota settlement.
export async function checkGuidance(
  userId: string,
  jobId: string,
  revision: string,
): Promise<GenerationState | null> {
  try {
    return await withOwner(userId, async tx => {
      if (!await lockJob(tx, userId, jobId)) return discardedResult;
      const job = await tx.job.findFirst({
        where: { id: jobId, userId },
        select: {
          id: true, title: true, company: true, remoteType: true,
          employmentType: true, description: true,
          analysis: { select: { id: true, updatedAt: true, sourceDescriptionHash: true } },
        },
      });
      const profile = await tx.userProfile.findUnique({
        where: { userId },
        select: { id: true, updatedAt: true },
      });
      if (!job?.analysis || guidanceRevision(userId, job, profile) !== revision) return discardedResult;
      if (process.env.NODE_ENV === "production") {
        await tx.jobMatchRun.create({ data: { jobId, userId } });
      }
      return null;
    });
  } catch {
    return {
      formError: "We could not verify this report. This request counts toward your limit. Reload before trying again.",
      refreshRequired: true,
    };
  }
}
