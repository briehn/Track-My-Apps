"use server";

import { revalidatePath } from "next/cache";

import { aiConfigured } from "@/features/ai-usage/availability";
import { requireUser } from "@/features/auth/require-user";
import {
  AiUsageFeature,
  completeAiUsageReservation,
  releaseAiUsageReservation,
  reserveAiUsage,
} from "@/features/ai-usage/quota";
import {
  extractProfileSuggestionsFromResumeText,
  ProfileExtractionServiceError,
} from "@/features/profiles/ai-service";
import {
  hasAnyProfileExtractionSuggestions,
  hasExtractableResumeText,
  getProfileFormFieldErrors,
  isResumeTextTooLongForProfileExtraction,
  MAX_PROFILE_RESUME_EXTRACTION_CHARS,
  MIN_PROFILE_RESUME_EXTRACTION_CHARS,
  type ProfileExtractionSuggestion,
  readProfilePatch,
  type ProfileFormFieldName,
} from "@/features/profiles/schemas";
import { profileFields, type UserProfileDetail } from "@/features/profiles/queries";
import { nextVersion, readDraft, withOwner } from "@/lib/writes";
import { prisma } from "@/server/db/prisma";

export type UpsertProfileActionState = {
  fieldErrors?: Partial<Record<ProfileFormFieldName, string[]>>;
  formError?: string;
  saved?: NonNullable<UserProfileDetail>;
  conflict?: UserProfileDetail;
};

export type ExtractionResult = {
  refreshRequired?: boolean;
  exhausted?: boolean;
  formError?: string;
  extractedText?: string;
  suggestions?: ProfileExtractionSuggestion;
};

const staleDraft = { formError: "This profile draft has expired. Reload to continue." };

function mapProfileExtractionErrorToMessage(
  error: ProfileExtractionServiceError,
) {
  switch (error.code) {
    case "NOT_CONFIGURED":
      return "AI profile extraction is not configured right now.";
    case "MALFORMED_OUTPUT":
      return "The AI response could not be validated. Try again.";
    case "TIMEOUT":
      return "The AI extraction took too long. Please try again.";
    case "RATE_LIMITED":
      return "OpenAI is rate-limiting requests right now. Please try again in a few minutes.";
    case "QUOTA_EXCEEDED":
      return "AI profile extraction is temporarily unavailable due to provider quota limits. Please try again later.";
    case "UNAVAILABLE":
    case "PROVIDER_FAILURE":
    default:
      return "There was an issue extracting profile details. Please try again later.";
  }
}

export async function upsertProfile(form: FormData): Promise<UpsertProfileActionState> {
  const user = await requireUser();
  const expected = form.get("expectedUpdatedAt");
  if (!readDraft(form.get("draftToken"), user.id, "profile") ||
      !expected || typeof expected !== "string") return staleDraft;

  const parsed = readProfilePatch(form);
  if (!parsed.success) return { fieldErrors: getProfileFormFieldErrors(parsed.error) };
  if (Object.keys(parsed.data).length === 0) return { formError: "No changes to save." };

  let result: UpsertProfileActionState;
  try {
    result = await withOwner(user.id, async (tx) => {
      const where = { userId: user.id };
      const current = await tx.userProfile.findUnique({ where, select: profileFields });
      if (expected !== (current?.updatedAt.toISOString() ?? "new")) {
        return { conflict: current, formError: "Your saved profile changed. Review both versions before saving." };
      }

      if (!current) {
        const saved = await tx.userProfile.create({
          data: { ...where, ...parsed.data },
          select: profileFields,
        });
        return { saved };
      }
      const saved = await tx.userProfile.updateManyAndReturn({
        where: { ...where, updatedAt: current.updatedAt },
        data: { ...parsed.data, updatedAt: nextVersion(current.updatedAt) },
        select: profileFields,
      });
      if (saved.length !== 1) throw new Error("Profile changed");
      return { saved: saved[0] };
    });
  } catch {
    return { formError: "Your profile could not be saved. Check your connection and try again." };
  }

  if (result.saved) {
    revalidatePath("/profile");
    revalidatePath("/dashboard");
    revalidatePath("/jobs/[jobId]", "page");
  }
  return result;
}

