"use client";

import type { ChangeEvent } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ProfileDraft } from "../draft";
import {
  locationPreferenceSuggestions,
  TARGET_TITLE_OPTIONS,
  TARGET_TITLE_OTHER_OPTION,
  yearsOfExperienceLabels,
  YEARS_OF_EXPERIENCE_OPTIONS,
  workPreferenceOptions,
} from "../options";
import { normalizeSkillsInput, type ProfileFormFieldName } from "../schemas";
import { ProfileSelect } from "./profile-select";

export type ProfileFormFieldErrors = Partial<Record<ProfileFormFieldName, string[]>>;

type ProfileFormFieldsProps = {
  errors?: ProfileFormFieldErrors;
  draft: ProfileDraft;
  onEdit: (draft: ProfileDraft) => void;
};

export function ProfileFormFields({ errors, draft, onEdit }: ProfileFormFieldsProps) {
  const skills = normalizeSkillsInput(draft.skills);
  function error(field: ProfileFormFieldName) {
    return errors?.[field]?.[0] ? (
      <p id={field + "-error"} className="mt-1 text-sm text-destructive">{errors[field][0]}</p>
    ) : null;
  }

  function control(field: Exclude<ProfileFormFieldName, "workPreferences">) {
    return {
      id: field,
      name: field,
      value: draft[field],
      "aria-invalid": Boolean(errors?.[field]),
      "aria-describedby": errors?.[field] ? field + "-error" : field === "skills" ? "skills-hint" : undefined,
      onChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) {
        const value = event.currentTarget.value;
        onEdit(field === "targetTitleOption"
          ? { ...draft, targetTitleOption: value, targetTitleOther: "" }
          : { ...draft, [field]: value });
      },
    };
  }

  return (
    <div className="space-y-7 rounded-lg bg-card p-4 text-sm font-semibold sm:p-6 [&>section]:space-y-4 [&_.folio-field]:font-normal">
      <section>
        <h2 className="folio-section">Job preferences</h2>
        <div className="grid gap-4 min-[731px]:grid-cols-2">
          <div>
            <label htmlFor="targetTitleOption">Target role</label>
            <ProfileSelect {...control("targetTitleOption")}>
              <option value="">Select a role</option>
              {TARGET_TITLE_OPTIONS.map((option) => <option key={option}>{option}</option>)}
              <option value={TARGET_TITLE_OTHER_OPTION}>Other</option>
            </ProfileSelect>
            {error("targetTitleOption")}
            {draft.targetTitleOption === TARGET_TITLE_OTHER_OPTION && (
              <div className="mt-3">
                <label htmlFor="targetTitleOther">Custom target role</label>
                <Input autoComplete="organization-title" {...control("targetTitleOther")} />
                {error("targetTitleOther")}
              </div>
            )}
          </div>
          <div>
            <label htmlFor="locationPreference">Location preference</label>
            <Input
              {...control("locationPreference")}
              autoComplete="address-level2"
              list="location-preference-suggestions"
              placeholder="City, region or time zone…"
            />
            <datalist id="location-preference-suggestions">
              {locationPreferenceSuggestions.map((suggestion) => <option key={suggestion} value={suggestion} />)}
            </datalist>
            {error("locationPreference")}
          </div>
        </div>
        <fieldset>
          <legend>Work preferences <span className="folio-meta ml-1">Choose any</span></legend>
          <div className="mt-1 flex flex-wrap gap-x-5">
            {workPreferenceOptions.map((option) => (
              <label key={option.value} className="flex min-h-10 items-center gap-2 font-medium hover:underline pointer-coarse:min-h-11">
                <input
                  type="checkbox"
                  className="size-4"
                  name="workPreferences"
                  value={option.value}
                  checked={draft.workPreferences.includes(option.value)}
                  aria-invalid={Boolean(errors?.workPreferences)}
                  aria-describedby={errors?.workPreferences ? "workPreferences-error" : undefined}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    const workPreferences = checked
                      ? [...draft.workPreferences, option.value]
                      : draft.workPreferences.filter((value) => value !== option.value);
                    onEdit({ ...draft, workPreferences });
                  }}
                />
                {option.label}
              </label>
            ))}
          </div>
          {error("workPreferences")}
        </fieldset>
      </section>

      <section>
        <h2 className="folio-section">Experience and skills</h2>
        <div className="max-w-sm">
          <label htmlFor="yearsOfExperience">Years of experience</label>
          <ProfileSelect {...control("yearsOfExperience")}>
            <option value="">Select a range</option>
            {YEARS_OF_EXPERIENCE_OPTIONS.map((option) => (
              <option key={option} value={option}>{yearsOfExperienceLabels[option]}</option>
            ))}
          </ProfileSelect>
          {error("yearsOfExperience")}
        </div>
        <div>
          <label htmlFor="skills">Skills</label>
          <Textarea
            {...control("skills")}
            rows={Math.min(6, Math.max(3, draft.skills.split("\n").length))}
            className="min-h-20"
            placeholder="Copy editing, research, project planning…"
          />
          <p id="skills-hint" className="folio-meta mt-1">Use commas or line breaks. Duplicate skills count once.</p>
          {error("skills")}
          {skills.length > 0 && (
            <ul aria-label="Skills preview" className="mt-2 flex flex-wrap gap-1.5">
              {skills.map((skill) => (
                <li key={skill} dir="auto" className="max-w-full rounded-md bg-muted px-2 py-1 text-[0.8125rem] font-medium">{skill}</li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <label htmlFor="experienceSummary">Experience summary</label>
          <Textarea {...control("experienceSummary")} rows={5} placeholder="What have you worked on? What changed as a result?" />
          {error("experienceSummary")}
        </div>
      </section>

      <section>
        <h2 className="folio-section">Career links</h2>
        {([
          ["portfolioUrl", "Portfolio URL", "https://example.org/…"],
          ["linkedinUrl", "LinkedIn URL", "https://www.linkedin.com/in/…"],
          ["githubUrl", "GitHub URL", "https://github.com/…"],
        ] as const).map(([key, label, placeholder]) => (
          <div key={key}>
            <label htmlFor={key}>{label}</label>
            <Input {...control(key)} type="url" autoComplete="off" spellCheck={false} placeholder={placeholder} />
            {error(key)}
          </div>
        ))}
      </section>

      <section>
        <details>
          <summary className="min-h-9 py-2 text-[0.9375rem] text-accent-foreground hover:underline pointer-coarse:min-h-11">
            View or edit resume source text
          </summary>
          <p className="mt-1 mb-3 font-normal text-muted-foreground">
            Saved text can inform optional AI suggestions, comparisons and interview prep.
            To remove it from future requests, clear this field and save.
          </p>
          <label htmlFor="resumeText">Resume source text</label>
          <Textarea {...control("resumeText")} rows={10} autoComplete="off" spellCheck={false} />
          {error("resumeText")}
        </details>
      </section>
    </div>
  );
}
