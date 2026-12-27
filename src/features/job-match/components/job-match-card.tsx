import { Badge } from "@/components/ui/badge";
import { ReportList, ReportWarnings } from "@/features/ai-usage/components/report-list";
import type { JobMatchReport } from "../schemas";

const fitLabels = { LOW: "Low", MODERATE: "Moderate", STRONG: "Strong" };

export function JobMatchCard({ report }: { report: JobMatchReport }) {
  return (
    <section className="space-y-3 border-t pt-5">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="folio-section">Match report</h3>
        <Badge variant="info">{fitLabels[report.fitLevel]} fit</Badge>
        <span className="folio-meta min-[520px]:ml-auto">Temporary report</span>
      </div>
      <p className="max-w-[68ch] text-base leading-[1.5625rem]" dir="auto">{report.overallFitSummary}</p>
      <ReportWarnings warnings={report.warnings} />
      <details>
        <summary className="min-h-10 py-2 font-semibold hover:underline pointer-coarse:min-h-11">
          View detailed match breakdown
        </summary>
        <div className="mt-2 grid gap-5 min-[961px]:grid-cols-2">
          <ReportList items={report.matchingSkills} title="Matching skills" />
          <ReportList items={report.missingOrWeakSkills} title="Missing or weak skills" />
          <ReportList items={report.relevantProfileEvidence} title="Relevant profile evidence" />
          <ReportList items={report.resumeImprovementSuggestions} title="Resume improvement suggestions" />
          <ReportList items={report.interviewPrepFocusAreas} title="Interview prep focus areas" />
        </div>
      </details>
    </section>
  );
}
