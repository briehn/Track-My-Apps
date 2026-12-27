import { requireUser } from "@/features/auth/require-user";
import { JobImportWorkflow } from "@/features/jobs/components/job-import-workflow";
import { issueDraft } from "@/lib/writes";

export const metadata = { title: "Import jobs from CSV | Track My Apps" };

export default async function JobImportPage() {
  const user = await requireUser();
  return <JobImportWorkflow draftToken={issueDraft(user.id, "csv")} />;
}
