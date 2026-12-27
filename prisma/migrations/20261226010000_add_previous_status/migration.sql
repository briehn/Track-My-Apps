-- Historical and imported archives have no known prior stage.
ALTER TABLE "Job"
  ADD COLUMN "previousStatus" "ApplicationStatus",
  ADD CONSTRAINT "Job_previousStatus_archive_check" CHECK (
    "previousStatus" IS NULL OR
    ("status" = 'ARCHIVED' AND "previousStatus" <> 'ARCHIVED')
  );