const unsettled = {
  refreshRequired: true,
  formError: "We could not verify AI usage. This request may count toward your limit. Wait a minute and reload before retrying.",
};

async function extract(
  userId: string,
  text: string | null,
  upload: boolean,
): Promise<ExtractionResult> {
  if (!hasExtractableResumeText(text)) {
    return {
      formError: `Include at least ${MIN_PROFILE_RESUME_EXTRACTION_CHARS} characters of readable resume text.`,
    };
  }
  if (isResumeTextTooLongForProfileExtraction(text)) {
    return { formError: `Shorten resume text to ${MAX_PROFILE_RESUME_EXTRACTION_CHARS.toLocaleString()} characters or fewer.` };
  }
  if (!aiConfigured()) return { formError: "AI extraction is unavailable." };
  const reservation = await reserveAiUsage(
    userId,
    upload ? AiUsageFeature.RESUME_EXTRACTION : AiUsageFeature.PROFILE_EXTRACTION,
  );
  if (reservation.status === "rejected") {
    return {
      exhausted: reservation.reason === "DAILY_LIMIT",
      formError: reservation.reason === "CONCURRENCY_LIMIT"
        ? "Another AI request is already processing. Try again shortly."
        : "You've reached today's AI profile extraction limit. Try again after midnight UTC.",
    };
  }

  let suggestions: ProfileExtractionSuggestion;
  try {
    suggestions = await extractProfileSuggestionsFromResumeText(text);
  } catch (error) {
    if (!(await releaseAiUsageReservation(reservation.reservationId).catch(() => false))) {
      return unsettled;
    }
    return {
      formError: error instanceof ProfileExtractionServiceError
        ? mapProfileExtractionErrorToMessage(error)
        : "We could not extract suggestions. Try again later.",
    };
  }
  if (!(await completeAiUsageReservation(reservation.reservationId).catch(() => false))) {
    return unsettled;
  }

  if (!hasAnyProfileExtractionSuggestions(suggestions)) {
    return {
      formError: "No confident suggestions were found. This extraction counts toward your limit.",
      extractedText: upload ? text : undefined,
      exhausted: reservation.lastSlot,
    };
  }
  return { suggestions, extractedText: upload ? text : undefined, exhausted: reservation.lastSlot };
}

export async function extractProfileDetails(
  draftToken: string,
  expectedUpdatedAt: string,
): Promise<ExtractionResult> {
  const user = await requireUser();
  if (!readDraft(draftToken, user.id, "profile")) return staleDraft;
  try {
    const profile = await prisma.userProfile.findUnique({
      where: { userId: user.id },
      select: { resumeText: true, updatedAt: true },
    });
    if (!profile || profile.updatedAt.toISOString() !== expectedUpdatedAt) return staleDraft;
    return await extract(user.id, profile.resumeText, false);
  } catch {
    return { formError: "Saved resume extraction failed. Check your profile and try again later." };
  }
}

export async function importResumeText(
  draftToken: string,
  form: FormData,
): Promise<ExtractionResult> {
  const user = await requireUser();
  if (!readDraft(draftToken, user.id, "profile")) return staleDraft;
  const file = form.get("resumeFile");
  if (!(file instanceof File)) return { formError: "Select a resume file to import." };

  const { extractResumeTextFromUploadFile, ResumeImportError } = await import(
    "@/features/profiles/resume-import"
  );
  try {
    const { extractedText } = await extractResumeTextFromUploadFile(file);
    return await extract(user.id, extractedText, true);
  } catch (error) {
    return {
      formError: error instanceof ResumeImportError
        ? error.message
        : "Resume import failed. Try a smaller file or paste text manually.",
    };
  }
}
