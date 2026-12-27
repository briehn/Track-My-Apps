import {
  isPredefinedTargetTitle, TARGET_TITLE_OTHER_OPTION, workPreferenceOptions,
  yearsOfExperienceLabels, type YearsOfExperienceOption,
} from "./options";
import type { UserProfileDetail } from "./queries";
import { PROFILE_FORM_FIELD_NAMES, type ProfileFormFieldName } from "./schemas";

export function profileValues(profile: UserProfileDetail) {
  const title = profile?.targetTitle ?? "";
  const custom = Boolean(title) && !isPredefinedTargetTitle(title);
  return {
    targetTitleOption: custom ? TARGET_TITLE_OTHER_OPTION : title,
    targetTitleOther: custom ? title : "",
    locationPreference: profile?.locationPreference ?? "",
    workPreferences: [...(profile?.workPreferences ?? [])] as string[],
    yearsOfExperience: profile?.yearsOfExperience ?? "",
    skills: profile?.skills.join("\n") ?? "",
    experienceSummary: profile?.experienceSummary ?? "",
    resumeText: profile?.resumeText ?? "",
    portfolioUrl: profile?.portfolioUrl ?? "",
    githubUrl: profile?.githubUrl ?? "",
    linkedinUrl: profile?.linkedinUrl ?? "",
  };
}

export type ProfileDraft = ReturnType<typeof profileValues>;

export const fieldLabels: Record<ProfileFormFieldName, string> = {
  targetTitleOption: "Target role",
  targetTitleOther: "Custom role",
  locationPreference: "Location preference",
  workPreferences: "Work preferences",
  yearsOfExperience: "Years of experience",
  skills: "Skills",
  experienceSummary: "Experience summary",
  resumeText: "Resume source text",
  portfolioUrl: "Portfolio URL",
  githubUrl: "GitHub URL",
  linkedinUrl: "LinkedIn URL",
};

export function displayField(field: ProfileFormFieldName, draft: ProfileDraft) {
  if (field === "targetTitleOption" && draft.targetTitleOption === TARGET_TITLE_OTHER_OPTION) {
    return draft.targetTitleOther || "Other (title required)";
  }
  if (field === "yearsOfExperience" && draft.yearsOfExperience) {
    return yearsOfExperienceLabels[draft.yearsOfExperience as YearsOfExperienceOption];
  }
  if (field === "workPreferences") {
    return workPreferenceOptions.filter((item) => draft.workPreferences.includes(item.value))
      .map((item) => item.label).join(", ") || "Empty";
  }
  return draft[field] || "Empty";
}

export function changedFields(base: ProfileDraft, draft: ProfileDraft) {
  return PROFILE_FORM_FIELD_NAMES.filter((key) => {
    if (key === "workPreferences") {
      return [...base[key]].sort().join() !== [...draft[key]].sort().join();
    }
    // A custom title is one logical control even though it has two inputs.
    if (key === "targetTitleOther") return false;
    if (key === "targetTitleOption") {
      return base.targetTitleOption !== draft.targetTitleOption ||
        base.targetTitleOther !== draft.targetTitleOther;
    }
    return base[key] !== draft[key];
  });
}

export function savePayload(
  token: string,
  saved: UserProfileDetail,
  draft: ProfileDraft,
) {
  const form = new FormData();
  form.set("draftToken", token);
  form.set("expectedUpdatedAt", saved?.updatedAt.toISOString() ?? "new");
  for (const field of changedFields(profileValues(saved), draft)) {
    if (field === "workPreferences") {
      form.set("workPreferencesPresent", "1");
      for (const preference of draft.workPreferences) form.append(field, preference);
    } else {
      form.set(field, draft[field]);
      if (field === "targetTitleOption" && draft.targetTitleOption === TARGET_TITLE_OTHER_OPTION) {
        form.set("targetTitleOther", draft.targetTitleOther);
      }
    }
  }
  return form;
}

// Keep only edits made in this tab when the user explicitly accepts a newer baseline.
export function rebaseDraft(saved: UserProfileDetail, draft: ProfileDraft, latest: UserProfileDetail) {
  const next = profileValues(latest);
  for (const field of changedFields(profileValues(saved), draft)) {
    if (field === "workPreferences") next.workPreferences = draft.workPreferences;
    else {
      next[field] = draft[field];
      if (field === "targetTitleOption") next.targetTitleOther = draft.targetTitleOther;
    }
  }
  return next;
}
