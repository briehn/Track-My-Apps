import { useState } from "react";
import { dayKey } from "@/lib/calendar";
import { Button } from "@/components/ui/button";
import {
  JOB_IMPORT_FIELDS,
  type JobImportColumnMapping,
  type JobImportField,
} from "../import-mapping";
import type { JobImportPreviewResult, Corrections } from "../import-validation";
import { ProposedFields, ReviewOutcome, RowEvidence } from "./row-evidence";
import type { SeparateReview } from "./use-import-review";
import styles from "./import-review.module.css";

export function JobImportPreviewTable({
  preview,
  separate,
  stale,
  excluded,
  corrections,
  toggle,
  correct,
  mapping,
}: {
  preview: JobImportPreviewResult;
  separate: SeparateReview;
  stale: boolean;
  excluded: number[];
  mapping: JobImportColumnMapping;
  corrections: Corrections;
  toggle: (line: number, include: boolean) => void;
  correct: (line: number, field: JobImportField, value: string) => void;
}) {
  const [editing, setEditing] = useState<number>();
  return (
    <section aria-label="Review jobs" className="space-y-3">
      {preview.rows.map((row) => {
        const n = row.rowNumber;
        return (
          <article className={styles.row} key={n} tabIndex={-1} id={"line-" + n}>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
              <h2>
                <label className="flex min-h-8 cursor-pointer items-center gap-2 text-sm font-semibold pointer-coarse:min-h-11">
                  <input
                    type="checkbox"
                    className="size-4 shrink-0"
                    checked={!excluded.includes(n)}
                    onChange={(e) => toggle(n, e.currentTarget.checked)}
                  />
                  Include line {n} if eligible
                </label>
              </h2>
              <ReviewOutcome row={row} stale={stale} />
            </div>
            {!row.job && (
              <p className="folio-section mb-2">
                <bdi>{row.fieldValues?.company || "Missing company"}</bdi> ·{" "}
                <bdi>{row.fieldValues?.title || "Missing title"}</bdi>
              </p>
            )}
            <div id={"evidence-" + n}>
              <RowEvidence row={row} separate={separate} showFields={false} />
            </div>
            {(["deadline", "followUpDate"] as const).map((field) => {
              const value = row.fieldValues?.[field];
              const date = field === "deadline" ? row.job?.deadline : row.job?.followUpAt;
              return value && date && value !== dayKey(date) ? (
                <p className="text-sm" key={field}>
                  {field === "deadline" ? "Deadline" : "Job reminder"} · {value} → {dayKey(date)}
                </p>
              ) : null;
            })}
            <div className="mt-1 flex flex-wrap items-center gap-x-5">
              {row.job && <ProposedFields job={row.job} />}
              <Button
                variant="link"
                size="sm"
                className="px-0"
                type="button"
                aria-expanded={editing === n}
                onClick={() => setEditing(editing === n ? undefined : n)}
              >
                Correct line {n}
              </Button>
              {corrections[n] && Object.keys(corrections[n]).length > 0 && (
                <span className="folio-meta">{stale ? "Edited · Refresh to check" : "Corrections included"}</span>
              )}
              {stale && (editing === n || corrections[n] || separate.choices[n]) && (
                <a href="#review-actions" className="ml-auto py-2 text-sm font-semibold underline underline-offset-2 hover:text-accent-foreground">
                  Review changes
                </a>
              )}
            </div>
            {editing === n && (
              <fieldset
                aria-invalid={!!row.errors.length && !stale}
                aria-describedby={row.errors.length ? "evidence-" + n : undefined}
                className="mt-3 grid min-w-0 gap-3 min-[961px]:grid-cols-2"
              >
                <legend className="sr-only">Corrections for line {n}</legend>
                {JOB_IMPORT_FIELDS.filter((f) => mapping[f.field]).map(({ label, field }) => (
                  <label className="min-w-0 text-sm font-semibold" key={field}>
                    {field === "followUpDate" ? "Job reminder" : label}
                    <textarea
                      className="folio-field mt-1 font-normal"
                      name={"correction-" + n + "-" + field}
                      autoComplete="off"
                      rows={field === "description" ? 5 : 1}
                      value={corrections[n]?.[field] ?? row.fieldValues?.[field] ?? ""}
                      onChange={(e) => correct(n, field, e.currentTarget.value)}
                    />
                  </label>
                ))}
              </fieldset>
            )}
          </article>
        );
      })}
      {preview.rows.length > 3 && (
        <a href="#review-actions" className="hidden py-2 text-sm font-semibold underline underline-offset-2 hover:text-accent-foreground min-[731px]:inline-block">
          Return to review actions
        </a>
      )}
    </section>
  );
}
