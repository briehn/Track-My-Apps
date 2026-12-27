import { LinkButton } from "@/components/ui/link-button";
import { ExportJobMenu } from "@/features/jobs/components/export-job-menu";
import { JobsControlsToolbar } from "@/features/jobs/components/jobs-controls-toolbar";
import { JobList } from "@/features/jobs/components/job-list";
import {
  buildJobsQueryString,
  normalizeJobsLayoutParam,
  normalizeJobsSearchParams,
  type JobsSearchParamsInput,
} from "@/features/jobs/list-params";
import { countJobsInScope, getJobsForCurrentUser } from "@/features/jobs/queries";

export const metadata = { title: "Jobs | Track My Apps" };

export default async function JobsPage({ searchParams }: {
  searchParams: Promise<JobsSearchParamsInput>;
}) {
  const params = await searchParams;
  const filters = normalizeJobsSearchParams(params);
  const layout = normalizeJobsLayoutParam(params);
  const [jobs, active, archived] = await Promise.all([
    getJobsForCurrentUser(filters.view, filters),
    countJobsInScope("active"),
    countJobsInScope("archived"),
  ]);
  const counts = { active, archived };
  const scopeCount = counts[filters.view];
  const noMatches = scopeCount > 0;
  const isArchive = filters.view === "archived";

  return (
    <div className="-mt-2 min-w-0 space-y-3">
      <JobsControlsToolbar applied={filters} layout={layout} counts={counts} resultCount={jobs.length}>
        <ExportJobMenu
          csvExportHref={`/jobs/export?status=${filters.view}`}
          scope={filters.view}
          scopeCount={scopeCount}
          matchingCount={jobs.length}
          xlsxExportHref={`/jobs/export/xlsx${buildJobsQueryString(filters)}`}
        />
      </JobsControlsToolbar>
      {jobs.length ? (
        <JobList jobs={jobs} layout={layout} sort={filters.sort} />
      ) : (
        <section className="space-y-3 rounded-lg border bg-card px-4 py-8 text-center">
          <h2 className="folio-section">
            {noMatches ? "No jobs match these filters" : isArchive ? "No archived jobs" : "No active jobs yet"}
          </h2>
          <p className="text-muted-foreground">
            {noMatches ? "Clear filters or broaden your search to find more jobs."
              : isArchive ? "Archive a job from its Actions menu to pause reminders and keep its history."
              : "Save a company and title to track your next step."}
          </p>
          {!noMatches && !isArchive && <LinkButton href="/jobs/new">Add a job</LinkButton>}
          {!noMatches && isArchive && <LinkButton href="/jobs">View active jobs</LinkButton>}
        </section>
      )}
    </div>
  );
}
