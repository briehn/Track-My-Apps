"use client";
import { useState } from "react";
import { ArrowLeft, CircleCheck, FileSpreadsheet } from "lucide-react";
import Link from "next/link";
import { LinkButton } from "@/components/ui/link-button";
import styles from "./import-review.module.css";
import { Button } from "@/components/ui/button";
import { useDirtyGuard, confirmDiscard } from "@/hooks/use-dirty-guard";
import {
  JOB_IMPORT_FIELDS,
  suggestJobImportColumnMapping,
  type JobImportColumn,
  type JobImportField,
} from "../import-mapping";
import type { ImportRequest } from "../import-actions";
import { useImportReview } from "./use-import-review";
import { JobImportMappingForm } from "./job-import-mapping-form";
import { JobImportPreviewTable } from "./job-import-preview-table";
import { JobImportUploadForm } from "./job-import-upload-form";

type CsvRequest = Extract<ImportRequest, { kind: "csv" }>;
export function JobImportWorkflow({ draftToken }: { draftToken: string }) {
  const [token] = useState(draftToken);
  const [source, setSource] = useState<{
    file: File;
    columns: JobImportColumn[];
    request: CsvRequest;
  }>();
  const [remapped, setRemapped] = useState<JobImportField[]>([]);
  const { run, invalidate, result, progress, pending, locked, separate } = useImportReview();
  const count = Object.keys(result.saved ?? {}).length;
  const preview = result.preview;
  function reset() {
    setSource(undefined);
    invalidate(true);
    setRemapped([]);
  }
  useDirtyGuard(!!source && !count, reset);
  function update(request: CsvRequest) {
    if (!source) return;
    invalidate();
    setSource({ ...source, request });
  }
  function upload(file: File, columns: JobImportColumn[]) {
    reset();
    const aliases = suggestJobImportColumnMapping(columns);
    const mapping = Object.fromEntries(
      JOB_IMPORT_FIELDS.map(({ field }) => [field, aliases[field] ?? ""]),
    ) as CsvRequest["mapping"];
    const request: CsvRequest = {
      kind: "csv",
      draftToken: token,
      mapping,
      excluded: [],
      corrections: {},
    };
    setSource({ file, columns, request });
    void run(request, "preview", file, true);
  }
  const req = source?.request;
  const reviewing = source && !count;
  const issue = preview?.rows.find((r) => r.outcome === "invalid" || r.outcome === "duplicate");
  const skipped = (preview?.rows.length ?? 0) - (preview?.validRowCount ?? 0);
  const excluded = preview?.rows.filter((r) => r.outcome === "excluded").length ?? 0;

  function cancel() {
    if (!confirmDiscard()) return;
    reset();
    requestAnimationFrame(() => document.getElementById("csv-file")?.focus());
  }

  return (
    <div className={reviewing ? "space-y-5" : "mx-auto max-w-3xl space-y-5"}>
      <div className={source ? "flex flex-wrap items-center gap-x-6 gap-y-2" : "space-y-5"}>
        <div className="flex w-full flex-wrap items-center justify-between gap-3 min-[961px]:flex-1">
          <h1 className="folio-title">
            {reviewing ? "Review import" : count ? "Import complete" : "Import jobs"}
          </h1>
          {!count && (
            <Link className="flex min-h-9 items-center gap-2 text-sm font-semibold hover:underline" href="/jobs">
              <ArrowLeft className="size-4" aria-hidden /> Back to jobs
            </Link>
          )}
        </div>
        {source && (
          <p className="flex min-w-0 flex-[1_1_11rem] items-center justify-start gap-2 text-sm text-muted-foreground min-[961px]:justify-end">
            <FileSpreadsheet className="size-4 shrink-0" aria-hidden />
            <bdi>{source.file.name}</bdi>
            {preview && <span className="shrink-0">· {preview.rows.length} {preview.rows.length === 1 ? "row" : "rows"}</span>}
          </p>
        )}
        <JobImportUploadForm
          beforeRead={() => {
            if (source && !count && !confirmDiscard()) return false;
            reset();
            return true;
          }}
          disabled={locked}
          upload={upload}
          complete={count > 0}
          selected={source?.file}
        />
      </div>
      {!source && (
        <div className="max-w-[66ch] space-y-2 text-sm text-muted-foreground">
          <p>Only ready jobs are added when you confirm. Review possible matches separately.
            Exact URL matches are always skipped.</p>
          <p>Working from links?{" "}
            <Link className="font-semibold text-accent-foreground underline underline-offset-2" href="/jobs/new/bulk">
              Add jobs from URLs
            </Link>
          </p>
        </div>
      )}
      {count > 0 && (
        <div className="space-y-4 rounded-lg bg-card p-5">
          <p role="status" className="folio-section flex items-start gap-2">
            <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
            Imported {count} {count === 1 ? "job" : "jobs"}.{skipped > 0 && ` Skipped ${skipped}.`}
          </p>
          {skipped > 0 && (
            <details>
              <summary className="min-h-9 text-sm font-semibold hover:underline">Skipped rows</summary>
              <ul className="divide-y text-sm">
                {preview?.rows.filter((row) => row.outcome !== "valid").map((row) => (
                  <li key={row.rowNumber} className="py-2">
                    <strong>Line {row.rowNumber} · </strong>
                    {row.duplicateReason || row.errors.join(" ") || "Excluded from import"}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <LinkButton href="/jobs">View jobs</LinkButton>
        </div>
      )}
      {reviewing && req && (
        <div className={styles.review}>
          <fieldset disabled={locked} className={`${styles.rail} ${styles.row} space-y-3`}>
            <JobImportMappingForm
              columns={source.columns}
              mapping={req.mapping}
              change={(field, key) => {
                if (Object.values(req.corrections).some((c) => c[field] !== undefined))
                  setRemapped((current) => Array.from(new Set([...current, field])));
                update({ ...req, mapping: { ...req.mapping, [field]: key } });
              }}
            />
            {remapped.map((field) => (
              <div className="space-y-2 border-t pt-3 text-sm" key={field}>
                <p>Mapping changed for {JOB_IMPORT_FIELDS.find((f) => f.field === field)?.label}.
                  Keep your corrections or replace them with the new column values.</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={!req.mapping[field]}
                    onClick={() => setRemapped(remapped.filter((f) => f !== field))}
                  >
                    Keep corrections
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const corrections = Object.fromEntries(
                        Object.entries(req.corrections).map(([line, values]) => [
                          line,
                          Object.fromEntries(
                            Object.entries(values).filter(([key]) => key !== field),
                          ),
                        ]),
                      );
                      update({ ...req, corrections });
                      setRemapped(remapped.filter((f) => f !== field));
                    }}
                  >
                    Use new mapping
                  </Button>
                </div>
              </div>
            ))}
            <div role="status" className="space-y-1 border-t pt-3 text-sm">
              {pending ? progress : preview && result.token && !result.uncertain ? (
                <>
                  <p className="font-bold">{preview.validRowCount} ready{skipped > 0 && ` · ${skipped} skipped`}</p>
                  {skipped > 0 && (
                    <p className="folio-meta">
                      {[
                        preview.invalidRowCount > 0 && `${preview.invalidRowCount} invalid`,
                        preview.likelyDuplicateCount > 0 && `${preview.likelyDuplicateCount} ${preview.likelyDuplicateCount === 1 ? "match" : "matches"}`,
                        excluded > 0 && `${excluded} excluded`,
                      ].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  <p>{preview.validRowCount ? "Only ready jobs will be saved when you confirm."
                    : "Review skipped lines and refresh after making changes."}</p>
                </>
              ) : !result.uncertain && (
                <p className="font-semibold text-deadline">
                  {remapped.length ? "Review corrections before refreshing."
                    : preview ? "Preview out of date. Refresh before confirming."
                    : "Check the column mapping and refresh the preview."}
                </p>
              )}
            </div>
            {preview && (
              <div className="flex flex-wrap gap-x-4 text-sm font-semibold underline-offset-2">
                {issue && (
                  <a className="inline-block py-1 underline hover:text-accent-foreground" href={"#line-" + issue.rowNumber}>
                    First issue · Line {issue.rowNumber}
                  </a>
                )}
                <a className="inline-block py-1 underline hover:text-accent-foreground" href="#review-actions">Review actions</a>
              </div>
            )}
          </fieldset>
          <fieldset disabled={locked} aria-busy={pending} className={styles.rows}>
            {preview ? (
              <JobImportPreviewTable
                {...req}
                separate={separate}
                preview={preview}
                stale={!result.token}
                toggle={(line, include) =>
                  update({
                    ...req,
                    excluded: include
                      ? req.excluded.filter((n) => n !== line)
                      : [...req.excluded, line],
                  })
                }
                correct={(line, field, value) =>
                  update({
                    ...req,
                    corrections: {
                      ...req.corrections,
                      [line]: { ...req.corrections[line], [field]: value },
                    },
                  })
                }
              />
            ) : (
              <p className="text-muted-foreground">
                {pending ? "Preparing job details…" : "Check the mapping and refresh to review individual jobs."}
              </p>
            )}
          </fieldset>
          <div id="review-actions" tabIndex={-1} className={`${styles.actions} grid gap-2`}>
            {result.error && <p role="alert" className="text-sm text-destructive">{result.error}</p>}
            <Button
              type="button"
              variant={result.token || !preview ? "secondary" : "default"}
              disabled={locked || !!remapped.length}
              onClick={() => run(req, "preview", source.file)}
            >
              Refresh preview
            </Button>
            <Button
              type="button"
              disabled={pending || !result.token || !preview?.validRowCount}
              onClick={() => run(req, result.uncertain ? "lookup" : "confirm", source.file)}
            >
              {result.uncertain ? "Check saved rows" : "Confirm import"}
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={cancel}>
              Cancel import
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
