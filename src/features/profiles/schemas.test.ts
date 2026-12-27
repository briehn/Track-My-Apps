import { describe, expect, it } from "vitest";

import {
  hasAnyProfileExtractionSuggestions,
  hasExtractableResumeText,
  isResumeTextTooLongForProfileExtraction,
  MAX_PROFILE_RESUME_EXTRACTION_CHARS,
  MIN_PROFILE_RESUME_EXTRACTION_CHARS,
  normalizeProfileExtractionSuggestion,
  getProfileFormFieldErrors,
  normalizeSkillsInput,
  profileFormInputSchema,
  profileFormSchema,
} from "@/features/profiles/schemas";

describe("normalizeSkillsInput", () => {
  it("splits on commas and newlines, trims entries, and dedupes case-insensitively", () => {
    expect(
      normalizeSkillsInput(" TypeScript, React\nNode.js\r\nreact\n\nTypeScript, SQL "),
    ).toEqual(["TypeScript", "React", "Node.js", "SQL"]);
  });

  it("returns an empty list for missing or blank input", () => {
    expect(normalizeSkillsInput(undefined)).toEqual([]);
    expect(normalizeSkillsInput(null)).toEqual([]);
    expect(normalizeSkillsInput("  \n , ")).toEqual([]);
  });
});

describe("profile extraction helpers", () => {
  it("checks resume text extraction length boundaries", () => {
    expect(hasExtractableResumeText("a".repeat(MIN_PROFILE_RESUME_EXTRACTION_CHARS - 1))).toBe(
      false,
    );
    expect(hasExtractableResumeText("a".repeat(MIN_PROFILE_RESUME_EXTRACTION_CHARS))).toBe(
      true,
    );
    expect(
      isResumeTextTooLongForProfileExtraction(
        "a".repeat(MAX_PROFILE_RESUME_EXTRACTION_CHARS + 1),
      ),
    ).toBe(true);
  });

  it("normalizes extracted suggestions safely", () => {
    const result = normalizeProfileExtractionSuggestion({
      targetTitle: "  Operations Manager  ",
      yearsOfExperience: "SIX_TO_NINE",
      skills: [" Leadership ", "Excel", "excel", "  ", "Operations"],
      experienceSummary: "  Led regional operations teams.  ",
      portfolioUrl: "javascript:alert(1)",
      githubUrl: "https://github.com/example",
      linkedinUrl: " https://www.linkedin.com/in/example ",
      workPreferences: ["REMOTE", "HYBRID", "REMOTE"],
    });

    expect(result).toEqual({
      targetTitle: "Operations Manager",
      yearsOfExperience: "SIX_TO_NINE",
      skills: ["Leadership", "Excel", "Operations"],
      experienceSummary: "Led regional operations teams.",
      portfolioUrl: null,
      githubUrl: "https://github.com/example",
      linkedinUrl: "https://www.linkedin.com/in/example",
      workPreferences: ["REMOTE", "HYBRID"],
    });
    expect(hasAnyProfileExtractionSuggestions(result)).toBe(true);
  });

  it("maps years signals for entry-level and explicit ranges", () => {
    const entryLevelSuggestion = normalizeProfileExtractionSuggestion({
      targetTitle: "Full Stack Developer",
      yearsOfExperience: "recent graduate, internship only",
      skills: [],
      experienceSummary: null,
      portfolioUrl: null,
      githubUrl: null,
      linkedinUrl: null,
      workPreferences: [],
    });

    expect(entryLevelSuggestion.targetTitle).toBe("Full-Stack Engineer");
    expect(entryLevelSuggestion.yearsOfExperience).toBe("ZERO_TO_ONE");

    const explicitRangeSuggestion = normalizeProfileExtractionSuggestion({
      targetTitle: "Backend Engineer",
      yearsOfExperience: "3+ years of experience",
      skills: [],
      experienceSummary: null,
      portfolioUrl: null,
      githubUrl: null,
      linkedinUrl: null,
      workPreferences: [],
    });

    expect(explicitRangeSuggestion.yearsOfExperience).toBe("THREE_TO_FIVE");
  });

  it("keeps yearsOfExperience null when signal is missing or unclear", () => {
    const result = normalizeProfileExtractionSuggestion({
      targetTitle: "Platform Engineer",
      yearsOfExperience: "experienced",
      skills: [],
      experienceSummary: null,
      portfolioUrl: null,
      githubUrl: null,
      linkedinUrl: null,
      workPreferences: [],
    });

    expect(result.yearsOfExperience).toBeNull();
  });
});

