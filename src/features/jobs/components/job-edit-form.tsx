"use client";

import { useJobNavigation } from "./record-link";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { getFirstInvalidJobFormField, jobFormFieldNames } from "@/features/jobs/job-form-state";
import { useDirtyGuard } from "@/hooks/use-dirty-guard";
import { useFormWrite } from "@/hooks/use-form-write";
import { dayKey, formatDay } from "@/lib/calendar";

import { Button, buttonVariants } from "@/components/ui/button";
import { updateJob, type UpdateJobActionState } from "@/features/jobs/actions";
import {
  JobFormFields,
  type JobFormValues,
} from "@/features/jobs/components/job-form-fields";
import type { JobDetail } from "@/features/jobs/queries";

type JobEditFormProps = {
  job: JobDetail;
};

const initialState: UpdateJobActionState = {};

function toDateInputValue(date: Date | null) {
  return date ? dayKey(date) : undefined;
}

function toJobFormValues(job: JobDetail): JobFormValues {
  return {
    company: job.company,
    title: job.title,
    location: job.location ?? undefined,
    remoteType: job.remoteType ?? undefined,
    employmentType: job.employmentType ?? undefined,
    source: job.source ?? undefined,
    url: job.url ?? undefined,
    salaryMin: job.salaryMin?.toString(),
    salaryMax: job.salaryMax?.toString(),
    salaryCurrency: job.salaryCurrency ?? undefined,
    description: job.description ?? undefined,
    deadline: toDateInputValue(job.deadline),
    followUpAt: toDateInputValue(job.followUpAt),
  };
}

export function JobEditForm({ job }: JobEditFormProps) {
  const {suffix} = useJobNavigation();
  const router = useRouter();
  const [baseline] = useState(() => ({ values: toJobFormValues(job), version: job.updatedAt }));
  const [values, setValues] = useState(baseline.values);
  const dirty = jobFormFieldNames.some((key) => (baseline.values[key] ?? "") !== (values[key] ?? ""));
  const bypass = useDirtyGuard(dirty, () => setValues(baseline.values));
  const { state, submit, pending: isPending } = useFormWrite(updateJob, initialState, () => {
    bypass();
    router.push(`/jobs/${job.id}${suffix}`);
  });
  useEffect(() => {
    const field = window.location.hash.slice(1);
    if (field !== "deadline" && field !== "description") return;
    const frame = requestAnimationFrame(() => document.getElementById(field)?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);
  useEffect(() => {
    const first = getFirstInvalidJobFormField(state.fieldErrors);
    if (first) document.getElementById(first)?.focus();
    else if (state.formError) document.getElementById("edit-error")?.focus();
  }, [state, isPending]);

  return (
    <form
      noValidate
      action={submit}
      className="space-y-5 rounded-lg border bg-card p-4 sm:p-6"
      aria-busy={isPending}
    >
      <input type="hidden" name="intent" value="update-job" />
      <input type="hidden" name="expectedUpdatedAt" value={baseline.version.toISOString()} />
      <input type="hidden" name="jobId" value={job.id} />

      {state.formError ? (
        <div role="alert" id="edit-error" tabIndex={-1} className="rounded-md border-l-4 border-destructive bg-muted px-4 py-3 text-sm text-destructive">
          {state.formError}{" "}
          <a href={`/jobs/${job.id}/edit`} target="_blank" rel="noreferrer" className="underline">
            Compare in a new tab
          </a>
        </div>
      ) : null}

      <fieldset disabled={isPending} className="min-w-0 space-y-5">
        <JobFormFields
          errors={state.fieldErrors}
          values={values}
          onValueChange={(key, value) => setValues((current) => ({ ...current, [key]: value }))}
        />
      </fieldset>

      {job.followUpAt && baseline.values.followUpAt && !values.followUpAt && (
        <label className="flex items-start gap-3 rounded-md border border-input p-3">
          <input type="checkbox" className="mt-1 size-5 shrink-0" name="confirmRemoveReminder" value="yes" />
          <span>Remove the {formatDay(job.followUpAt)} job reminder for {job.title} at {job.company} when saving.
            No outreach or completion is recorded.</span>
        </label>
      )}
      {(job.status === "REJECTED" || job.status === "ARCHIVED") && <p>Stays paused while {job.status.toLowerCase()}.</p>}
      <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-5">
        <span className="folio-meta mr-auto">{dirty ? "Unsaved changes" : "No changes"}</span>
        <Link
          href={`/jobs/${job.id}${suffix}`}
          className={buttonVariants({variant:"secondary"})}
        >
          Cancel
        </Link>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
