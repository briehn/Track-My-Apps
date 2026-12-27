import { expect, it } from "vitest";
import { findJobDraftDuplicate } from "./importers/duplicate-detection";
import { parseJobImportCsvText } from "./import-csv";
import { suggestJobImportColumnMapping } from "./import-mapping";
import { classifyRows, urlProposal, validateJobImportPreview } from "./import-validation";
import { createJobSchema, updateJobSchema } from "./schemas";

it("accepts international company and role names consistently across manual, URL and CSV review", () => {
  const draft = { company: "東京書店", title: "محرر" };
  expect(createJobSchema.parse(draft)).toMatchObject(draft);
  expect(updateJobSchema.parse({ jobId: "sample", ...draft })).toMatchObject(draft);
  expect(urlProposal(1, draft, true).job).toMatchObject(draft);
  const source = parseJobImportCsvText("company,title\n東京書店,محرر");
  expect(validateJobImportPreview({
    ...source, mapping: suggestJobImportColumnMapping(source.columns), existingJobs: [],
  }).importableJobs[0]).toMatchObject(draft);
});

it("only lets selected label matches through and checks their URLs against later rows", () => {
  const palm = { company: "Palm", title: "Care Lead" };
  const rows = [
    urlProposal(2, { ...palm, location: "Denver", url: "https://example.org/A" }, true),
    urlProposal(3, { ...palm, location: "Boston", url: "https://example.org/B" }, true),
    urlProposal(4, { company: "Bay", title: "Clerk", url: "https://EXAMPLE.org/B#go" }, true),
    urlProposal(5, palm, false),
    urlProposal(6, { ...palm, title: "" }, true),
    urlProposal(7, palm, true),
  ];
  expect(classifyRows(rows, []).rows.map((r) => r.outcome)).toEqual([
    "valid", "duplicate", "valid", "excluded", "invalid", "duplicate",
  ]);
  const preview = classifyRows(rows, [], { 3: "yes", 4: "forged", 5: "no", 6: "no" });
  expect(preview.rows.map((r) => r.outcome)).toEqual([
    "valid", "valid", "duplicate", "excluded", "invalid", "duplicate",
  ]);
  expect(preview.rows[1]).toMatchObject({ matchType: "labels", separate: true });
  expect(preview.rows[2]).toMatchObject({ matchType: "url", separate: false });
  expect(preview.rows[5].matches.map((m) => m.rowNumber)).toEqual([2, 3]);
  expect(classifyRows(rows.slice(1), [], { 3: "stale" }).rows[0].separate).toBe(false);
});

it("rejects inherited property names as enum values and oversized column lists", () => {
  const source = parseJobImportCsvText(
    "company,title,status,remote,type,constructor\nPalm,Lead,constructor,constructor,constructor,Other",
  );
  const mapping = suggestJobImportColumnMapping(source.columns);
  const preview = validateJobImportPreview({ ...source, mapping, existingJobs: [] }).preview;
  expect(preview?.rows[0].errors).toHaveLength(3);
  expect(() => parseJobImportCsvText(",".repeat(512))).toThrow(/512 columns/);
});

it("keeps duplicate column positions, line numbers and explicit empty corrections", () => {
  const source = parseJobImportCsvText(
    'company,title,deadline,deadline,location\n\nPalm,"Care\nLead",2027-02-30,1/14/2027,Denver\nBay,Editor,,,Paris',
  );
  const mapping = { ...suggestJobImportColumnMapping(source.columns), deadline: "col_3" };
  const result = validateJobImportPreview({
    ...source,
    mapping,
    existingJobs: [],
    corrections: { "3": { location: "", title: "Manager" } },
  });
  expect(result.preview?.rows.map((r) => r.rowNumber)).toEqual([3, 5]);
  expect(result.importableJobs[0]).toEqual({
    company: "Palm",
    title: "Manager",
    status: "SAVED",
    deadline: new Date("2027-01-14"),
  });
});

it("preserves all matching records and exact URL precedence", () => {
  const source = parseJobImportCsvText(
    "company,title,url\nPalm,Lead,https://example.org/job#apply",
  );
  const existingJobs = [
    { id: "a", company: "Palm", title: "Lead", status: "ARCHIVED", location: "Denver" },
    { id: "b", company: "Other", title: "Editor", url: "https://example.org/job" },
    { id: "c", company: "Palm", title: "Lead", status: "REJECTED", location: "Boston" },
  ];
  const result = validateJobImportPreview({
    ...source,
    mapping: suggestJobImportColumnMapping(source.columns),
    existingJobs,
  });
  expect(result.preview?.rows[0].matches.map((m) => m.id)).toEqual(["b", "a", "c"]);
  expect(result.importableJobs).toEqual([]);
});

it("keeps Unicode, compares labels even for different URLs, preserves path case", () => {
  const jobs = [
    { company: "Ｐalm—Sø", title: "Care Lead", url: "https://example.org/A?q=B", id: "1" },
  ];
  expect(
    findJobDraftDuplicate(
      { company: "palm sø", title: "Care, Lead", url: "https://example.org/a?q=B" },
      jobs,
    )?.reason,
  ).toBe("COMPANY_TITLE");
  expect(
    findJobDraftDuplicate(
      { company: "Palm S", title: "Care Lead", url: "https://example.org/a?q=B" },
      jobs,
    ),
  ).toBeUndefined();
});
it("compares canonical URLs and excludes invalid and unselected rows from suppression", () => {
  const source = parseJobImportCsvText(
    "company,title,url\nPalm,Lead,https://example.org/A\nPalm,Lead,https://example.org/B\nElse,Other,https://example.org/B#apply\nOak,Lead,https://example.org/b",
  );
  const result = validateJobImportPreview({
    ...source,
    mapping: suggestJobImportColumnMapping(source.columns),
    existingJobs: [],
    excluded: [2],
  });
  expect(result.preview?.rows.map((r) => r.outcome)).toEqual([
    "excluded",
    "valid",
    "duplicate",
    "valid",
  ]);
});
it("accepts the byte and row ceilings and rejects excess including multibyte input", () => {
  const text = "company,title\n" + "Test,Role\n".repeat(499) + "Test,";
  const exact = text.padEnd(2 * 1024 * 1024, "A");
  expect(parseJobImportCsvText(exact).rows).toHaveLength(500);
  expect(() => parseJobImportCsvText(exact.slice(1) + "é")).toThrow(/2 MB/);
});
