import { DetailLink } from "@/features/jobs/components/record-link";
import { notFound } from "next/navigation";

import { JobEditForm } from "@/features/jobs/components/job-edit-form";
import { getJobForCurrentUser } from "@/features/jobs/queries";

type EditJobPageProps = {
  params: Promise<{
    jobId: string;
  }>;
};

export const metadata = { title: "Edit job | Track My Apps" };

export default async function EditJobPage({ params }: EditJobPageProps) {
  const { jobId } = await params;
  const job = await getJobForCurrentUser(jobId);

  if (!job) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-3">
        <DetailLink jobId={job.id} className="inline-flex min-h-7 items-center text-sm font-bold text-accent-foreground hover:underline">
          ← Back to job
        </DetailLink>
        <h1 className="folio-title">Edit job</h1>
        <p className="text-muted-foreground">
          <strong className="text-foreground"><bdi>{job.company}</bdi></strong> · <bdi>{job.title}</bdi>
          {job.location && <> · <bdi>{job.location}</bdi></>}
        </p>
      </div>
      <JobEditForm job={{ ...job, analysis: null }} />
    </div>
  );
}
