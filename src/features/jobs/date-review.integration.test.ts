import { APPLICATION_STATUSES, statusLabels } from "./status";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

let account: string;
let db: typeof import("@/server/db/prisma").prisma;
let jobs: typeof import("./actions");
let contacts: typeof import("@/features/contacts/actions");
const accounts: string[] = [];
const now = "2027-01-11";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/auth/require-user", () => ({ requireUser: () => ({ id: account }) }));
vi.mock("@/server/calendar", () => ({ getCalendar: () => ({ today: now }) }));

const date = (day: string) => new Date(day + "T00:00:00Z");
function form(intent: string, fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries({ intent, ...fields })) data.set(name, value);
  return data;
}
function confirm(data: FormData, token: string) {
  data.set("dateReview", token);
  data.set("confirmDates", "on");
}

function stageTarget(row: { id: string; status: string; updatedAt: Date }) {
  return { jobId: row.id, expectedStatus: row.status, expectedUpdatedAt: row.updatedAt.toISOString() };
}

async function fixtures() {
  const job = await db.job.create({
    data: {
      company: "Test", title: "Designer", status: "REJECTED", userId: account,
      deadline: date("2027-01-08"), followUpAt: date("2027-01-10"),
    },
  });
  const person = await db.jobContact.create({
    data: {
      jobId: job.id, userId: account, name: "Casey", contactType: "OTHER",
      outreachStatus: "CLOSED", followUpAt: date("2027-01-14"), lastContactedAt: date("2027-01-03"),
    },
  });
  const target = {
    jobId: job.id, parentUpdatedAt: job.updatedAt.toISOString(),
    contactId: person.id, expectedUpdatedAt: person.updatedAt.toISOString(),
  };
  const change = form("update-status", {
    jobId: job.id, expectedStatus: job.status, expectedUpdatedAt: job.updatedAt.toISOString(), status: "APPLIED",
  });
  return { job, person, target, change };
}

