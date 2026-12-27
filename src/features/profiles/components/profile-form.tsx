"use client";

import { type FormEvent, useLayoutEffect, useRef, useState } from "react";
import { useDirtyGuard } from "@/hooks/use-dirty-guard";
import {
  changedFields, profileValues, rebaseDraft, savePayload, type ProfileDraft,
} from "../draft";

import { CircleCheck, Circle } from "lucide-react";
import { ProfileComparison } from "./profile-comparison";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProfileExtractionPanel } from "@/features/profiles/components/profile-extraction-panel";
import { ProfileFormFields } from "@/features/profiles/components/profile-form-fields";
import {
  upsertProfile,
  type UpsertProfileActionState,
} from "@/features/profiles/actions";
import {
  TARGET_TITLE_OTHER_OPTION,
  workPreferenceOptions,
  yearsOfExperienceLabels,
} from "@/features/profiles/options";
import { normalizeSkillsInput } from "@/features/profiles/schemas";
import type { UserProfileDetail } from "@/features/profiles/queries";

type ProfileFormProps = {
  availability: import("@/features/ai-usage/availability").AiAvailability;
  draftToken: string;
  lastUpdatedLabel: string;
  profile: UserProfileDetail;
  viewerName: string | null;
};

function getTargetRoleLabel(values: ProfileDraft) {
  if (values.targetTitleOption === TARGET_TITLE_OTHER_OPTION) {
    return values.targetTitleOther?.trim();
  }

  return values.targetTitleOption?.trim();
}

function buildCompletionItems(values: ProfileDraft) {
  const hasAnyLink = Boolean(
    values.portfolioUrl?.trim() || values.githubUrl?.trim() || values.linkedinUrl?.trim(),
  );

  return [
    { label: "Target role", complete: Boolean(getTargetRoleLabel(values)) },
    { label: "Experience range", complete: Boolean(values.yearsOfExperience?.trim()) },
    { label: "Location preference", complete: Boolean(values.locationPreference?.trim()) },
    { label: "Work preferences", complete: (values.workPreferences?.length ?? 0) > 0 },
    { label: "Skills", complete: normalizeSkillsInput(values.skills).length > 0 },
    { label: "Experience summary", complete: Boolean(values.experienceSummary?.trim()) },
    { label: "Career links", complete: hasAnyLink },
    { label: "Resume source text", complete: Boolean(values.resumeText?.trim()) },
  ];
}

