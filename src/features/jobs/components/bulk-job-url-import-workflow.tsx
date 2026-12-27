"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CircleAlert, CircleCheck } from "lucide-react";
import { LinkButton } from "@/components/ui/link-button";
import styles from "./import-review.module.css";
import { unstable_rethrow } from "next/navigation";
import { Button } from "@/components/ui/button";
import { confirmDiscard, useDirtyGuard } from "@/hooks/use-dirty-guard";
import { reviewBulkJobUrls } from "../bulk-job-url-import-actions";
import type { BulkJobUrlImportItem } from "../bulk-job-url-import-service";
import { toJobFormValues, type JobFormValues } from "../job-form-state";
import { classifyRows, urlProposal, type Candidate } from "../import-validation";
import { JobFormFields } from "./job-form-fields";
import { ReviewOutcome, RowEvidence } from "./row-evidence";
import { useImportReview } from "./use-import-review";

type Item = {
  source: BulkJobUrlImportItem;
  line: number;
  draft: JobFormValues;
  selected: boolean;
  saved?: string;
};
function request(proof: string, items: Item[]) {
  return {
    kind: "bulk" as const,
    proof,
    items: items
      .filter((i) => i.source.status === "success" && !i.saved)
      .map(({ line, draft, selected }) => ({ line, draft, selected })),
  };
}
export function BulkJobUrlImportWorkflow({ draftToken }: { draftToken: string }) {
  const [token] = useState(draftToken);
  const [text, setText] = useState("");
  const [proof, setProof] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { run, invalidate, result, progress, pending, locked, separate } = useImportReview();
  const active = request(proof, items);
  const known = new Map<string, Candidate>();
  for (const row of result.preview?.rows ?? [])
    for (const match of row.matches) if (match.id) known.set(match.id, match);
  for (const item of items) {
    if (!item.saved || result.token) continue;
    const job = urlProposal(item.line, item.draft, true).job;
    if (job) known.set(item.saved, { ...job, id: item.saved });
  }
  function classify(all = false) {
    return classifyRows(
      active.items.map((i) => urlProposal(i.line, i.draft, all || i.selected)),
      Array.from(known.values()),
      all ? {} : separate.choices,
    );
  }
  const live = result.token && result.preview ? result.preview : classify();
  const ready = live.validRowCount;
  const busy = loading || locked;
  function reset() {
    setText("");
    setItems([]);
    setProof("");
    setError("");
    invalidate(true);
  }
  useDirtyGuard(!!text && (!proof || active.items.length > 0), reset);

  async function fetchSources() {
    if (busy) return;
    setLoading(true);
    setError("");
    try {
      const data = await reviewBulkJobUrls(text, token);
      if (!data.success) {
        setError(data.formError);
        return;
      }
      const list = data.items.map((source) => ({
        source,
        line: source.lineNumber,
        draft: source.status === "success" ? toJobFormValues(source.seed) : {},
        selected: source.status === "success",
      }));
      setProof(data.proof);
      setItems(list);
      const initial = request(data.proof, list);
      if (initial.items.length) await run(initial, "preview");
    } catch (error) {
      unstable_rethrow(error);
      setError("URL review failed. Check the list and retry.");
    } finally {
      setLoading(false);
    }
  }
  function edit(next: Item[]) {
    invalidate();
    setItems(next);
  }
  function update(line: number, patch: Partial<Item>) {
    edit(items.map((i) => (i.line === line ? { ...i, ...patch } : i)));
  }
  async function save() {
    const next = await run(active, result.uncertain ? "lookup" : "confirm");
    if (!next?.saved) return;
    setItems((current) =>
      current.map((item) =>
        next.saved?.[item.line] ? { ...item, saved: next.saved[item.line], selected: false } : item,
      ),
    );
  }
  const savedCount = items.filter((i) => i.saved).length;
  const unavailable = items.filter((i) => i.source.status === "unavailable").length;
  const failures = items.filter((i) => i.source.status === "failure").length;
  const issue = items.find((item) => !item.saved &&
    (item.source.status !== "success" || live.rows.some((r) =>
      r.rowNumber === item.line && ["invalid", "duplicate"].includes(r.outcome),
    )),
  );
  const hasDrafts = !!active.items.length;
  const canRevise = !hasDrafts && !savedCount;
  const skipped = items.length - ready - savedCount;

  function reviseUrls() {
    // Keep the input, but a new retrieval must get a fresh proof and review.
    setItems([]);
    setProof("");
    setError("");
    invalidate(true);
    requestAnimationFrame(() => document.getElementById("bulk-job-urls")?.focus());
  }

  return (
    <div className={proof ? "space-y-5" : "mx-auto max-w-3xl space-y-5"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="folio-title">{proof ? "Review postings" : "Add jobs from URLs"}</h1>
        <Link className="flex min-h-9 items-center gap-2 text-sm font-semibold hover:underline" href="/jobs">
          <ArrowLeft className="size-4" aria-hidden /> Back to jobs
        </Link>
      </div>
      {!proof ? (
        <fieldset disabled={busy} className="min-w-0 space-y-3 rounded-lg bg-card p-5">
          <label htmlFor="bulk-job-urls" className="folio-section block">Job posting URLs</label>
          <p id="bulk-help" className="text-sm text-muted-foreground">
            Paste one public posting per line, up to 20 URLs and 50,000 characters.
            Review and correct entries before saving.
          </p>
          <textarea
            className="folio-field"
            rows={6}
            id="bulk-job-urls"
            name="postings"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://example.org/jobs/editor…"
            aria-invalid={!!error}
            aria-describedby={error ? "bulk-help bulk-error" : "bulk-help"}
            value={text}
            onChange={(e) => {
              setError("");
              setText(e.currentTarget.value);
            }}
          />
          {error && <p role="alert" id="bulk-error" className="text-destructive">{error}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={fetchSources} disabled={!text.trim()}>
              Review URLs
            </Button>
            {loading ? <p role="status">Checking postings…</p> : (
              <Link href="/jobs/new" className="py-2 text-sm font-semibold underline underline-offset-2 hover:text-accent-foreground">
                Add a job manually
              </Link>
            )}
          </div>
        </fieldset>
      ) : (
        <div className={styles.review}>
          <fieldset disabled={busy} className={`${styles.rail} ${styles.row} space-y-3`}>
            <h2 className="folio-section">{canRevise ? "Check your links" : "Your selection"}</h2>
            <div role="status" className="space-y-1 text-sm">
              {canRevise ? (
                <p>Edit your submitted URLs to retry, or add a job manually.</p>
              ) : (
                <p className="font-bold">
                  {[hasDrafts && `${ready} ready`, savedCount > 0 && `${savedCount} saved`,
                    skipped > 0 && `${skipped} skipped`].filter(Boolean).join(" · ")}
                </p>
              )}
              {progress || (hasDrafts && (
                !result.token ? (
                  <p className="font-semibold text-deadline">Counts are provisional. Refresh to review the remaining jobs.</p>
                ) : !result.uncertain && (
                  <p>{ready ? "Only ready jobs will be added." : "Select or correct a job to continue."}</p>
                )
              ))}
              {savedCount > 0 && <p>Saved jobs won’t be added again.</p>}
            </div>
            {unavailable + failures > 0 && (
              <p className="folio-meta">
                {[unavailable > 0 && `${unavailable} unavailable`,
                  failures > 0 && `${failures} could not be retrieved`].filter(Boolean).join(" · ")}
              </p>
            )}
            {hasDrafts && (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    const eligible = new Set(
                      classify(true)
                        .rows.filter((r) => r.outcome === "valid")
                        .map((r) => r.rowNumber),
                    );
                    edit(items.map((i) => ({ ...i, selected: eligible.has(i.line) })));
                  }}
                >
                  Select all eligible
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => edit(items.map((i) => ({ ...i, selected: false })))}
                >
                  Deselect all
                </Button>
              </div>
            )}
            <details>
              <summary>Submitted URLs</summary>
              <textarea aria-label="Submitted URLs" className="folio-field" rows={6} value={text} readOnly />
            </details>
            <div className="flex flex-wrap gap-x-4 text-sm font-semibold underline-offset-2">
              {issue && (
                <a href={"#line-" + issue.line} className="py-1 underline hover:text-accent-foreground">
                  First issue · Line {issue.line}
                </a>
              )}
              <a href="#review-actions" className="py-1 underline hover:text-accent-foreground">Review actions</a>
            </div>
          </fieldset>
          <fieldset disabled={busy} className={`${styles.rows} space-y-3`}>
            <legend className="sr-only">Posting details</legend>
            {!items.length && <p>All lines removed. Edit the original URLs or start over.</p>}
            {items.map(({ line, source, draft, saved, selected }) => {
              const row = live.rows.find((r) => r.rowNumber === line);
              return (
                <article key={line} className={styles.row} id={"line-" + line} tabIndex={-1}>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
                    <h2 className="text-sm font-semibold">
                      {row && !saved ? (
                        <label className="flex min-h-8 cursor-pointer items-center gap-2 pointer-coarse:min-h-11">
                          <input
                            type="checkbox"
                            className="size-4 shrink-0"
                            checked={selected}
                            onChange={(e) => update(line, { selected: e.currentTarget.checked })}
                          />
                          Include line {line} if eligible
                        </label>
                      ) : "Line " + line}
                    </h2>
                    {row && !saved && <ReviewOutcome row={row} stale={!result.token ? "Provisional" : false} />}
                  </div>
                  {saved ? (
                    <>
                      <p className="flex items-start gap-2 font-bold text-success">
                        <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden /> Saved
                      </p>
                      <a
                        className="inline-block py-2 font-semibold underline underline-offset-2 hover:text-accent-foreground"
                        href={"/jobs/" + encodeURIComponent(saved)}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <bdi>{draft.company}</bdi> · <bdi>{draft.title}</bdi>
                        <span className="sr-only"> in a new tab</span>
                      </a>
                    </>
                  ) : source.status === "success" && row ? (
                    <>
                      <RowEvidence row={row} separate={separate} />
                      <p className="folio-meta">Source · {source.seed.source ?? source.source.kind}</p>
                      {source.warnings.map((w, i) => (
                        <p key={i} className="mt-1 text-sm text-deadline">{w.message}</p>
                      ))}
                    </>
                  ) : source.status !== "success" && (
                    <>
                      <p className={`flex items-center gap-2 font-bold ${source.status === "unavailable" ? "text-deadline" : "text-destructive"}`}>
                        <CircleAlert className="size-4 shrink-0" aria-hidden />
                        {source.status === "unavailable" ? "Posting unavailable" : "Could not retrieve posting"}
                      </p>
                      <p className="text-sm">{source.message}</p>
                    </>
                  )}
                  {source.submittedUrl !== row?.job?.url && (
                    <p className="folio-meta mt-1">Submitted URL · <bdi>{source.submittedUrl}</bdi></p>
                  )}
                  {!saved && (
                    <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
                      {source.status === "success" && row ? (
                        <details className="min-w-0 flex-1 open:basis-full">
                          <summary>Edit line {line}</summary>
                          <div className="space-y-3 py-2">
                            <JobFormFields
                              idPrefix={"line-" + line + "-"}
                              values={draft}
                              errors={row.fieldErrors}
                              onValueChange={(field, value) =>
                                update(line, { draft: { ...draft, [field]: value } })
                              }
                            />
                          </div>
                        </details>
                      ) : (
                        <a href="/jobs/new" target="_blank" rel="noopener noreferrer"
                          className="py-2 text-sm font-semibold underline underline-offset-2 hover:text-accent-foreground">
                          Add manually<span className="sr-only"> in a new tab</span>
                        </a>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        aria-label={"Remove line " + line}
                        onClick={() => edit(items.filter((i) => i.line !== line))}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                </article>
              );
            })}
          </fieldset>
          <div id="review-actions" tabIndex={-1} className={`${styles.actions} grid gap-2`}>
            {(error || result.error) && <p className="text-sm text-destructive" role="alert">{error || result.error}</p>}
            {hasDrafts && (
              <>
                <Button
                  type="button"
                  variant={result.token ? "secondary" : "default"}
                  disabled={busy}
                  onClick={() => run(active, "preview")}
                >
                  Refresh preview
                </Button>
                <Button
                  type="button"
                  disabled={loading || pending || !result.token || !ready}
                  onClick={save}
                >
                  {result.uncertain ? "Check saved rows" : "Add selected jobs (" + ready + ")"}
                </Button>
              </>
            )}
            {!!savedCount && <LinkButton href="/jobs" variant={hasDrafts ? "secondary" : "primary"}>View jobs</LinkButton>}
            {canRevise && (
              <Button type="button" disabled={busy} onClick={reviseUrls}>Edit submitted URLs</Button>
            )}
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                if (!hasDrafts || confirmDiscard()) reset();
              }}
            >
              Start over
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
