import { ReportList, ReportWarnings } from "@/features/ai-usage/components/report-list";
import type { InterviewPrepReport } from "../schemas";

export function InterviewPrepCard({ report }: { report: InterviewPrepReport }) {
  return (
    <section className="space-y-4 border-t pt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="folio-section">Prep focus summary</h3>
        <span className="folio-meta">Temporary report</span>
      </div>
      <p className="max-w-[68ch] text-base leading-[1.5625rem]" dir="auto">{report.prepSummary}</p>
      <ReportWarnings warnings={report.warnings} />
      <div className="grid gap-5 min-[961px]:grid-cols-3">
        <ReportList items={report.topicsToReview} title="Topics to review" />
        <ReportList items={report.gapsOrWeakAreas} title="Weak areas to prepare" />
        <ReportList items={report.roleSpecificTalkingPoints} title="Role-specific talking points" />
      </div>
      <div className="max-w-[68ch] space-y-4 border-t pt-4">
        <ReportList numbered limit={4} items={report.likelyTechnicalQuestions} title="Technical questions" />
        <ReportList numbered limit={4} items={report.likelyBehavioralQuestions} title="Behavioral / STAR prompts" />
        <ReportList numbered limit={4} items={report.questionsToAskInterviewer} title="Questions to ask the interviewer" />
      </div>
    </section>
  );
}