export function ProfileForm({ availability, draftToken, lastUpdatedLabel, profile, viewerName }: ProfileFormProps) {
  const [saved, setSaved] = useState(profile);
  const [draft, setDraft] = useState(() => profileValues(profile));
  const [revision, setRevision] = useState(0);
  const [applied, setApplied] = useState(false);
  const [hasToolDraft, setHasToolDraft] = useState(false);
  // Applying or discarding the review resets its contents, never the daily allowance.
  const [extractionExhausted, setExtractionExhausted] = useState(false);
  const [state, setState] = useState<UpsertProfileActionState>({});
  const [isPending, setPending] = useState(false);
  const inFlight = useRef(false);
  const actions = useRef<HTMLDivElement>(null);
  const original = profileValues(saved);
  const edits = changedFields(original, draft);
  const isDirty = edits.length > 0;
  const dirty = isDirty || hasToolDraft;
  const latest = state.conflict !== undefined ? state.conflict : saved;

  function resetTools() {
    setApplied(false);
    // Remounting isolates late extraction replies and clears the native file picker.
    setRevision((key) => key + 1);
    setHasToolDraft(false);
  }

  function handleDiscardChanges() {
    resetTools();
    setSaved(latest);
    setDraft(profileValues(latest));
    setState({});
  }

  useDirtyGuard(dirty, handleDiscardChanges);

  function edit(next: ProfileDraft) {
    setDraft(next);
    if (state.conflict !== undefined) return;
    const fieldErrors = { ...state.fieldErrors };
    for (const field of changedFields(draft, next)) {
      delete fieldErrors[field];
      if (field === "targetTitleOption") delete fieldErrors.targetTitleOther;
    }
    setState({ fieldErrors });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !isDirty || state.conflict !== undefined) return;
    inFlight.current = true;
    setPending(true);
    const form = event.currentTarget;
    try {
      const result = await upsertProfile(savePayload(draftToken, saved, draft));
      setState(result);
      if (result.saved) {
        setSaved(result.saved);
        setDraft(profileValues(result.saved));
        resetTools();
        requestAnimationFrame(() => form.querySelector<HTMLElement>("#profile-status")?.focus());
      } else {
        requestAnimationFrame(() => {
          const target = form.querySelector<HTMLElement>('[aria-invalid="true"], [data-save-error]');
          target?.closest("details")?.setAttribute("open", "");
          target?.focus();
        });
      }
    } catch {
      requestAnimationFrame(() => form.querySelector<HTMLElement>("[data-save-error]")?.focus());
      setState({ formError: "We lost contact while saving. Retry to check the saved version before making changes." });
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  const completionItems = buildCompletionItems(draft);
  const completedCount = completionItems.filter((item) => item.complete).length;
  const workModes = workPreferenceOptions.filter(({ value }) => original.workPreferences.includes(value));
  const hasOverview = saved && (saved.targetTitle || saved.yearsOfExperience ||
    original.locationPreference || workModes.length || saved.skills.length);
  const inConflict = state.conflict !== undefined;

  // Native tabbing can leave a control behind the sticky bar. Check both
  // when focus moves and when editing first makes the actions appear.
  function revealField() {
    const field = document.activeElement;
    const bar = actions.current;
    if (!(field instanceof HTMLElement) || !bar || bar.contains(field) ||
        !field.closest("#career-profile-form")) return;
    if (field.hasAttribute("data-save-error")) {
      field.scrollIntoView({ block: "start" });
      return;
    }
    const bottom = bar.getBoundingClientRect().top;
    if (field.getBoundingClientRect().bottom > bottom - 8) {
      field.scrollIntoView({ block: "center" });
    }
  }

  useLayoutEffect(revealField, [dirty, inConflict, hasToolDraft]);

  return (
    <form
      id="career-profile-form"
      method="post"
      onSubmit={save}
      onFocus={() => requestAnimationFrame(revealField)}
      noValidate
      className="space-y-6 [&_:is(input,textarea,select,summary,button)]:scroll-mb-40"
      aria-labelledby="career-profile-form-title"
    >
      {state.formError && (
        <div data-save-error tabIndex={-1} role="alert" className="space-y-4 rounded-lg border border-destructive bg-card p-4 text-sm">
          <p className="font-semibold text-destructive">{state.formError}</p>
          {inConflict && (
            <>
              <ProfileComparison fields={edits} before={profileValues(latest)} after={draft} conflict />
              <p>Keep your edits to these fields and load other saved values, then review and save again. Discard loads all saved values.</p>
              <Button type="button" onClick={() => {
                setDraft(rebaseDraft(saved, draft, latest));
                setSaved(latest);
                setState({});
              }}>
                Keep my edits for review
              </Button>
            </>
          )}
        </div>
      )}

      <div className="grid items-start gap-6 min-[961px]:grid-cols-[minmax(0,1fr)_31%]">
        <aside className="min-w-0 space-y-2 min-[961px]:col-start-2 min-[961px]:row-start-1 min-[961px]:pt-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="folio-section"><bdi>{viewerName?.trim() || "Overview"}</bdi></h2>
              <div id="profile-status" tabIndex={-1} role="status">
                <Badge variant={dirty ? "warning" : saved ? "success" : "neutral"}>
                  {dirty ? "Unsaved changes" : state.saved ? "Profile saved." : saved ? "Saved" : "Not started"}
                </Badge>
              </div>
            </div>
            {saved && (
              <p className="folio-meta mt-1">
                {inConflict ? "Previous version" : "Last saved"} {saved.updatedAt.getTime() === profile?.updatedAt.getTime()
                  ? lastUpdatedLabel : saved.updatedAt.toLocaleString()}
              </p>
            )}
          </div>

          {saved && !!hasOverview && (
            <div className="space-y-1.5 text-sm">
              {dirty && <p className="folio-meta">Saved profile</p>}
              {saved.targetTitle && <p className="font-semibold"><bdi>{saved.targetTitle}</bdi></p>}
              {saved.yearsOfExperience && <p>{yearsOfExperienceLabels[saved.yearsOfExperience]}</p>}
              {original.locationPreference && <p dir="auto">{original.locationPreference}</p>}
              {workModes.length > 0 && <p>{workModes.map(({ label }) => label).join(" · ")}</p>}
              {saved.skills.length > 0 && (
                <ul aria-label="Saved skills" className="flex flex-wrap gap-1 pt-1">
                  {saved.skills.slice(0, 8).map((skill) => (
                    <li key={skill} dir="auto" className="max-w-full rounded-md bg-muted px-2 py-1 text-[0.8125rem]">{skill}</li>
                  ))}
                  {saved.skills.length > 8 && <li className="folio-meta p-1">+{saved.skills.length - 8} more</li>}
                </ul>
              )}
            </div>
          )}

          <details>
            <summary className="min-h-10 py-2 text-sm font-semibold text-accent-foreground hover:underline pointer-coarse:min-h-11">
              {isDirty ? "Draft" : "Profile"} · {completedCount} of {completionItems.length} sections filled
            </summary>
            <ul className="grid gap-2 py-2 text-sm sm:max-[961px]:grid-cols-2">
              {completionItems.map((item) => (
                <li key={item.label} className="flex items-center gap-2">
                  {item.complete
                    ? <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
                    : <Circle aria-hidden className="size-4 shrink-0 text-muted-foreground" />}
                  <span className="sr-only">{item.complete ? "Filled" : "Empty"}</span>
                  {item.label}
                </li>
              ))}
            </ul>
          </details>
        </aside>

        <fieldset className="min-w-0 min-[961px]:col-start-1 min-[961px]:row-start-1" disabled={isPending}>
          <legend className="sr-only">Edit profile</legend>
          <ProfileFormFields errors={state.fieldErrors} draft={draft} onEdit={edit} />
        </fieldset>
      </div>

      <ProfileExtractionPanel
        key={revision}
        availability={{ ...availability, extraction: availability.extraction || extractionExhausted }}
        onExhausted={() => setExtractionExhausted(true)}
        draftToken={draftToken}
        draft={draft}
        savedText={original.resumeText}
        savedVersion={saved?.updatedAt.toISOString()}
        saving={isPending}
        onActive={setHasToolDraft}
        onApply={(next) => {
          edit(next);
          resetTools();
          setApplied(true);
          document.getElementById("career-profile-form-title")?.scrollIntoView();
          requestAnimationFrame(() => document.getElementById("profile-status")?.focus());
        }}
      />

      {(dirty || inConflict) && (
        <div ref={actions} className="sticky bottom-0 z-10 flex flex-col gap-2 rounded-t-lg border border-input bg-card p-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:justify-between [@media(max-height:480px)]:static">
          <p className="text-sm font-medium" role="status">
            {isPending ? "Saving changes…" : inConflict
              ? "Review your saved profile above."
              : hasToolDraft ? (isDirty
                ? "Saving keeps your draft and clears unapplied suggestions."
                : "Apply suggestions or edit a field before saving.")
              : applied ? "Suggestions applied to your draft. Review and save your changes."
              : "You have unsaved changes."}
          </p>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
            <Button type="button" variant="secondary" onClick={() => {
              handleDiscardChanges();
              requestAnimationFrame(() => document.getElementById("profile-status")?.focus());
            }} disabled={isPending}>
              Discard changes
            </Button>
            <Button type="submit" disabled={!isDirty || isPending || inConflict}>
              {isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
