import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let account: string;
let other: string;
let db: typeof import("@/server/db/prisma").prisma;
let jobs: typeof import("@/features/jobs/actions");
let contacts: typeof import("@/features/contacts/actions");
let notes: typeof import("@/features/notes/actions");
let issueDraft: typeof import("@/lib/writes").issueDraft;
const created: string[] = [];

vi.mock("@/server/calendar", () => ({ getCalendar: () => ({ today: "2027-01-11" }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: () => { throw new Error("redirected"); } }));
vi.mock("@/features/auth/require-user", () => ({ requireUser: () => ({ id: account }) }));

function form(intent: string, values: Record<string, string>) {
  const data = new FormData();
  data.set("intent", intent);
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

async function user() {
  const row = await db.user.create({ data: { email: `forms-${crypto.randomUUID()}@example.invalid` } });
  created.push(row.id);
  return row.id;
}

async function role(userId = account) {
  return db.job.create({
    data: {
      userId, company: "Bay", title: "Architect", location: "North", salaryMin: 0,
      deadline: new Date("2027-01-14T09:30:00Z"),
    },
  });
}

describe.runIf(process.env.RUN_DATABASE_INTEGRATION_TESTS === "true")("manual forms PostgreSQL", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL || process.env.DATABASE_URL !== process.env.DIRECT_URL) {
      throw new Error("Use a verified disposable test database with matching runtime and direct URLs.");
    }
    ({ prisma: db } = await import("@/server/db/prisma"));
    ({ issueDraft } = await import("@/lib/writes"));
    jobs = await import("@/features/jobs/actions");
    notes = await import("@/features/notes/actions");
    contacts = await import("@/features/contacts/actions");
  });

  beforeEach(async () => {
    account = await user();
    other = await user();
  });

  afterEach(async () => {
    if (created.length) await db.user.deleteMany({ where: { id: { in: created.splice(0) } } });
  });

  it("exports only the session owner's jobs and matching note counts in both file types", async () => {
    const { GET: downloadCsv } = await import("@/app/(dashboard)/jobs/export/route");
    const { GET: downloadXlsx } = await import("@/app/(dashboard)/jobs/export/xlsx/route");
    const { parseJobImportCsvText } = await import("./import-csv");
    const { default: ExcelJS } = await import("exceljs");
    const first = await db.job.create({
      data: { userId: account, company: "＝東京", title: 'Care, "Lead"', description: "hidden-body" },
    });
    const second = await db.job.create({
      data: { userId: other, company: "Palm", title: "محرر", description: "hidden-body" },
    });
    await db.note.createMany({ data: [
      { userId: account, jobId: first.id, body: "hidden-note" },
      { userId: other, jobId: first.id, body: "hidden-mismatch" },
      { userId: account, jobId: second.id, body: "hidden-mismatch" },
    ] });
    for (const [company, title, count] of [["'＝東京", first.title, 1], ["Palm", second.title, 0]] as const) {
      const request = new Request("https://example.invalid/jobs/export?status=active&userId=" + other);
      const csv = await downloadCsv(request);
      const xlsx = await downloadXlsx(request);
      for (const response of [csv, xlsx]) {
        expect(response.headers.get("cache-control")).toBe("no-store");
        expect(response.headers.get("content-disposition")).toMatch(/^attachment;/);
      }
      const text = await csv.text();
      expect(text).not.toContain("hidden-");
      const { rows } = parseJobImportCsvText(text);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ col_0: company, col_1: title, col_14: String(count) });
      const book = new ExcelJS.Workbook();
      await book.xlsx.load(await xlsx.arrayBuffer());
      const sheet = book.worksheets[0];
      expect(sheet.rowCount).toBe(2);
      expect(JSON.stringify(sheet.getSheetValues())).not.toContain("hidden-");
      expect(sheet.getCell("A2").value).toBe(company);
      expect(sheet.getCell("B2").value).toBe(title);
      expect(sheet.getCell("N2").value).toBe(count);
      [account, other] = [other, account];
    }
  });

  it("serializes duplicate jobs and children, reconciles lost replies and rejects changed payloads", async () => {
    const data = form("create-job", {
      draftToken: issueDraft(account, "job"), company: "Bay", title: "Architect", deadline: "2027-01-14",
    });
    const both = await Promise.all([jobs.createJob({}, data), jobs.createJob({}, data)]);
    expect(both).toEqual([{ saved: true }, { saved: true }]);
    const records = await db.job.findMany({ where: { userId: account } });
    expect(records).toHaveLength(1);
    const [job] = records;
    expect(job.deadline?.toISOString()).toBe("2027-01-14T00:00:00.000Z");
    const parent = { jobId: job.id, parentUpdatedAt: job.updatedAt.toISOString() };
    const contact = form("create-contact", {
      ...parent, draftToken: issueDraft(account, "contact", job.id), name: "Casey", contactType: "OTHER",
      outreachStatus: "CONTACTED", followUpAt: "2027-01-14", lastContactedAt: "2027-01-06",
    });
    const note = form("create-note", {
      ...parent, draftToken: issueDraft(account, "note", job.id), body: "Synthetic note",
    });
    const results = await Promise.all([
      contacts.createJobContact({}, contact), contacts.createJobContact({}, contact),
      notes.createNote({}, note), notes.createNote({}, note),
    ]);
    expect(results.every((value) => value.saved)).toBe(true);
    expect(await db.jobContact.count({ where: { jobId: job.id } })).toBe(1);
    expect(await db.note.count({ where: { jobId: job.id } })).toBe(1);
    for (const input of [contact, note, data]) input.set("checkOnly", "yes");
    expect(await contacts.createJobContact({}, contact)).toEqual({ saved: true });
    expect(await notes.createNote({}, note)).toEqual({ saved: true });
    expect(await jobs.createJob({}, data)).toEqual({ saved: true });
    note.set("body", "Replacement");
    contact.set("name", "Replacement");
    data.set("title", "Replacement");
    expect((await contacts.createJobContact({}, contact)).conflict).toBe(true);
    expect((await notes.createNote({}, note)).conflict).toBe(true);
    expect((await jobs.createJob({}, data)).conflict).toBe(true);
    const stored = await db.jobContact.findFirstOrThrow({ where: { jobId: job.id } });
    const target = { ...parent, contactId: stored.id, expectedUpdatedAt: stored.updatedAt.toISOString() };
    const clear = form("update-contact", { ...target, followUpAt: "" });
    const preview = await contacts.updateJobContact({}, clear);
    expect(preview.review?.removing).toBe(true);
    expect(await db.jobContact.findUnique({ where: { id: stored.id } })).toEqual(stored);
    clear.set("confirmDates", "on");
    clear.set("dateReview", preview.review!.token);
    expect(await contacts.updateJobContact({}, clear)).toEqual({ saved: true });
    const stale = form("delete-contact", { ...target, confirmDelete: "on" });
    expect((await contacts.deleteJobContact({}, stale)).conflict).toBe(true);
    expect(await db.jobContact.findUnique({ where: { id: stored.id } })).toMatchObject({
      name: "Casey", followUpAt: null, lastContactedAt: new Date("2027-01-06T00:00:00Z"),
    });
  });

  it("denies a second account, mixed parents and IDs, including reads and unconfirmed deletes", async () => {
    const job = await role(other);
    const mine = await role();
    const values = { jobId: job.id, userId: other };
    const contact = await db.jobContact.create({ data: { ...values, name: "Casey", contactType: "OTHER" } });
    const note = await db.note.create({ data: { ...values, body: "Second" } });
    const { getJobForCurrentUser } = await import("@/features/jobs/queries");
    const { getNotesForJobForCurrentUser } = await import("@/features/notes/queries");
    const { getJobContactsForCurrentUser } = await import("@/features/contacts/queries");
    expect(await getJobForCurrentUser(job.id)).toBeNull();
    expect(await getNotesForJobForCurrentUser(job.id)).toEqual([]);
    expect(await getJobContactsForCurrentUser(job.id)).toEqual([]);
    const target = { jobId: job.id, expectedUpdatedAt: job.updatedAt.toISOString() };
    expect((await jobs.updateJob({}, form("update-job", { ...target, title: "Denied" }))).conflict).toBe(true);
    expect((await jobs.archiveJob({}, form("archive-job", { ...target, expectedStatus: "SAVED" }))).conflict).toBe(true);
    expect((await jobs.updateJobStatus({}, form("update-status", {
      ...target, expectedStatus: "SAVED", status: "APPLIED",
    }))).conflict).toBe(true);
    expect((await jobs.deleteJob({}, form("delete-job", { ...target, confirmDelete: "on" }))).conflict).toBe(true);
    for (const parent of [job, mine]) {
      const base = { jobId: parent.id, parentUpdatedAt: parent.updatedAt.toISOString(), confirmDelete: "on" };
      const c = { ...base, contactId: contact.id, expectedUpdatedAt: contact.updatedAt.toISOString() };
      const n = { ...base, noteId: note.id, expectedUpdatedAt: note.updatedAt.toISOString() };
      expect((await contacts.updateJobContact({}, form("update-contact", { ...c, name: "Denied" }))).conflict).toBe(true);
      expect((await contacts.updateOutreachStatus({}, form("update-outreach", {
        ...c, expectedOutreachStatus: "NOT_CONTACTED", outreachStatus: "CONTACTED",
      }))).conflict).toBe(true);
      expect((await contacts.deleteJobContact({}, form("delete-contact", c))).conflict).toBe(true);
      expect((await notes.deleteNote({}, form("delete-note", n))).conflict).toBe(true);
      if (parent.id === job.id) {
        expect((await notes.createNote({}, form("create-note", {
          ...base, body: "Denied", draftToken: issueDraft(account, "note", parent.id),
        }))).conflict).toBe(true);
        expect((await contacts.createJobContact({}, form("create-contact", {
          ...base, name: "Denied", contactType: "OTHER", outreachStatus: "CLOSED",
          draftToken: issueDraft(account, "contact", parent.id),
        }))).conflict).toBe(true);
      }
    }
    account = other;
    const n = form("delete-note", {
      jobId: job.id, parentUpdatedAt: job.updatedAt.toISOString(), noteId: note.id,
      expectedUpdatedAt: note.updatedAt.toISOString(),
    });
    expect((await notes.deleteNote({}, n)).conflict).toBe(true);
    expect(await db.job.findUnique({ where: { id: job.id } })).toEqual(job);
    expect(await db.note.findMany({ where: values })).toEqual([note]);
    expect(await db.jobContact.findMany({ where: values })).toEqual([contact]);
  });

  it("allows one writer per version, preserves untouched legacy days and rejects stale children", async () => {
    const job = await role();
    const target = { jobId: job.id, expectedUpdatedAt: job.updatedAt.toISOString() };
    const saves = await Promise.all(["Alpha", "Beta"].map((company) =>
      jobs.updateJob({}, form("update-job", { ...target, company, location: "", deadline: "2027-01-14" }))));
    expect(saves.filter((row) => row.saved)).toHaveLength(1);
    expect(saves.filter((row) => row.conflict)).toHaveLength(1);
    const fresh = await db.job.findUniqueOrThrow({ where: { id: job.id } });
    expect(fresh.updatedAt.getTime()).toBeGreaterThan(job.updatedAt.getTime());
    expect(fresh).toMatchObject({ location: null, salaryMin: 0, deadline: job.deadline });
    const note = form("create-note", {
      jobId: job.id, parentUpdatedAt: target.expectedUpdatedAt, draftToken: issueDraft(account, "note", job.id), body: "No",
    });
    expect((await notes.createNote({}, note)).conflict).toBe(true);
    expect(await db.note.count({ where: { jobId: job.id } })).toBe(0);
    expect((await jobs.deleteJob({}, form("delete-job", { ...target, confirmDelete: "on" }))).conflict).toBe(true);
  });

  it("cascades only the confirmed job and its dependents while retaining allowance usage", async () => {
    const job = await role();
    const sibling = await role();
    const values = { userId: account, jobId: job.id };
    await db.jobAnalysis.create({ data: { jobId: job.id, summary: "Synthetic" } });
    await db.jobAnalysisRun.create({ data: values });
    await db.jobMatchRun.create({ data: values });
    await db.note.create({ data: { ...values, body: "Synthetic" } });
    await db.jobContact.create({ data: { ...values, name: "Casey", contactType: "OTHER" } });
    const usage = await db.aiUsageDaily.create({
      data: { userId: account, quota: "JOB_ANALYSIS", day: new Date("2027-01-14T00:00:00Z"), remaining: 2 },
    });
    const request = form("delete-job", {
      jobId: job.id, expectedUpdatedAt: job.updatedAt.toISOString(), confirmDelete: "on",
    });
    await expect(jobs.deleteJob({}, request)).rejects.toThrow("redirected");
    expect(await db.job.findMany({ where: { userId: account } })).toEqual([sibling]);
    expect(await db.jobContact.count({ where: values })).toBe(0);
    expect(await db.note.count({ where: values })).toBe(0);
    expect(await db.jobAnalysis.count({ where: { jobId: job.id } })).toBe(0);
    expect(await db.jobAnalysisRun.count({ where: values })).toBe(0);
    expect(await db.jobMatchRun.count({ where: values })).toBe(0);
    expect(await db.aiUsageDaily.findUnique({ where: { id: usage.id } })).toEqual(usage);
  });

  it("requires target, expected day, parent, owner and confirmation even under races", async () => {
    const { changeJobReminder, changeContactReminder } = await import("./reminder-actions");
    const job = await role();
    const sibling = await role();
    const foreign = await role(other);
    const schedule = (row: typeof job) => form("schedule", {
      jobId: row.id, target: "job", expectedDay: "", expectedUpdatedAt: row.updatedAt.toISOString(), day: "2027-01-11",
    });
    expect(await changeJobReminder({}, schedule(foreign))).toMatchObject({ conflict: true });
    const duplicate = await Promise.all([changeJobReminder({}, schedule(job)), changeJobReminder({}, schedule(job))]);
    expect(duplicate.filter(r => r.saved)).toHaveLength(1);
    const before = await db.job.findUniqueOrThrow({ where: { id: job.id } });
    const version = before.updatedAt.toISOString();
    const person = await db.jobContact.create({ data: {
      jobId: job.id, userId: account, name: "Blair", contactType: "OTHER",
      lastContactedAt: new Date("2027-01-03"), followUpAt: new Date("2027-01-08"),
    } });
    const contact = form("complete", {
      contactId: person.id, target: "contact", expectedDay: "2027-01-08", confirm: "complete",
      expectedUpdatedAt: person.updatedAt.toISOString(), parentUpdatedAt: version, jobId: job.id,
    });
    expect(await changeJobReminder({}, contact)).toHaveProperty("formError");
    for (const row of [foreign, sibling]) {
      contact.set("jobId", row.id);
      contact.set("parentUpdatedAt", row.updatedAt.toISOString());
      expect(await changeContactReminder({}, contact)).toMatchObject({ conflict: true });
    }
    contact.set("jobId", job.id);
    contact.set("parentUpdatedAt", version);
    contact.delete("confirm");
    expect(await changeContactReminder({}, contact)).toHaveProperty("formError");
    contact.set("confirm", "complete");
    const edit = form("update-job", {jobId: job.id, expectedUpdatedAt: version, followUpAt: ""});
    expect(await jobs.updateJob({}, edit)).toHaveProperty("formError");
    const args = {jobId: job.id, expectedUpdatedAt: version, target: "job", expectedDay:"2027-01-11"};
    expect(await changeJobReminder({}, form("remove", {...args,expectedDay:"2027-01-12",confirm:"remove"}))).toMatchObject({conflict:true});
    const competing = await Promise.all([
      changeJobReminder({}, form("reschedule", {...args,day:"2027-01-14"})),
      changeJobReminder({}, form("complete", {...args,confirm:"complete"})),
    ]);
    expect(competing.filter(r => r.saved)).toHaveLength(1);
    expect(competing.filter(r => r.conflict)).toHaveLength(1);
    const after = await db.job.findUniqueOrThrow({where:{id:job.id}});
    expect(after).toEqual({...before, updatedAt: after.updatedAt, followUpAt: competing[0].saved ? new Date("2027-01-14") : null});
    expect(await changeContactReminder({}, contact)).toMatchObject({ conflict:true });
    contact.set("parentUpdatedAt", after.updatedAt.toISOString());
    expect(await changeContactReminder({}, contact)).toEqual({saved:true});
    expect(await db.jobContact.findUnique({where:{id:person.id}})).toEqual({
      ...person, updatedAt: expect.any(Date), followUpAt:null,
    });
    expect(await db.job.findUnique({where:{id:job.id}})).toEqual(after);
    expect(await db.job.findUnique({where:{id:foreign.id}})).toEqual(foreign);
  });
});
