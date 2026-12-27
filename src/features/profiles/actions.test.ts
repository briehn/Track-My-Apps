import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  profile: { create: vi.fn(), findUnique: vi.fn(), updateManyAndReturn: vi.fn() },
  revalidate: vi.fn(),
  reserve: vi.fn(),
  release: vi.fn(),
  complete: vi.fn(),
  provider: vi.fn(),
  match: vi.fn(),
  prep: vi.fn(),
  job: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/features/auth/require-user", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/server/db/prisma", () => ({
  prisma: {
    $transaction: (work: (tx: object) => unknown) => work({
      $queryRaw: async () => [{ id: "owner" }],
      userProfile: mocks.profile,
      job: { findFirst: mocks.job },
    }),
    userProfile: mocks.profile,
    job: { findFirst: mocks.job },
  },
}));
vi.mock("@/features/ai-usage/quota", () => ({
  AiUsageFeature: { PROFILE_EXTRACTION: "saved", RESUME_EXTRACTION: "upload", JOB_MATCH: "match", INTERVIEW_PREP: "prep" },
  reserveAiUsage: mocks.reserve,
  completeAiUsageReservation: mocks.complete,
  releaseAiUsageReservation: mocks.release,
}));
vi.mock("./ai-service", () => ({
  ProfileExtractionServiceError: class extends Error {},
  extractProfileSuggestionsFromResumeText: mocks.provider,
}));
vi.mock("@/features/job-match/service", () => ({
  JobMatchServiceError: class extends Error {},
  analyzeProfileJobMatchWithOpenAI: mocks.match,
}));
vi.mock("@/features/interview-prep/service", () => ({
  InterviewPrepServiceError: class extends Error {},
  generateInterviewPrepWithOpenAI: mocks.prep,
}));

import { generateInterviewPrep } from "@/features/interview-prep/actions";
import { analyzeJobMatch } from "@/features/job-match/actions";
import { guidanceRevision } from "@/features/job-analysis/revision";
import { issueDraft } from "@/lib/writes";
import { extractProfileDetails, importResumeText, upsertProfile } from "./actions";
import { profileValues, rebaseDraft, savePayload } from "./draft";
import { reviewPatch } from "./suggestion-apply";
import type { UserProfileDetail } from "./queries";
import { TARGET_TITLE_OPTIONS } from "./options";

const profile = {
  id: "profile", updatedAt: new Date(0), targetTitle: null, locationPreference: "North",
  workPreferences: ["REMOTE"], skills: ["Excel"], resumeText: "A".repeat(299),
  experienceSummary: null, yearsOfExperience: null, portfolioUrl: null,
  githubUrl: null, linkedinUrl: null,
} satisfies UserProfileDetail;

const suggestions = {
  targetTitle: "Platform Engineer", skills: ["SQL", "Python"], workPreferences: [],
  yearsOfExperience: null, experienceSummary: null, portfolioUrl: null, githubUrl: null, linkedinUrl: null,
};

function upload(text: string) {
  const data = new FormData();
  data.set("resumeFile", new File([text], "test.txt"));
  return data;
}

let token: string;

afterEach(() => { vi.unstubAllEnvs(); });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("OPENAI_API_KEY", "mock");
  vi.stubEnv("OPENAI_MODEL", "mock");
  vi.stubEnv("NEXTAUTH_SECRET", "test-only");
  token = issueDraft("owner", "profile");
  mocks.requireUser.mockResolvedValue({ id: "owner" });
  mocks.profile.findUnique.mockResolvedValue(profile);
  mocks.reserve.mockResolvedValue({ status: "reserved", reservationId: "request" });
  mocks.complete.mockResolvedValue(true);
  mocks.release.mockResolvedValue(true);
  mocks.provider.mockResolvedValue(suggestions);
  mocks.job.mockResolvedValue({
    id: "job_owned", company: "Acme", title: "Architect", remoteType: null, employmentType: null,
    description: null,
    analysis: { id: "analysis", updatedAt: new Date(0), sourceDescriptionHash: null, summary: "Summary", requiredSkills: [], preferredSkills: [], responsibilities: [], keywords: [], seniorityLevel: null },
  });
  mocks.match.mockResolvedValue({ warnings: [] });
  mocks.prep.mockResolvedValue({ warnings: [] });
});

