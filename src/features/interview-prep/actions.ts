"use server";

import type { EmploymentType, ExperienceRange, RemoteType } from "@prisma/client";

import { requireUser } from "@/features/auth/require-user";
import {
  AiUsageFeature,
} from "@/features/ai-usage/quota";
import {
  analyzeInterviewPrepSchema,
  mergeInterviewPrepWarnings,
  type InterviewPrepReport,
} from "@/features/interview-prep/schemas";
import {
  generateInterviewPrepWithOpenAI,
} from "@/features/interview-prep/service";
import { generate, changedSource, type GenerationState } from "@/features/ai-usage/generate";
import { checkGuidance } from "@/features/job-analysis/check-guidance";
import { guidanceRevision } from "@/features/job-analysis/revision";
import { analysisFreshness } from "@/features/job-analysis/staleness";
import { prisma } from "@/server/db/prisma";

export type GenerateInterviewPrepActionState = GenerationState & {
  report?: InterviewPrepReport;
};

type ProfileForInterviewPrep = {
  experienceSummary: string | null;
  resumeText: string | null;
  skills: string[];
  targetTitle: string | null;
  workPreferences: RemoteType[];
  yearsOfExperience: ExperienceRange | null;
};

type JobForInterviewPrep = {
  analysis: {
    keywords: string[];
    preferredSkills: string[];
    requiredSkills: string[];
    responsibilities: string[];
    seniorityLevel: string | null;
    summary: string | null;
  };
  company: string;
  employmentType: EmploymentType | null;
  id: string;
  remoteType: RemoteType | null;
  title: string;
};

function normalizeNullableText(value: string | null) {
  const trimmedValue = value?.trim() ?? "";
  return trimmedValue.length > 0 ? trimmedValue : null;
}

function normalizeStringList(values: string[]) {
  const seen = new Set<string>();
  const normalizedValues: string[] = [];

  for (const value of values) {
    const trimmedValue = value.trim();

    if (!trimmedValue) {
      continue;
    }

    const dedupeKey = trimmedValue.toLocaleLowerCase();

    if (seen.has(dedupeKey)) {
      continue;
    }

    seen.add(dedupeKey);
    normalizedValues.push(trimmedValue);
  }

  return normalizedValues;
}

function getDeterministicWarnings(
  profile: ProfileForInterviewPrep | null,
  job: JobForInterviewPrep,
): string[] {
  const warnings: string[] = [];

  if (!profile) {
    warnings.push(
      "No saved profile was found, so prep guidance is based only on this job's analysis.",
    );
    return warnings;
  }

  if (!normalizeNullableText(profile.resumeText)) {
    warnings.push(
      "Resume text is missing from your saved profile, which limits personalized evidence.",
    );
  }

  if (profile.skills.length === 0) {
    warnings.push(
      "Your saved profile does not list skills yet, so skill-specific prep may be less precise.",
    );
  }

  if (
    !profile.targetTitle &&
    !profile.yearsOfExperience &&
    !profile.experienceSummary &&
    profile.skills.length === 0
  ) {
    warnings.push(
      "Your saved profile has limited structured detail, so personalization is based on partial evidence.",
    );
  }

  if (
    job.analysis.requiredSkills.length === 0 &&
    job.analysis.preferredSkills.length === 0 &&
    job.analysis.responsibilities.length === 0 &&
    job.analysis.keywords.length === 0
  ) {
    warnings.push(
      "This job's saved analysis has limited detail, so interview prep may be less specific.",
    );
  }

  return warnings;
}

export async function generateInterviewPrep(
  _previousState: GenerateInterviewPrepActionState,
  formData: FormData,
): Promise<GenerateInterviewPrepActionState> {
  const user = await requireUser();
  const parsedInput = analyzeInterviewPrepSchema.safeParse({
    jobId: formData.get("jobId"),
  });

  if (!parsedInput.success) {
    return {
      formError: "Interview prep could not be generated for this job.",
    };
  }

  const [job, profile] = await Promise.all([
    prisma.job.findFirst({
      where: {
        id: parsedInput.data.jobId,
        userId: user.id,
      },
      select: {
        id: true,
        description: true,
        company: true,
        title: true,
        remoteType: true,
        employmentType: true,
        analysis: {
          select: {
            id: true,
            updatedAt: true,
            sourceDescriptionHash: true,
            summary: true,
            requiredSkills: true,
            preferredSkills: true,
            responsibilities: true,
            keywords: true,
            seniorityLevel: true,
          },
        },
      },
    }),
    prisma.userProfile.findUnique({
      where: {
        userId: user.id,
      },
      select: {
        id: true,
        updatedAt: true,
        targetTitle: true,
        yearsOfExperience: true,
        skills: true,
        experienceSummary: true,
        resumeText: true,
        workPreferences: true,
      },
    }),
  ]);

  if (!job) {
    return {
      formError: "This job could not be found.",
    };
  }

  if (!job.analysis) {
    return {
      formError: "Analyze this job description first.",
    };
  }

  const revision = guidanceRevision(user.id, job, profile);
  if (formData.get("revision") !== revision) return changedSource;
  const freshness = analysisFreshness(job.description, job.analysis.sourceDescriptionHash);

  const normalizedJob: JobForInterviewPrep = {
    id: job.id,
    company: job.company.trim(),
    title: job.title.trim(),
    remoteType: job.remoteType,
    employmentType: job.employmentType,
    analysis: {
      summary: normalizeNullableText(job.analysis.summary),
      requiredSkills: normalizeStringList(job.analysis.requiredSkills),
      preferredSkills: normalizeStringList(job.analysis.preferredSkills),
      responsibilities: normalizeStringList(job.analysis.responsibilities),
      keywords: normalizeStringList(job.analysis.keywords),
      seniorityLevel: normalizeNullableText(job.analysis.seniorityLevel),
    },
  };

  const normalizedProfile: ProfileForInterviewPrep | null = profile
    ? {
        targetTitle: normalizeNullableText(profile.targetTitle),
        yearsOfExperience: profile.yearsOfExperience,
        skills: normalizeStringList(profile.skills),
        experienceSummary: normalizeNullableText(profile.experienceSummary),
        resumeText: normalizeNullableText(profile.resumeText),
        workPreferences: profile.workPreferences,
      }
    : null;

  const deterministicWarnings = getDeterministicWarnings(
    normalizedProfile,
    normalizedJob,
  );

  if (freshness === "unknown") deterministicWarnings.unshift("The original description for this analysis is unknown.");
  if (freshness === "stale") deterministicWarnings.unshift("The saved analysis uses an earlier job description.");

  const result = await generate(user.id, AiUsageFeature.INTERVIEW_PREP, "comparison/prep", async () => {
    const report = await generateInterviewPrepWithOpenAI({
      profile: normalizedProfile,
      job: {
        company: normalizedJob.company,
        title: normalizedJob.title,
        remoteType: normalizedJob.remoteType,
        employmentType: normalizedJob.employmentType,
      },
      analysis: normalizedJob.analysis,
    });

    return mergeInterviewPrepWarnings(report, deterministicWarnings);
  });
  if (!("value" in result)) return result;
  const failure = await checkGuidance(user.id, job.id, revision);
  return failure ?? { report: result.value, exhausted: result.exhausted };
}
