import { z } from "zod";

import { clearable, optionalDay, optionalField } from "@/lib/form-fields";
import { safeExternalUrlSchema } from "@/lib/url";
import { APPLICATION_STATUSES } from "@/features/jobs/status";

export const containsLetter = /\p{L}/u;

const humanReadableRequiredString = (requiredMessage: string, letterMessage: string) =>
  z.string().trim().min(1, requiredMessage).regex(containsLetter, letterMessage);

const optionalTrimmedString = optionalField(z.string().trim());
const optionalUrl = optionalField(safeExternalUrlSchema);

const optionalInteger = optionalField(z.preprocess(
  (value) => typeof value === "string" && /^\d+$/.test(value.trim()) ? Number(value) : value,
  z.number("Enter a whole number.").int("Enter a whole number.").nonnegative("Enter zero or more.")
    .max(2_147_483_647, "Enter a salary no higher than 2,147,483,647."),
));

const jobDetailsFields = {
  company: humanReadableRequiredString(
    "Company is required.",
    "Company must include at least one letter.",
  ),
  title: humanReadableRequiredString(
    "Title is required.",
    "Job title must include at least one letter.",
  ),
  location: optionalTrimmedString,
  remoteType: optionalField(z.enum(["ONSITE", "HYBRID", "REMOTE"])),
  employmentType: optionalField(z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERNSHIP", "TEMPORARY"])),
  source: optionalTrimmedString,
  url: optionalUrl,
  salaryMin: optionalInteger,
  salaryMax: optionalInteger,
  salaryCurrency: optionalTrimmedString,
  description: optionalTrimmedString,
  deadline: optionalDay,
  followUpAt: optionalDay,
};

export function hasValidSalaryRange(input: { salaryMax?: number | null; salaryMin?: number | null }) {
  return (
    input.salaryMin == null ||
    input.salaryMax == null ||
    input.salaryMin <= input.salaryMax
  );
}

export const salaryRangeRefinement = {
  message: "Minimum salary must be less than or equal to maximum salary.",
  path: ["salaryMax"],
};

const jobDetailsSchema = z.object(jobDetailsFields).refine(hasValidSalaryRange, salaryRangeRefinement);

// This is the source-independent, validated job data contract. Importers can
// produce it without depending on a form, database client, or user identity.
export const jobDraftSchema = jobDetailsSchema;

export type JobDraft = z.infer<typeof jobDraftSchema>;

// Importers may not have every required job field. A seed is review-stage data
// only; the existing create-job schema remains the ready-to-save boundary.
export const jobImportSeedSchema = z
  .object(jobDetailsFields)
  .partial()
  .refine(hasValidSalaryRange, salaryRangeRefinement);

export type JobImportSeed = z.infer<typeof jobImportSeedSchema>;

export const createJobSchema = jobDraftSchema;

export type CreateJobInput = z.infer<typeof createJobSchema>;

export const updateJobSchema = z.object({
  jobId: z.string().min(1, "Job is required."),
  company: jobDetailsFields.company.optional(),
  title: jobDetailsFields.title.optional(),
  location: clearable(optionalTrimmedString),
  remoteType: clearable(jobDetailsFields.remoteType),
  employmentType: clearable(jobDetailsFields.employmentType),
  source: clearable(optionalTrimmedString),
  url: clearable(optionalUrl),
  salaryMin: clearable(optionalInteger),
  salaryMax: clearable(optionalInteger),
  salaryCurrency: clearable(optionalTrimmedString),
  description: clearable(optionalTrimmedString),
  deadline: clearable(optionalDay),
  followUpAt: clearable(optionalDay),
}).refine(hasValidSalaryRange, salaryRangeRefinement);

export type UpdateJobInput = z.infer<typeof updateJobSchema>;

export const jobIdSchema = z.object({
  jobId: z.string().min(1, "Job is required."),
});

export type JobIdInput = z.infer<typeof jobIdSchema>;

export const deleteJobSchema = jobIdSchema.extend({
  confirmDelete: z.literal("on", {
    message: "Confirm permanent deletion before deleting this job.",
  }),
});

export type DeleteJobInput = z.infer<typeof deleteJobSchema>;

export const updateJobStatusSchema = z.object({
  jobId: z.string().min(1, "Job is required."),
  status: z.enum(APPLICATION_STATUSES).exclude(["ARCHIVED"]),
});

export type UpdateJobStatusInput = z.infer<typeof updateJobStatusSchema>;