describe("versioned profile saves", () => {
  it("keeps presets alphabetized with a custom title still available", () => {
    expect(TARGET_TITLE_OPTIONS).toEqual([...new Set(TARGET_TITLE_OPTIONS)].sort((a, b) => a.localeCompare(b, "en")));
    expect(TARGET_TITLE_OPTIONS).toContain("Program Coordinator");
  });

  it.each([
    ["Platform Engineer", "Platform Engineer"],
    ["Product Designer", "Product Designer"],
    ["Editorial Assistant", "Editorial Assistant"],
    ["Pediatric Care Navigator", "OTHER"],
  ])("keeps %s across review, save, reload and guidance", async (targetTitle, option) => {
    mocks.provider.mockResolvedValue({ ...suggestions, targetTitle, skills: [] });
    const result = await extractProfileDetails(token, profile.updatedAt.toISOString());
    const current = profileValues(profile);
    const review = reviewPatch(current, current, result.suggestions, undefined);
    expect(review.next.targetTitleOption).toBe(option);
    expect(mocks.profile.updateManyAndReturn).not.toHaveBeenCalled();
    mocks.profile.updateManyAndReturn.mockResolvedValue([{ ...profile, targetTitle }]);
    const { saved } = await upsertProfile(savePayload(token, profile, review.next));
    expect(mocks.profile.updateManyAndReturn.mock.calls[0][0].data.targetTitle).toBe(targetTitle);
    expect(profileValues(saved!)).toEqual(review.next);
    mocks.profile.findUnique.mockResolvedValue(saved);
    await checkDownstreamInputs(profile.resumeText);
    for (const provider of [mocks.match, mocks.prep]) {
      expect(provider.mock.calls[0][0].profile.targetTitle).toBe(targetTitle);
    }
  });

  it("creates a skills-only profile once, keeps an unselected target and rejects stale create", async () => {
    mocks.profile.findUnique.mockResolvedValueOnce(null);
    mocks.profile.create.mockResolvedValue(profile);
    const draft = { ...profileValues(null), skills: " Excel, excel " };
    const form = savePayload(token, null, draft);
    form.set("userId", "other");
    const result = await upsertProfile(form);
    expect(mocks.profile.create.mock.calls[0][0].data).toEqual({ userId: "owner", skills: ["Excel"] });
    expect(profileValues(result.saved!).targetTitleOption).toBe("");
    expect((await upsertProfile(form)).conflict).toEqual(profile);
    expect(mocks.profile.create).toHaveBeenCalledOnce();
    expect(mocks.profile.updateManyAndReturn).not.toHaveBeenCalled();
  });

  it("excludes discarded text and unrelated controls from the request and provider inputs", async () => {
    let draft = { ...profileValues(profile), resumeText: "discarded marker" };
    draft = { ...profileValues(profile), skills: "Python" };
    const form = savePayload(token, profile, draft);
    expect([...form.keys()]).toEqual(["draftToken", "expectedUpdatedAt", "skills"]);
    mocks.profile.updateManyAndReturn.mockResolvedValue([{ ...profile, skills: ["Python"] }]);
    const { saved } = await upsertProfile(form);
    expect(mocks.profile.updateManyAndReturn.mock.calls[0][0].data).toEqual({
      skills: ["Python"], updatedAt: expect.any(Date),
    });
    mocks.profile.findUnique.mockResolvedValue(saved);
    await extractProfileDetails(token, profile.updatedAt.toISOString());
    expect(mocks.provider).toHaveBeenCalledWith(profile.resumeText);
    await checkDownstreamInputs(profile.resumeText);
  });

  it("clears source and groups, persists a custom title and prevents future extraction", async () => {
    const draft = {
      ...profileValues(profile), resumeText: "", skills: "", workPreferences: [],
      targetTitleOption: "OTHER", targetTitleOther: "Custom editor",
    };
    mocks.profile.updateManyAndReturn.mockResolvedValue([{
      ...profile, resumeText: null, skills: [], workPreferences: [], targetTitle: "Custom editor",
    }]);
    const { saved } = await upsertProfile(savePayload(token, profile, draft));
    expect(mocks.profile.updateManyAndReturn.mock.calls[0][0]).toMatchObject({
      where: { userId: "owner", updatedAt: profile.updatedAt },
      data: { resumeText: null, skills: [], workPreferences: [], targetTitle: "Custom editor" },
    });
    expect(profileValues(saved!)).toEqual(draft);
    mocks.profile.findUnique.mockResolvedValue(saved);
    await extractProfileDetails(token, profile.updatedAt.toISOString());
    expect(mocks.reserve).not.toHaveBeenCalled();
    await checkDownstreamInputs(null);
  });

  it("refuses stale writes and permits deliberate resubmission over the newest baseline", async () => {
    const newer = { ...profile, locationPreference: "West", updatedAt: new Date(Date.now() + 5000) };
    mocks.profile.findUnique.mockResolvedValue(newer);
    const draft = { ...profileValues(profile), resumeText: "" };
    const { conflict } = await upsertProfile(savePayload(token, profile, draft));
    expect(conflict).toEqual(newer);
    expect(mocks.profile.updateManyAndReturn).not.toHaveBeenCalled();
    const next = rebaseDraft(profile, draft, conflict!);
    expect(next).toMatchObject({ resumeText: "", locationPreference: "West" });
    mocks.profile.updateManyAndReturn.mockResolvedValue([{ ...newer, resumeText: null }]);
    await upsertProfile(savePayload(token, newer, next));
    const { where, data } = mocks.profile.updateManyAndReturn.mock.calls[0][0];
    expect(where.updatedAt).toEqual(newer.updatedAt);
    expect(data).toEqual({ resumeText: null, updatedAt: new Date(newer.updatedAt.getTime() + 1) });
  });

  it("refuses old forms, invalid edits, missing versions and private database errors", async () => {
    const form = savePayload(token, profile, { ...profileValues(profile), targetTitleOption: "OTHER" });
    expect((await upsertProfile(form)).fieldErrors?.targetTitleOther).toBeDefined();
    form.set("targetTitleOther", "Writer");
    form.delete("expectedUpdatedAt");
    expect((await upsertProfile(form)).formError).toBeDefined();
    expect(mocks.profile.findUnique).not.toHaveBeenCalled();
    form.set("expectedUpdatedAt", profile.updatedAt.toISOString());
    mocks.profile.updateManyAndReturn.mockRejectedValueOnce(new Error("private marker")).mockResolvedValueOnce([]);
    for (let i = 0; i < 2; i++) {
      expect((await upsertProfile(form)).formError).toMatch(/could not be saved/);
    }
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });
});

