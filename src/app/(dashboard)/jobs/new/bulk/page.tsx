import { requireUser } from "@/features/auth/require-user";
import { BulkJobUrlImportWorkflow } from "@/features/jobs/components/bulk-job-url-import-workflow";
import { issueDraft } from "@/lib/writes";

export const metadata = { title: "Add jobs from links | Track My Apps" };

export default async function BulkAddJobsPage() {
  const user = await requireUser();
  return <BulkJobUrlImportWorkflow draftToken={issueDraft(user.id, "bulk")} />;
}
