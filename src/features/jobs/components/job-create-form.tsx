"use client";
import { useRouter } from "next/navigation";
import { unstable_rethrow } from "next/navigation";
import { useRef, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDirtyGuard } from "@/hooks/use-dirty-guard";
import { useFormWrite } from "@/hooks/use-form-write";
import { createJob } from "../actions";
import { importJobUrlForCurrentUser, type JobUrlImportActionResult } from "../import-url-actions";
import {
  getFirstInvalidJobFormField,
  mergeImportedJobDraft,
  type JobFormValues,
} from "../job-form-state";
import { JobFormFields } from "./job-form-fields";
import { ReviewOutcome, RowEvidence } from "./row-evidence";
import { useImportReview } from "./use-import-review";

export function JobCreateForm({ draftToken }: { draftToken: string }) {
  const router = useRouter();
  const [token] = useState(draftToken);
  const [values, setValues] = useState<JobFormValues>({});
  const manual = useRef<JobFormValues>({});
  const [posting, setPosting] = useState("");
  const [source, setSource] = useState<JobUrlImportActionResult>();
  const [fetching, setFetching] = useState(false);
  const seq = useRef(0);
  const { result, progress, pending: reviewing, locked, run, invalidate, separate } = useImportReview();
  const bypass = useDirtyGuard(!!posting || Object.values(values).some(Boolean), () => {
    seq.current++;
    setPosting("");
    setSource(undefined);
    setValues({});
    invalidate(true);
  });
  function done() {
    bypass();
    router.push("/jobs");
  }
  const { state, pending, submit } = useFormWrite(createJob, {}, done);
  const busy = fetching || pending || reviewing;
  const row = result.preview?.rows[0];
  const errors = source?.success ? row?.fieldErrors : state.fieldErrors;
  useEffect(() => {
    if (busy) return;
    const first = getFirstInvalidJobFormField(errors);
    if (first) document.getElementById(first)?.focus();
    else if (!source?.success && state.formError) document.getElementById("create-error")?.focus();
  }, [errors, busy, state.formError, source?.success]);
  async function previewSource() {
    if (busy || !posting.trim()) return;
    const revision = ++seq.current;
    setFetching(true);
    try {
      const next = await importJobUrlForCurrentUser(posting, token);
      if (seq.current !== revision) return;
      setSource(next);
      if (next.success) {
        manual.current = values;
        const draft = mergeImportedJobDraft(values, next.seed);
        setValues(draft);
        await run(
          { kind: "single", proof: next.proof, items: [{ line: 1, selected: true, draft }] },
          "preview",
        );
      }
    } catch (error) {
      unstable_rethrow(error);
      if (seq.current === revision)
        setSource({ success: false, message: "Preview failed. Retry or enter the job manually." });
    } finally {
      setFetching(false);
    }
  }
  async function reviewedSave(action: "preview" | "lookup" | "confirm") {
    if (!source?.success) return;
    const next = await run(
      { kind: "single", proof: source.proof, items: [{ line: 1, selected: true, draft: values }] },
      action,
    );
    if (next?.saved?.[1]) done();
  }
  return (
    <div className="space-y-5">
      <form
        method="post"
        aria-busy={fetching}
        noValidate
        className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted p-4 sm:px-6"
        onSubmit={(e) => {
          e.preventDefault();
          void previewSource();
        }}
      >
        <div className="min-w-0 grow basis-72">
          <label htmlFor="posting-url" className="text-sm font-semibold">Job posting URL <span className="folio-meta">· Optional</span></label>
          <Input
            id="posting-url"
            name="posting"
            type="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://…"
            value={posting}
            disabled={busy || !!source?.success || locked}
            aria-invalid={source && !source.success ? true : undefined}
            aria-describedby={source && !source.success ? "posting-error" : undefined}
            onChange={(e) => {
              setPosting(e.currentTarget.value);
              setSource(undefined);
            }}
          />
        </div>
        {source?.success ? (
          <>
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={busy || locked}
              onClick={() => {
                if (
                  !window.confirm(
                    "Discard the imported draft and return to your previous manual entries?",
                  )
                )
                  return;
                setValues(manual.current);
                setSource(undefined);
                invalidate(true);
                setPosting("");
              }}
            >
              Cancel URL import
            </Button>
            <div className="basis-full space-y-1 text-sm" role="status">
              <p className="font-semibold">Preview from <bdi>{source.seed.source ?? "posting"}</bdi> · Unsaved</p>
              <p>Only empty fields were filled. Check the details and <a href="#review" className="font-semibold underline underline-offset-4">review this job</a> before saving.</p>
              {source.warnings.map((w, i) => (
                <p className="text-deadline" key={i}>{w.message}</p>
              ))}
            </div>
          </>
        ) : (
          <Button type="submit" size="lg" variant="secondary" disabled={busy || !posting.trim()}>
            {fetching ? "Previewing…" : "Preview URL"}
          </Button>
        )}
        {source && !source.success && <p role="alert" id="posting-error" className="basis-full text-sm text-destructive">{source.message} You can enter the details below.</p>}
      </form>
      <form
        method="post"
        noValidate
        className="space-y-5 rounded-lg border bg-card p-4 sm:p-6"
        aria-busy={busy}
        onSubmit={(e) => {
          e.preventDefault();
          if (busy || source?.success) return;
          submit(new FormData(e.currentTarget));
        }}
      >
        <input type="hidden" name="draftToken" value={token} />
        <input type="hidden" name="intent" value="create-job" />
        {!source?.success && state.formError && <p role="alert" id="create-error" tabIndex={-1} className="text-sm text-destructive">{state.formError}</p>}
        <fieldset disabled={pending || fetching || locked} className="min-w-0 space-y-5">
          <JobFormFields
            errors={errors}
            values={values}
            onValueChange={(field, value) => {
              invalidate();
              setValues((current) => ({ ...current, [field]: value }));
            }}
          />
          {source?.success ? (
            <section id="review" tabIndex={-1} className="space-y-3 border-t pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="folio-section flex flex-wrap items-center gap-x-3">
                  Review before saving
                  {row && !result.uncertain && <ReviewOutcome row={row} stale={!result.token} />}
                </h2>
                <Button type="button" variant="secondary" onClick={() => reviewedSave("preview")}>
                  Refresh preview
                </Button>
              </div>
              {!result.token && !busy && (
                <p className="border-l-4 border-accent-foreground bg-accent p-3 text-sm font-medium text-accent-foreground" role="status">
                  {row ? "Previous preview is out of date." : "No preview available."} Refresh before saving.
                </p>
              )}
              {row && <RowEvidence row={row} separate={separate} />}
            </section>
          ) : (
            <div className="flex justify-end border-t pt-5">
              <Button type="submit">{pending ? "Saving…" : "Save job"}</Button>
            </div>
          )}
        </fieldset>
        {progress && <p role="status" className="text-sm font-medium">{progress}</p>}
        {result.error && <p role="alert" className="text-sm text-destructive">{result.error}</p>}
        {source?.success && (
          <Button
            type="button"
            className="ml-auto flex"
            disabled={!result.token || busy || row?.outcome !== "valid"}
            onClick={() => reviewedSave(result.uncertain ? "lookup" : "confirm")}
          >
            {result.uncertain ? "Check saved rows" : "Save reviewed job"}
          </Button>
        )}
      </form>
    </div>
  );
}
