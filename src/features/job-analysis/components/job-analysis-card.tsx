import { ReportList } from "@/features/ai-usage/components/report-list";
import { formatInstant } from "@/lib/calendar";

type JobAnalysisCardProps = {
  zone: string;
  analysis: {
    summary: string | null;
    requiredSkills: string[];
    preferredSkills: string[];
    responsibilities: string[];
    keywords: string[];
    seniorityLevel: string | null;
    updatedAt: Date;
  } | null;
};

export function JobAnalysisCard({ analysis, zone }: JobAnalysisCardProps) {
  if (!analysis) return null;
  const sections = [
    { title: "Required skills", items: analysis.requiredSkills },
    { title: "Preferred skills", items: analysis.preferredSkills },
    { title: "Responsibilities", items: analysis.responsibilities },
    { title: "Keywords", items: analysis.keywords },
  ].filter(section => section.items.length > 0);
  return (
    <section className="space-y-3 border-t pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="folio-section">Latest analysis</h3>
        <p className="folio-meta">Last analyzed {formatInstant(analysis.updatedAt, zone)}</p>
      </div>
      {analysis.seniorityLevel && <p className="text-sm font-semibold">Seniority · <bdi>{analysis.seniorityLevel}</bdi></p>}
      {analysis.summary && (
        <p className="max-w-[68ch] text-base leading-[1.5625rem]" dir="auto">{analysis.summary}</p>
      )}
      {!analysis.summary && !analysis.seniorityLevel && !sections.length && (
        <p className="text-sm text-muted-foreground">No details were extracted. Check the saved job description for requirements.</p>
      )}
      {sections.length > 0 && (
        <details>
          <summary className="min-h-10 py-2 font-semibold text-accent-foreground hover:underline pointer-coarse:min-h-11">
            View extracted details
          </summary>
          <div className="mt-2 grid gap-5 min-[961px]:grid-cols-2">
            {sections.map(section => <ReportList key={section.title} {...section} />)}
          </div>
        </details>
      )}
    </section>
  );
}
