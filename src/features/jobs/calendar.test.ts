import { expect, it } from "vitest";
import { createJobContactSchema } from "@/features/contacts/schemas";
import { buildJobImportColumns } from "@/features/jobs/import-mapping";
import { validateJobImportPreview } from "@/features/jobs/import-validation";
import { createJobSchema } from "@/features/jobs/schemas";
import { buildJobsCsv } from "@/features/jobs/csv";
import { buildJobsXlsxRow } from "@/features/jobs/xlsx";

const contact = {
  jobId: "bay", name: "Morgan", contactType: "OTHER", outreachStatus: "RESPONDED",
};

it("normalizes legacy day columns on both exports without changing event instants or stored values", () => {
  const created = "2027-01-14T00:01:02.345Z";
  const updated = "2027-01-18T23:59:59.876Z";
  const row = {
    company: "Bay", title: "Architect", status: "SAVED" as const,
    location: null, remoteType: null, employmentType: null, url: null, source: null,
    salaryMin: 0, salaryMax: null, salaryCurrency: null, notesCount: 0, hasJobAnalysis: false,
    createdAt: new Date(created), updatedAt: new Date(updated),
    deadline: new Date(created), followUpDate: new Date(updated),
  };
  const dates = ["2027-01-14T00:00:00.000Z", "2027-01-18T00:00:00.000Z", created, updated];
  expect(buildJobsCsv([row]).split("\n")[1].split(",").slice(10, 14)).toEqual(dates);
  expect(buildJobsXlsxRow(row).slice(9, 13)).toEqual(dates.map(date => new Date(date)));
  expect(row.deadline.toISOString()).toBe(created);
  expect(row.followUpDate.toISOString()).toBe(updated);
});

it.each(["2027-02-29", "2028-02-30", "2027-04-31", "2027-13-01", "2027-01-00"])(
  "rejects rollover days at manual entry %s",
  (value) => {
    expect(createJobSchema.safeParse({ company: "Bay", title: "Architect", deadline: value }).success).toBe(false);
    for (const field of ["followUpAt", "lastContactedAt"]) {
      expect(createJobContactSchema.safeParse({ ...contact, [field]: value }).success).toBe(false);
    }
  },
);

it.each(["2027-01-14", "2028-02-29", "2027-03-14", "2027-11-07"])(
  "writes valid job and contact days at UTC midnight %s",
  (value) => {
    const job = createJobSchema.parse({ company: "Bay", title: "Architect", deadline: value });
    const person = createJobContactSchema.parse({ ...contact, followUpAt: value, lastContactedAt: value });
    for (const day of [job.deadline, person.followUpAt, person.lastContactedAt]) {
      expect(day?.toISOString()).toBe(value + "T00:00:00.000Z");
    }
  },
);

it.each([
  ["2027/01/14", "2027-01-14"], ["1/14/2027", "2027-01-14"],
  ["2027-01-14T23:30:00-05:00", "2027-01-15"],
  ["2027-01-14T00:15:00+14:00", "2027-01-13"],
  ["2027-01-14T23:30:00", "2027-01-14"],
  ["2027-02-29T00:00:00Z", null], ["2027-02-29", null],
] as const)("validates both CSV day columns %s", (value, day) => {
  const result = validateJobImportPreview({
    columns: buildJobImportColumns(["Company", "Title", "Deadline", "Reminder"]),
    mapping: { company: "col_0", title: "col_1", deadline: "col_2", followUpDate: "col_3" },
    rows: [{ col_0: "Bay", col_1: "Architect", col_2: value, col_3: value }],
    existingJobs: [],
  });
  if (!day) {
    expect(result.importableJobs).toHaveLength(0);
  } else {
    const [job] = result.importableJobs;
    expect(job.deadline?.toISOString()).toBe(day + "T00:00:00.000Z");
    expect(job.followUpAt?.toISOString()).toBe(day + "T00:00:00.000Z");
  }
});
