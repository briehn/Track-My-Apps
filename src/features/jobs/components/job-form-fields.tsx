import type { ChangeEvent } from "react";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  JobFormFieldErrors,
  JobFormFieldName,
  JobFormValues,
} from "@/features/jobs/job-form-state";

export type { JobFormFieldErrors, JobFormValues } from "@/features/jobs/job-form-state";

type JobFormFieldsProps = {
  errors?: JobFormFieldErrors;
  idPrefix?: string;
  values: JobFormValues;
  onValueChange: (fieldName: JobFormFieldName, value: string) => void;
};

function FieldError({ id, errors }: { id: string; errors?: string[] }) {
  if (!errors?.length) {
    return null;
  }

  return <p id={id} className="mt-1 text-sm text-destructive">{errors[0]}</p>;
}

export function JobFormFields({
  errors,
  idPrefix = "",
  values,
  onValueChange,
}: JobFormFieldsProps) {
  function field(name: JobFormFieldName, label: string, props: React.ComponentProps<"input"> = {}) {
    const id = idPrefix + name;
    const error = errors?.[name];
    const control = {
      id,
      name,
      "aria-invalid": error?.length ? true : undefined,
      "aria-describedby": error?.length ? id + "-error" : undefined,
      value: values[name] ?? "",
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        onValueChange(name, event.currentTarget.value);
      },
    };

    return (
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-semibold">{label}</label>
        {name === "remoteType" ? (
          <select {...control} className="folio-field mt-1">
            <option value="">Not specified</option>
            <option value="ONSITE">Onsite</option>
            <option value="HYBRID">Hybrid</option>
            <option value="REMOTE">Remote</option>
          </select>
        ) : name === "employmentType" ? (
          <select {...control} className="folio-field mt-1">
            <option value="">Not specified</option>
            <option value="FULL_TIME">Full-time</option>
            <option value="PART_TIME">Part-time</option>
            <option value="CONTRACT">Contract</option>
            <option value="INTERNSHIP">Internship</option>
            <option value="TEMPORARY">Temporary</option>
          </select>
        ) : name === "description" ? (
          <Textarea {...control} dir="auto" className="max-h-80 [field-sizing:content]" />
        ) : (
          <Input autoComplete="off" {...props} {...control} />
        )}
        <FieldError id={id + "-error"} errors={error} />
      </div>
    );
  }

  return (
    <>
      <fieldset className="grid min-w-0 grid-cols-1 gap-4 min-[731px]:grid-cols-2">
        <legend className="folio-section mb-3">
          The role <span className="folio-meta ml-1">Required</span>
        </legend>
        {field("company", "Company", { autoComplete: "organization", required: true })}
        {field("title", "Job title", { autoComplete: "organization-title", required: true })}
      </fieldset>
      <fieldset className="min-w-0 space-y-4">
        <legend className="folio-section mb-3 w-full border-t pt-5">
          Posting details <span className="folio-meta ml-1">Optional</span>
        </legend>
        <div className="grid gap-4 min-[731px]:grid-cols-3">
          {field("location", "Location", { autoComplete: "address-level2" })}
          {field("remoteType", "Work mode")}
          {field("employmentType", "Employment type")}
        </div>
        <div className="grid gap-4 min-[731px]:grid-cols-2">
          {field("url", "Job URL", { type: "url", placeholder: "https://…", spellCheck: false })}
          {field("source", "Source", { placeholder: "Company website, referral…" })}
        </div>
        <div className="grid gap-4 min-[731px]:grid-cols-3">
          {field("salaryMin", "Salary min", { inputMode: "numeric" })}
          {field("salaryMax", "Salary max", { inputMode: "numeric" })}
          {field("salaryCurrency", "Currency", { placeholder: "USD", spellCheck: false })}
        </div>
        {field("description", "Job description")}
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="folio-section mb-3 w-full border-t pt-5">
          Job dates <span className="folio-meta ml-1">Optional</span>
        </legend>
        <div className="grid grid-cols-1 gap-4 min-[731px]:grid-cols-2">
          {field("deadline", "Application deadline", { type: "date" })}
          {field("followUpAt", "Job reminder", { type: "date" })}
        </div>
      </fieldset>
    </>
  );
}
