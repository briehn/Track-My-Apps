import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { DashboardSummary } from "../dashboard-queries";
import { APPLICATION_STATUSES } from "../status";
import { StageLabel } from "./stage-label";

export function JobSnapshot({ summary }: {summary: DashboardSummary}) {
  return (
    <section className={summary.total ? "rounded-lg border bg-card p-5" : "mt-6 border-t pt-5"} id="job-status" tabIndex={-1}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-1">
        <h2 className="folio-section">Job status</h2>
        <span className="folio-meta">{summary.activeTotal} active · {summary.total} total</span>
      </div>
      <div className={summary.total ? undefined : "grid gap-x-6 min-[520px]:grid-cols-2 min-[731px]:grid-cols-3"}>
      {APPLICATION_STATUSES.map(status => (
        <Link key={status} prefetch={false} className="flex min-h-11 items-center gap-3 border-t py-2 hover:bg-muted"
          href={status === "ARCHIVED" ? "/jobs?status=archived" : "/jobs?statuses=" + status}>
          <StageLabel status={status} />
          <strong className="ml-auto text-right">{summary.statusCounts[status]}</strong>
          <ChevronRight size={16} className="text-muted-foreground" aria-hidden="true" />
        </Link>
      ))}
      </div>
    </section>
  );
}
