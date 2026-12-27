import { requireUser } from "@/features/auth/require-user";
import { issueDraft } from "@/lib/writes";
import { JobCreateForm } from "@/features/jobs/components/job-create-form";
import Link from "next/link";

export const metadata = { title: "Add a job | Track My Apps" };

export default async function NewJobPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-3">
        <Link href="/jobs" className="inline-flex min-h-7 items-center text-sm font-bold text-accent-foreground hover:underline">← Back to jobs</Link>
        <h1 className="folio-title">Add job</h1>
        <p className="text-muted-foreground">Start with the company and job title, or preview a posting to fill in the blanks.</p>
      </div>
      <JobCreateForm draftToken={issueDraft(user.id, "job")} />
    </div>
  );
}
