"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/features/auth/require-user";
import { AiUsageFeature } from "@/features/ai-usage/quota";
import { generate, changedSource, discardedResult, type GenerationState } from "@/features/ai-usage/generate";
import { lockJob, nextVersion, withOwner } from "@/lib/writes";
import { prisma } from "@/server/db/prisma";
import { analysisRevision } from "./revision";
import { analyzeJobDescriptionSchema, hasAnalyzableJobDescription, isJobDescriptionTooLong } from "./schemas";
import { analyzeJobDescriptionWithOpenAI } from "./service";
import { descriptionHash } from "./staleness";

const sourceFields = {
  id: true,
  description: true,
  analysis: { select: { id: true, updatedAt: true, sourceDescriptionHash: true } },
} as const;

export async function analyzeJobDescription(
  _previousState: GenerationState,
  formData: FormData,
): Promise<GenerationState> {
  const { id: userId } = await requireUser();
  const parsed = analyzeJobDescriptionSchema.safeParse({ jobId: formData.get("jobId") });
  if (!parsed.success) return { formError: "This job could not be analyzed." };

  const jobId = parsed.data.jobId;
  const where = { id: jobId, userId };
  const job = await prisma.job.findFirst({ where, select: sourceFields }).catch(() => null);
  if (!job) return { formError: "This job is unavailable. Reload to check your access.", refreshRequired: true };

  const { description } = job;
  if (!hasAnalyzableJobDescription(description) || isJobDescriptionTooLong(description)) {
    return { formError: "Save at least 80 non-padding characters and at most 10,000 characters in total." };
  }
  const revision = analysisRevision(userId, job);
  if (formData.get("revision") !== revision) return changedSource;

  const result = await generate(userId, AiUsageFeature.JOB_ANALYSIS, "AI analysis",
    () => analyzeJobDescriptionWithOpenAI(description));
  if (!("value" in result)) return result;

  const { analysis, usage } = result.value;
  const data = { ...analysis, sourceDescriptionHash: descriptionHash(description) };
  try {
    const saved = await withOwner(userId, async tx => {
      if (!await lockJob(tx, userId, jobId)) return false;
      const current = await tx.job.findFirst({ where, select: sourceFields });
      if (!current || analysisRevision(userId, current) !== revision) return false;

      if (current.analysis) {
        const { id, updatedAt } = current.analysis;
        const updated = await tx.jobAnalysis.updateMany({
          where: { id, updatedAt, jobId, job: { userId } },
          data: { ...data, updatedAt: nextVersion(updatedAt) },
        });
        if (updated.count !== 1) return false;
      } else {
        await tx.jobAnalysis.create({ data: { jobId, ...data } });
      }
      await tx.jobAnalysisRun.create({ data: { userId, jobId, ...usage } });
      return true;
    });
    if (!saved) return discardedResult;
  } catch {
    return {
      formError: "We could not confirm the analysis was saved. This request counts toward your limit. Reload before retrying.",
      refreshRequired: true,
    };
  }
  revalidatePath("/dashboard");
  revalidatePath("/jobs/" + jobId);
  return { exhausted: result.exhausted };
}
