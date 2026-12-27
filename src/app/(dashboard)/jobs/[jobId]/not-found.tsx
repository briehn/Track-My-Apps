import { EmptyState } from "@/components/empty-states/empty-state";
import { BackLink } from "@/features/jobs/components/record-link";

export default function JobNotFound() {
  return (
    <EmptyState
      title="Job not found"
      description="We couldn’t find this job in your workspace. Check the link or look for it in your saved jobs."
      action={<BackLink />}
    />
  );
}