describe("profileFormSchema", () => {
  it("accepts valid input and normalizes present blanks to null", () => {
    const result = profileFormSchema.parse({
      targetTitleOption: "Frontend Engineer",
      targetTitleOther: "   ",
      locationPreference: "   ",
      workPreferences: ["REMOTE", "HYBRID", "REMOTE"],
      yearsOfExperience: "THREE_TO_FIVE",
      skills: " React, TypeScript \nAccessibility\nreact ",
      experienceSummary: "\t",
      resumeText: "  Built internal tools at scale.  ",
      portfolioUrl: "   ",
      githubUrl: "https://github.com/example",
      linkedinUrl: "https://www.linkedin.com/in/example",
    });

    expect(result).toMatchObject({
      targetTitle: "Frontend Engineer",
      locationPreference: null,
      workPreferences: ["REMOTE", "HYBRID"],
      yearsOfExperience: "THREE_TO_FIVE",
      skills: ["React", "TypeScript", "Accessibility"],
      experienceSummary: null,
      resumeText: "Built internal tools at scale.",
      portfolioUrl: null,
      githubUrl: "https://github.com/example",
      linkedinUrl: "https://www.linkedin.com/in/example",
    });
  });

  it("omits every absent key including groups and accepts a skills-only patch", () => {
    expect(profileFormSchema.parse({ skills: "SQL, Python" })).toStrictEqual({
      skills: ["SQL", "Python"],
    });
    expect(profileFormSchema.parse({})).toStrictEqual({});
  });

  it("persists explicit clears while keeping invalid values out", () => {
    expect(profileFormSchema.parse({
      targetTitleOption: "", yearsOfExperience: "", workPreferences: [],
      skills: " ", locationPreference: "", experienceSummary: "", resumeText: " ",
      portfolioUrl: "", githubUrl: "", linkedinUrl: "",
    })).toStrictEqual({
      targetTitle: null, yearsOfExperience: null, workPreferences: [],
      skills: [], locationPreference: null, experienceSummary: null, resumeText: null,
      portfolioUrl: null, githubUrl: null, linkedinUrl: null,
    });
    for (const field of ["targetTitleOption", "yearsOfExperience", "workPreferences", "skills",
      "locationPreference", "experienceSummary", "resumeText", "portfolioUrl", "githubUrl", "linkedinUrl"]) {
      expect(profileFormSchema.safeParse({ [field]: 1 }).success).toBe(false);
    }
  });

  it("requires a custom title when Other is selected", () => {
    const result = profileFormInputSchema.safeParse({
      targetTitleOption: "OTHER",
      skills: "TypeScript",
    });

    expect(result.success).toBe(false);
    if (result.success) {
      return;
    }

    expect(getProfileFormFieldErrors(result.error).targetTitleOther).toContain(
      "Enter your target title.",
    );
  });

  it("accepts missing targetTitleOther when a predefined title is selected", () => {
    const result = profileFormInputSchema.safeParse({
      targetTitleOption: "Software Engineer",
      locationPreference: "Remote within current country",
      workPreferences: ["REMOTE"],
      yearsOfExperience: "THREE_TO_FIVE",
      skills: "TypeScript",
      experienceSummary: "",
      resumeText: "",
      portfolioUrl: "",
      githubUrl: "",
      linkedinUrl: "",
    });

    expect(result.success).toBe(true);
  });

  it("rejects invalid urls and unsupported experience values", () => {
    const result = profileFormInputSchema.safeParse({
      targetTitleOption: "Software Engineer",
      yearsOfExperience: "7",
      workPreferences: ["REMOTE"],
      skills: "TypeScript",
      portfolioUrl: "javascript:alert(1)",
    });

    expect(result.success).toBe(false);
    if (result.success) {
      return;
    }

    expect(result.error.flatten().fieldErrors.yearsOfExperience).toBeDefined();
    expect(result.error.flatten().fieldErrors.portfolioUrl).toContain(
      "Enter a valid http:// or https:// URL.",
    );
  });

  it("still rejects malformed profile urls", () => {
    const result = profileFormInputSchema.safeParse({
      targetTitleOption: "Software Engineer",
      workPreferences: ["REMOTE"],
      skills: "TypeScript",
      portfolioUrl: "not-a-url",
    });

    expect(result.success).toBe(false);
    if (result.success) {
      return;
    }

    expect(result.error.flatten().fieldErrors.portfolioUrl).toContain(
      "Enter a valid URL.",
    );
  });
});
