import { useState } from "react";
import { CircleAlert, CircleCheck, MinusCircle } from "lucide-react";
import { dayKey } from "@/lib/calendar";
import { JOB_IMPORT_FIELDS } from "../import-mapping";
import type { Candidate, JobImportPreviewRow, ImportableJobRecord } from "../import-validation";
import { normalizeJobUrl } from "../importers/duplicate-detection";
import { optionLabels } from "../list-draft";
import { isApplicationStatus, statusLabels } from "../status";
import type { SeparateReview } from "./use-import-review";

function Facts({ value, compare = false }: { value: Candidate; compare?: boolean }) {
  const paused = value.status === "REJECTED" || value.status === "ARCHIVED";
  const deadline = value.deadline ? dayKey(value.deadline) : null;
  const reminder = value.followUpAt ? dayKey(value.followUpAt) : null;
  return (
    <>
      <p>
        Stage · {value.status && isApplicationStatus(value.status) ? statusLabels[value.status] : "Unknown"}
        {(compare || value.location) && <> · <bdi>{value.location || "No location"}</bdi></>}
      </p>
      {(compare || value.url) && <p dir="ltr" className="text-muted-foreground">{value.url || "No URL"}</p>}
      {(compare || deadline || reminder) && (
        <p className="folio-meta">
          {(compare || deadline) && `Deadline ${deadline ?? "—"}`}
          {(compare || (deadline && reminder)) && " · "}
          {(compare || reminder) && `Reminder ${reminder ?? "—"}`}
          {paused && (deadline || reminder) && " · Paused"}
        </p>
      )}
    </>
  );
}

function Comparison({ value, exact }: { value: Candidate; exact: boolean }) {
  return (
    <div className="min-w-0 space-y-1 rounded-md bg-muted p-3">
      <p className="font-semibold">
        {value.id ? (
          <a
            className="inline-block min-h-6 underline underline-offset-2 hover:text-accent-foreground"
            href={"/jobs/" + encodeURIComponent(value.id)}
            target="_blank"
            rel="noopener noreferrer"
          >
            Existing job<span className="sr-only"> · {value.title} at {value.company}
              {value.location && ", " + value.location} in a new tab</span>
          </a>
        ) : "Line " + value.rowNumber}
        {exact ? " · Same URL" : " · Same company and title"}
      </p>
      <p><bdi>{value.company}</bdi> · <bdi>{value.title}</bdi></p>
      <Facts value={value} compare />
    </div>
  );
}

export function ProposedFields({ job }: { job: ImportableJobRecord }) {
  const [open, setOpen] = useState(false);
  const values = {
    ...job,
    status: statusLabels[job.status],
    remoteType: job.remoteType && optionLabels[job.remoteType],
    employmentType: job.employmentType && optionLabels[job.employmentType],
    deadline: job.deadline && dayKey(job.deadline),
    followUpDate: job.followUpAt && dayKey(job.followUpAt),
  };
  return (
    <details className="min-w-0 open:basis-full" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="w-fit py-2 font-semibold hover:underline">All proposed fields</summary>
      {open && <dl className="rounded-md bg-muted px-3 py-1">
        {[...JOB_IMPORT_FIELDS, { field: "salaryCurrency", label: "Currency" } as const].map(({ field, label }) => (
          <div className="grid gap-1 py-1.5 min-[540px]:grid-cols-[9rem_1fr]" key={field}>
            <dt className="text-muted-foreground">{field === "followUpDate" ? "Job reminder" : label}</dt>
            <dd dir="auto" className="min-w-0 whitespace-pre-wrap">{values[field] ?? "—"}</dd>
          </div>
        ))}
      </dl>}
    </details>
  );
}

const outcomes = {
  valid: { icon: CircleCheck, label: "Ready", color: "text-success" },
  invalid: { icon: CircleAlert, label: "Invalid", color: "text-destructive" },
  duplicate: { icon: CircleAlert, label: "Duplicate · Skipped", color: "text-deadline" },
  excluded: { icon: MinusCircle, label: "Excluded", color: "text-muted-foreground" },
};

export function ReviewOutcome({ row, stale }: { row: JobImportPreviewRow; stale: boolean | "Provisional" }) {
  const { icon: Icon, color, label } = outcomes[row.outcome];
  return (
    <span className={`inline-flex items-center gap-1.5 text-[0.8125rem] font-bold ${stale ? "text-muted-foreground" : color}`}>
      <Icon aria-hidden className="size-4 shrink-0" />
      {stale && (stale === true ? "Previous · " : "Provisional · ")}{label}
    </span>
  );
}

export function RowEvidence({ row, separate, showFields = true }: {
  row: JobImportPreviewRow;
  separate: SeparateReview;
  showFields?: boolean;
}) {
  const line = row.rowNumber;
  const checked = !!separate.choices[line];
  const incomingUrl = normalizeJobUrl(row.job?.url);
  return (
    <div className="min-w-0 space-y-1 text-sm [overflow-wrap:anywhere]">
      {row.errors.map((error, i) => (
        <p className="font-medium text-destructive" key={i}>{error}</p>
      ))}
      {row.job && !row.matchType && (
        <>
          <p className="folio-section">
            <span className="sr-only">Incoming </span>
            <bdi>{row.job.company}</bdi> · <bdi>{row.job.title}</bdi>
          </p>
          <Facts value={row.job} />
        </>
      )}
      {row.job && row.matchType && (
        <>
          <p className="folio-section">
            {row.matchType === "url" ? "Exact URL · Skip locked" : "Possible duplicate"}
          </p>
          <div className="grid gap-3 pt-2 min-[961px]:grid-cols-2">
            <div className="min-w-0 space-y-1 rounded-md bg-muted p-3">
              <p className="min-h-6 font-semibold">Incoming</p>
              <p><bdi>{row.job.company}</bdi> · <bdi>{row.job.title}</bdi></p>
              <Facts value={row.job} compare />
            </div>
            <div className="grid min-w-0 gap-3">
              {row.matches.map((match) => (
                <Comparison
                  key={match.id ?? match.rowNumber}
                  value={match}
                  exact={!!incomingUrl && incomingUrl === normalizeJobUrl(match.url)}
                />
              ))}
            </div>
          </div>
          {row.matchType === "labels" && row.selected && (
            <div className="py-1">
              <label className="flex min-h-9 cursor-pointer items-center gap-2 font-semibold pointer-coarse:min-h-11">
                <input
                  type="checkbox"
                  className="size-4 shrink-0"
                  checked={checked}
                  disabled={!separate.offers?.[line]}
                  aria-describedby={"separate-help-" + line}
                  onChange={(e) => separate.choose(line, e.currentTarget.checked)}
                />
                Create separate application for line {line}
              </label>
              <p id={"separate-help-" + line} className="folio-meta">
                {!separate.offers?.[line]
                  ? "Refresh the preview to compare again."
                  : checked
                    ? separate.reviewed
                      ? "Ready to create a separate application. Matching jobs stay unchanged."
                      : "Refresh the preview to review this choice before confirming."
                    : "Skipped by default. Choose this only if the role is distinct."}
              </p>
            </div>
          )}
        </>
      )}
      {row.job?.status === "ARCHIVED" && (
        <p className="folio-meta">Imported archives have an unknown previous stage.</p>
      )}
      {row.job && showFields && <ProposedFields job={row.job} />}
    </div>
  );
}
