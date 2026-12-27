import { describe, expect, it } from "vitest";
import { updateJobSchema } from "@/features/jobs/schemas";
import { deleteJobContactSchema, updateJobContactSchema } from "@/features/contacts/schemas";
import { deleteNoteSchema } from "@/features/notes/schemas";

const job = { jobId: "job", company: "North", title: "Architect" };
const contact = { ...job, contactId: "contact", contactType: "OTHER", outreachStatus: "CLOSED", name: "Pat" };

describe("optional update fields", () => {
  it.each([
    ["location", "  Bay  ", "Bay"],
    ["remoteType", "HYBRID", "HYBRID"],
    ["employmentType", "CONTRACT", "CONTRACT"],
    ["source", "Friend", "Friend"],
    ["description", "  Edit  ", "Edit"],
    ["url", "https://example.org", "https://example.org"],
    ["salaryCurrency", " EUR", "EUR"],
    ["salaryMin", "0", 0],
    ["salaryMax", "45", 45],
    ["deadline", "2027-01-14", new Date("2027-01-14T00:00:00Z")],
  ] as const)("distinguishes omitted, cleared and replaced job %s", (key, raw, expected) => {
    expect(updateJobSchema.parse(job)).not.toHaveProperty(key);
    expect(updateJobSchema.parse({ ...job, [key]: " " })).toHaveProperty(key, null);
    expect(updateJobSchema.parse({ ...job, [key]: raw })).toHaveProperty(key, expected);
    expect(updateJobSchema.safeParse({ ...job, [key]: 1.5 }).success).toBe(false);
  });

  it.each([
    ["title", "Director"], ["company", "Bay"], ["profileUrl", "https://example.org"],
    ["email", "test@example.org"], ["relevanceNotes", "peer"], ["notes", "coffee"],
    ["lastContactedAt", "2027-01-06"], ["followUpAt", "2027-01-14"],
  ])("distinguishes omitted, cleared and replaced contact %s", (key, raw) => {
    const baseline = { jobId: "job", contactId: "contact", contactType: "OTHER", outreachStatus: "CLOSED", name: "Pat" };
    expect(updateJobContactSchema.parse(baseline)).not.toHaveProperty(key);
    expect(updateJobContactSchema.parse({ ...contact, [key]: " " })).toHaveProperty(key, null);
    expect(updateJobContactSchema.parse({ ...contact, [key]: raw })).toHaveProperty(key, key.endsWith("At") ? new Date(raw + "T00:00:00Z") : raw);
    expect(updateJobContactSchema.safeParse({ ...contact, [key]: 1.5 }).success).toBe(false);
  });

  it("supports isolated clears and rejects invalid dates and integer overflow", () => {
    expect(updateJobContactSchema.parse({ jobId: "job", contactId: "contact", followUpAt: "" }))
      .toEqual({ jobId: "job", contactId: "contact", followUpAt: null });
    expect(updateJobSchema.safeParse({ ...job, deadline: "2027-02-29" }).success).toBe(false);
    expect(updateJobSchema.safeParse({ ...job, salaryMin: "2147483648" }).success).toBe(false);
    expect(updateJobSchema.safeParse({ ...job, salaryMin: "0x10" }).success).toBe(false);
  });
});

it("rejects unconfirmed child deletes", () => {
  expect(deleteJobContactSchema.safeParse(contact).success).toBe(false);
  expect(deleteNoteSchema.safeParse({ jobId: "job", noteId: "note" }).success).toBe(false);
});