describe.runIf(process.env.RUN_DATABASE_INTEGRATION_TESTS === "true")("date review with PostgreSQL", () => {
  beforeAll(async () => {
    if (!process.env.DATABASE_URL || process.env.DATABASE_URL !== process.env.DIRECT_URL) {
      throw new Error("Use a verified disposable test database with matching runtime and direct URLs.");
    }
    ({ prisma: db } = await import("@/server/db/prisma"));
    jobs = await import("./actions");
    contacts = await import("@/features/contacts/actions");
  });
  beforeEach(async () => {
    for (let i = 0; i < 2; i++) {
      const user = await db.user.create({ data: { email: `dates-${crypto.randomUUID()}@example.invalid` } });
      accounts.push(user.id);
    }
    account = accounts[0];
  });
  afterEach(async () => {
    await db.user.deleteMany({ where: { id: { in: accounts.splice(0) } } });
  });

  it.each(APPLICATION_STATUSES.filter(stage => stage !== "ARCHIVED"))(
    "archives and restores %s twice without touching timestamps or children", async (status) => {
      const { job, person } = await fixtures();
      const note = await db.note.create({ data: { userId: account, jobId: job.id, body: "Saved" } });
      const where = { id: job.id };
      // A prior application may have a real time even if the current stage is different.
      const original = await db.job.update({
        where, data: { status, appliedAt: status === "OFFER" ? date("2026-09-18") : null },
      });
      let current = original;
      for (let round = 0; round < 2; round++) {
        const archive = form("archive-job", { ...stageTarget(current), previousStatus: "ARCHIVED" });
        expect(await jobs.archiveJob({}, archive)).toEqual({ saved: true });
        const archived = await db.job.findUniqueOrThrow({ where });
        expect(archived).toEqual({
          ...original, status: "ARCHIVED", previousStatus: status, updatedAt: expect.any(Date),
        });
        expect(archived.updatedAt.getTime()).toBeGreaterThan(current.updatedAt.getTime());
        expect((await jobs.archiveJob({}, archive)).conflict).toBe(true);
        expect((await jobs.archiveJob({}, form("archive-job", stageTarget(archived)))).conflict).toBe(true);
        const data = form("restore-job", { ...stageTarget(archived), status });
        const run = () => jobs.restoreJob({}, data);
        const review = (await run()).review!;
        expect(review.restore).toEqual({ destination: status, previous: status });
        expect(review.confirm).toBe("Restore to " + statusLabels[status]);
        expect(review.lines).toHaveLength(3);
        expect(review.lines.filter(line => line.includes("Stays paused"))).toHaveLength(status === "REJECTED" ? 3 : 1);
        expect(review.lines.join(" ")).toContain("Outreach closed");
        expect(await db.job.findUnique({ where })).toEqual(archived);
        confirm(data, review.token);
        expect(await run()).toEqual({ saved: true });
        current = await db.job.findUniqueOrThrow({ where });
        expect(current).toEqual({ ...original, updatedAt: expect.any(Date) });
        expect(current.updatedAt.getTime()).toBeGreaterThan(archived.updatedAt.getTime());
        expect((await run()).conflict).toBe(true);
      }
      expect(await db.jobContact.findUnique({ where: { id: person.id } })).toEqual(person);
      expect(await db.note.findUnique({ where: { id: note.id } })).toEqual(note);
    },
  );

  it("protects unknown history and requires a signed destination, current children and owner under races", async () => {
    const { job, person } = await fixtures();
    const where = { id: job.id };
    const archived = await db.job.update({ where, data: { status: "ARCHIVED" } });
    const target = stageTarget(archived);
    const data = form("restore-job", target);
    const run = () => jobs.restoreJob({}, data);
    expect((await run()).conflict).toBe(true);
    for (const value of ["ARCHIVED", "PENDING", ""]) {
      data.set("status", value);
      expect((await run()).conflict).toBe(true);
    }
    data.set("status", "SAVED");
    expect((await jobs.updateJobStatus({}, form("update-status", { ...target, status: "SAVED" }))).conflict).toBe(true);
    account = accounts[1];
    expect(await run()).toEqual(expect.objectContaining({ conflict: true }));
    expect((await run()).review).toBeUndefined();
    account = accounts[0];
    const first = (await run()).review!;
    expect(first.restore).toEqual({ destination: "SAVED", previous: null });
    data.set("dateReview", first.token);
    expect((await run()).review).toBeDefined();
    confirm(data, first.token);
    data.set("status", "APPLIED");
    const changed = (await run()).review!;
    expect(changed.changed).toBe(true);
    confirm(data, changed.token);
    await db.jobContact.update({ where: { id: person.id }, data: { outreachStatus: "RESPONDED" } });
    const latest = (await run()).review!;
    expect(latest.changed).toBe(true);
    expect(latest.lines.join(" ")).not.toContain("Stays paused");
    expect(await db.job.findUnique({ where })).toEqual(archived);
    confirm(data, latest.token);
    const race = await Promise.all([run(), run()]);
    expect(race.filter(result => result.saved)).toHaveLength(1);
    expect(race.filter(result => result.conflict)).toHaveLength(1);
    const restored = await db.job.findUniqueOrThrow({ where });
    expect(restored).toEqual({ ...archived, status: "APPLIED", appliedAt: null, updatedAt: expect.any(Date) });
    const repeat = form("update-status", { ...stageTarget(restored), status: "APPLIED" });
    expect(await jobs.updateJobStatus({}, repeat)).toEqual({ saved: true });
    expect(await db.job.findUnique({ where })).toEqual(restored);
    expect(await jobs.archiveJob({}, form("archive-job", stageTarget(restored)))).toEqual({ saved: true });
    expect(await db.job.findUnique({ where })).toEqual({
      ...archived, previousStatus: "APPLIED", updatedAt: expect.any(Date),
    });
  });

  it("requires the current dated children, destination and all pause causes before reopening", async () => {
    const { job, person, change } = await fixtures();
    const run = () => jobs.updateJobStatus({}, change);
    const first = (await run()).review!;
    expect(first.lines.join(" ")).toMatch(/Past/);
    expect(first.lines.join(" ")).toMatch(/Overdue/);
    expect(first.lines.join(" ")).toMatch(/Stays paused.*Outreach closed/);
    expect(await db.job.findUnique({ where: { id: job.id } })).toEqual(job);
    change.set("dateReview", first.token);
    expect((await run()).review).toBeDefined();
    confirm(change, first.token);
    account = accounts[1];
    expect(await run()).toMatchObject({ conflict: true });
    account = accounts[0];
    change.set("status", "SAVED");
    expect((await run()).review?.changed).toBe(true);
    change.set("status", "APPLIED");
    await db.jobContact.update({ where: { id: person.id }, data: { outreachStatus: "RESPONDED" } });
    const next = (await run()).review!;
    expect(next.changed).toBe(true);
    expect(next.lines.join(" ")).not.toContain("Stays paused");
    confirm(change, next.token);
    const extra = await db.jobContact.create({
      data: { userId: account, jobId: job.id, name: "New", contactType: "OTHER", followUpAt: date("2027-01-09") },
    });
    const latest = (await run()).review!;
    expect(latest.changed).toBe(true);
    expect(latest.lines.join(" ")).toContain("New");
    confirm(change, latest.token);
    const both = await Promise.all([run(), run()]);
    expect(both.filter(result => result.saved)).toHaveLength(1);
    expect(both.filter(result => result.conflict)).toHaveLength(1);
    expect(await db.job.findUnique({ where: { id: job.id } })).toMatchObject({
      status: "APPLIED", appliedAt: expect.any(Date), followUpAt: job.followUpAt, deadline: job.deadline,
    });
    expect(await db.jobContact.findUnique({ where: { id: extra.id } })).toEqual(extra);
  });

  it("reviews outreach even under a second pause, changes no dates and rejects a stale sheet", async () => {
    const { person, target } = await fixtures();
    const change = form("update-outreach", { ...target, expectedOutreachStatus: "CLOSED", outreachStatus: "RESPONDED" });
    const review = (await contacts.updateOutreachStatus({}, change)).review!;
    expect(review.lines.join(" ")).toMatch(/Stays paused.*Rejected/);
    confirm(change, review.token);
    const clear = form("update-contact", { ...target, followUpAt: "" });
    const removal = (await contacts.updateJobContact({}, clear)).review!;
    expect(removal.removing).toBe(true);
    expect(removal.lines.join(" ")).toContain("Jan 14, 2027");
    confirm(clear, removal.token);
    expect((await contacts.updateOutreachStatus({}, change)).saved).toBe(true);
    expect((await contacts.updateJobContact({}, clear)).conflict).toBe(true);
    expect(await db.jobContact.findUnique({ where: { id: person.id } })).toEqual({
      ...person, updatedAt: expect.any(Date), outreachStatus: "RESPONDED",
    });
  });

  it("binds the full contact edit and requires affirmative removal for a simultaneous reopening", async () => {
    const { job, person, target } = await fixtures();
    const change = form("update-contact", { ...target, outreachStatus: "NOT_CONTACTED", followUpAt: "" });
    const run = () => contacts.updateJobContact({}, change);
    const first = (await run()).review!;
    expect(first.removing).toBe(true);
    confirm(change, first.token);
    change.set("title", "Director");
    const next = (await run()).review!;
    expect(next.changed).toBe(true);
    confirm(change, next.token);
    expect((await run()).saved).toBe(true);
    expect(await db.jobContact.findUnique({ where: { id: person.id } })).toEqual({
      ...person, updatedAt: expect.any(Date), title: "Director", outreachStatus: "NOT_CONTACTED", followUpAt: null,
    });
    expect(await db.job.findUnique({ where: { id: job.id } })).toEqual(job);
  });
});
