-- Provenance is recorded only when a new analysis is saved.
ALTER TABLE "JobAnalysis" ADD COLUMN "sourceDescriptionHash" TEXT;