async function checkDownstreamInputs(text: string | null) {
  const form = new FormData();
  form.set("jobId", "job_owned");
  form.set("revision", guidanceRevision("owner", await mocks.job(), profile));
  await analyzeJobMatch({}, form);
  await generateInterviewPrep({}, form);
  for (const provider of [mocks.match, mocks.prep]) {
    expect(provider).toHaveBeenCalledWith(expect.objectContaining({
      profile: expect.objectContaining({ resumeText: text }),
    }));
  }
}

describe("private extraction", () => {
  it("reports the last shared slot only on settlement, including an empty review", async () => {
    mocks.reserve.mockResolvedValue({ status: "reserved", reservationId: "request", lastSlot: true });
    mocks.provider.mockRejectedValueOnce(new Error("temporary"));
    const failed = await importResumeText(token, upload(profile.resumeText));
    expect(failed.exhausted).toBeFalsy();
    expect(mocks.release).toHaveBeenCalledWith("request");
    const saved = await extractProfileDetails(token, profile.updatedAt.toISOString());
    expect(saved).toMatchObject({ exhausted: true, suggestions });
    mocks.provider.mockResolvedValueOnce({ ...suggestions, targetTitle: null, skills: [] });
    const empty = await importResumeText(token, upload(profile.resumeText));
    expect(empty).toMatchObject({ exhausted: true, extractedText: profile.resumeText });
    expect(empty.formError).toMatch(/No confident suggestions/);
    expect(mocks.complete).toHaveBeenCalledTimes(2);
  });

  it("denies wrong accounts and operations before any reads, writes or provider usage", async () => {
    for (const other of [issueDraft("other", "profile"), issueDraft("owner", "job")]) {
      const form = savePayload(other, null, { ...profileValues(null), skills: "SQL" });
      expect((await upsertProfile(form)).formError).toBeDefined();
      expect((await importResumeText(other, upload(profile.resumeText))).formError).toBeDefined();
      expect((await extractProfileDetails(other, profile.updatedAt.toISOString())).formError).toBeDefined();
    }
    expect(mocks.profile.findUnique).not.toHaveBeenCalled();
    expect(mocks.reserve).not.toHaveBeenCalled();
  });

  it("propagates auth redirects and refuses newly changed source text", async () => {
    mocks.requireUser.mockRejectedValueOnce(new Error("redirect"));
    await expect(importResumeText(token, upload("file"))).rejects.toThrow("redirect");
    expect((await extractProfileDetails(token, "old")).formError).toBeDefined();
    expect(mocks.reserve).not.toHaveBeenCalled();
  });

  it("reviews file and saved suggestions consistently, retaining unrelated edits and detecting collisions", async () => {
    const saved = await extractProfileDetails(token, profile.updatedAt.toISOString());
    const file = await importResumeText(token, upload("B".repeat(200)));
    const start = profileValues(profile);
    const edited = { ...start, locationPreference: "West" };
    const first = reviewPatch(start, edited, saved.suggestions, undefined);
    const second = reviewPatch(start, edited, file.suggestions, file.extractedText);
    expect(first.next).toMatchObject({ locationPreference: "West", skills: "SQL\nPython", targetTitleOption: "Platform Engineer" });
    expect(first.collisions).toEqual([]);
    expect(second.next).toEqual({ ...first.next, resumeText: "B".repeat(200) });
    const changed = { ...edited, skills: "Writing", resumeText: "My edit" };
    expect(reviewPatch(start, changed, file.suggestions, file.extractedText).collisions).toEqual(["skills", "resumeText"]);
    expect(reviewPatch(changed, changed, file.suggestions, undefined).next.resumeText).toBe("My edit");
    expect(mocks.profile.updateManyAndReturn).not.toHaveBeenCalled();
    expect(mocks.profile.create).not.toHaveBeenCalled();
  });

  it.each([199, 200, 12000, 12001])("checks %i readable characters before reserving", async (length) => {
    const result = await importResumeText(token, upload("é".repeat(length)));
    const valid = length >= 200 && length <= 12000;
    expect(mocks.reserve).toHaveBeenCalledTimes(valid ? 1 : 0);
    expect(Boolean(result.suggestions)).toBe(valid);
  });

  it("never reports success on false or thrown settlement and hides provider errors", async () => {
    mocks.complete.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error("marker"));
    for (let i = 0; i < 2; i++) {
      const result = await importResumeText(token, upload(profile.resumeText));
      expect(result.formError).toMatch(/verify AI usage/);
      expect(result.suggestions).toBeUndefined();
    }
    expect(mocks.release).not.toHaveBeenCalled();
    mocks.provider.mockRejectedValue(new Error("marker"));
    const result = await extractProfileDetails(token, profile.updatedAt.toISOString());
    expect(result.formError).toMatch(/try again later/i);
    expect(mocks.release).toHaveBeenCalledWith("request");
  });
});
