import "server-only";

import type { Job, JobAnalysis, UserProfile } from "@prisma/client";

import { signature } from "@/lib/writes";
import { descriptionHash } from "./staleness";

type Source = Pick<Job, "id" | "description"> & {
  analysis: Pick<JobAnalysis, "id" | "updatedAt" | "sourceDescriptionHash"> | null;
};

// Return opaque revisions to the browser. Neither the digest nor the
// profile contents belong in a client-side comparison or cache.
export function analysisRevision(userId: string, job: Source) {
  return signature(
    "analysis-v1", userId, job.id, descriptionHash(job.description ?? ""),
    job.analysis?.id ?? "", job.analysis?.updatedAt.toISOString() ?? "",
    job.analysis?.sourceDescriptionHash ?? "",
  );
}

export function guidanceRevision(
  userId: string,
  job: Source & Pick<Job, "title" | "company" | "remoteType" | "employmentType">,
  profile: Pick<UserProfile, "id" | "updatedAt"> | null,
) {
  return signature(
    "guidance-v1", analysisRevision(userId, job), job.title, job.company,
    job.remoteType ?? "", job.employmentType ?? "",
    profile?.id ?? "", profile?.updatedAt.toISOString() ?? "",
  );
}
