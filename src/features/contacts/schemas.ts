import { z } from "zod";

import { clearable, optionalDay, optionalField } from "@/lib/form-fields";
import { safeExternalUrlSchema } from "@/lib/url";
import { JOB_CONTACT_TYPES, OUTREACH_STATUSES } from "@/features/contacts/options";

const optionalTrimmedString = (maximumLength: number) =>
  optionalField(z.string().trim().max(maximumLength, `Use at most ${maximumLength} characters.`));

const optionalProfileUrl = optionalField(safeExternalUrlSchema);
const optionalEmail = optionalField(z.string().trim().email("Enter a valid email address.").max(254));

const contactFields = {
  name: z.string().trim().min(1, "Name is required.").max(120),
  title: optionalTrimmedString(120),
  company: optionalTrimmedString(120),
  profileUrl: optionalProfileUrl,
  email: optionalEmail,
  contactType: z.enum(JOB_CONTACT_TYPES),
  relevanceNotes: optionalTrimmedString(1_000),
  outreachStatus: z.enum(OUTREACH_STATUSES),
  lastContactedAt: optionalDay,
  followUpAt: optionalDay,
  notes: optionalTrimmedString(2_000),
};

export const createJobContactSchema = z.object({
  jobId: z.string().min(1, "Job is required."),
  ...contactFields,
});

export type CreateJobContactInput = z.infer<typeof createJobContactSchema>;

export const updateJobContactSchema = z.object({
  jobId: createJobContactSchema.shape.jobId,
  name: contactFields.name.optional(),
  contactType: contactFields.contactType.optional(),
  outreachStatus: contactFields.outreachStatus.optional(),
  title: clearable(contactFields.title),
  company: clearable(contactFields.company),
  profileUrl: clearable(optionalProfileUrl),
  email: clearable(optionalEmail),
  relevanceNotes: clearable(contactFields.relevanceNotes),
  notes: clearable(contactFields.notes),
  lastContactedAt: clearable(optionalDay),
  followUpAt: clearable(optionalDay),
  contactId: z.string().min(1, "Contact is required."),
});

export type UpdateJobContactInput = z.infer<typeof updateJobContactSchema>;

const contactTarget = z.object({
  jobId: z.string().min(1, "Job is required."),
  contactId: z.string().min(1, "Contact is required."),
});

export const deleteJobContactSchema = contactTarget.extend({ confirmDelete: z.literal("on") });

export const updateOutreachStatusSchema = contactTarget.extend({
  outreachStatus: z.enum(OUTREACH_STATUSES),
});
