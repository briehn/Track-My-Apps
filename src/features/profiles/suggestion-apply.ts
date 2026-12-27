import {
  normalizeTargetTitleToPredefinedOption,
  TARGET_TITLE_OTHER_OPTION,
} from "@/features/profiles/options";
import { changedFields, type ProfileDraft } from "./draft";
import type { ProfileExtractionSuggestion } from "@/features/profiles/schemas";

export function mergeProfileExtractionSuggestionsIntoFormValues(
  currentValues: ProfileDraft,
  suggestions: ProfileExtractionSuggestion,
  fileText?: string,
): ProfileDraft {
  const nextValues: ProfileDraft = {
    ...currentValues,
  };

  if (suggestions.targetTitle) {
    const mappedTargetTitle = normalizeTargetTitleToPredefinedOption(
      suggestions.targetTitle,
    );

    if (mappedTargetTitle) {
      nextValues.targetTitleOption = mappedTargetTitle;
      nextValues.targetTitleOther = "";
    } else {
      nextValues.targetTitleOption = TARGET_TITLE_OTHER_OPTION;
      nextValues.targetTitleOther = suggestions.targetTitle;
    }
  }

  if (suggestions.yearsOfExperience) {
    nextValues.yearsOfExperience = suggestions.yearsOfExperience;
  }

  if (suggestions.skills.length > 0) {
    nextValues.skills = suggestions.skills.join("\n");
  }

  if (suggestions.experienceSummary) {
    nextValues.experienceSummary = suggestions.experienceSummary;
  }

  if (suggestions.portfolioUrl) {
    nextValues.portfolioUrl = suggestions.portfolioUrl;
  }

  if (suggestions.githubUrl) {
    nextValues.githubUrl = suggestions.githubUrl;
  }

  if (suggestions.linkedinUrl) {
    nextValues.linkedinUrl = suggestions.linkedinUrl;
  }

  if (suggestions.workPreferences.length > 0) {
    nextValues.workPreferences = suggestions.workPreferences;
  }

  if (fileText) nextValues.resumeText = fileText;

  return nextValues;
}

export function reviewPatch(
  start: ProfileDraft,
  current: ProfileDraft,
  suggestions: ProfileExtractionSuggestion | undefined,
  fileText: string | undefined,
) {
  const next = suggestions
    ? mergeProfileExtractionSuggestionsIntoFormValues(current, suggestions, fileText)
    : { ...current, resumeText: fileText ?? current.resumeText };
  const fields = changedFields(current, next);
  const collisions = changedFields(start, current).filter((field) => fields.includes(field));
  return { fields, collisions, next };
}
