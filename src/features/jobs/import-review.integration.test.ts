import { afterEach, beforeAll, beforeEach, describe, it, expect, vi } from "vitest";
import { JOB_IMPORT_FIELDS } from "./import-mapping";
import type { ImportRequest } from "./import-actions";

let db: typeof import("@/server/db/prisma").prisma;
let action: typeof import("./import-actions").reviewedImport;
let service: typeof import("./job-persistence");
let owner: string, other: string;
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/auth/require-user", () => ({ requireUser: () => ({ id: owner }) }));

const mapping = Object.fromEntries(JOB_IMPORT_FIELDS.map(({ field }) => [field, ""])) as Extract<
  ImportRequest,
  { kind: "csv" }
>["mapping"];
const csv: ImportRequest = {
  kind: "csv",
  draftToken: "",
  mapping: { ...mapping, company: "col_0", title: "col_1", followUpDate: "col_3" },
  excluded: [],
  corrections: {},
};
const text = "company,title,deadline,reminder\nPalm,Role,2027-01-13,2027-01-14\nBay,Architect,,";
function send(token?: string, request: ImportRequest = csv, content = text, lookup = false) {
  const form = new FormData();
  if (request.kind === "csv") form.set("file", new File([content], "sample.csv"));
  form.set("request", JSON.stringify(request));
  form.set("intent", lookup ? "lookup" : token ? "confirm" : "preview");
  if (token) form.set("token", token);
  return action(form);
}

describe.runIf(process.env.RUN_DATABASE_INTEGRATION_TESTS === "true")(
  "review receipts on disposable PostgreSQL",
  () => {
    beforeAll(async () => {
      if (!process.env.DATABASE_URL || process.env.DATABASE_URL !== process.env.DIRECT_URL)
        throw new Error("Verify both disposable targets");
      ({ prisma: db } = await import("@/server/db/prisma"));
      ({ reviewedImport: action } = await import("./import-actions"));
      service = await import("./job-persistence");
    });
    beforeEach(async () => {
      const user = () =>
        db.user.create({ data: { email: crypto.randomUUID() + "@example.invalid" } });
      owner = (await user()).id;
      other = (await user()).id;
      if (csv.kind === "csv")
        csv.draftToken = (await import("@/lib/writes")).issueDraft(owner, "csv");
    });
    afterEach(async () => {
      vi.restoreAllMocks();
      await db.user.deleteMany({ where: { id: { in: [owner, other] } } });
    });
    it("requires a second review of separate CSV rows and locks new exact URL matches", async () => {
      const header = "company,title,location,url";
      const denver = "Palm,Role,Denver,https://example.org/A";
      const boston = "Palm,Role,Boston,https://example.org/B";
      const exact = "Other,Title,Seattle,https://EXAMPLE.org/B#apply";
      const file = [header, denver, boston, exact].join("\n");
      const request: ImportRequest = {
        ...csv, mapping: { ...mapping, company: "col_0", title: "col_1", location: "col_2", url: "col_3" },
      };
      const first = await send(undefined, request, file);
      expect(first.preview?.rows.map((r) => r.outcome)).toEqual(["valid", "duplicate", "valid"]);
      expect(Object.keys(first.offers!)).toEqual(["3"]);
      const decision = { ...request, choices: { 3: first.offers![3] } };
      expect((await send(first.token, decision, file)).error).toBeTruthy();
      for (const changed of [
        { ...decision, excluded: [2] },
        { ...decision, corrections: { 3: { location: "Houston" } } },
        { ...decision, choices: { 2: first.offers![3] } },
        { ...decision, choices: { 3: "invented" } },
      ]) {
        const result = await send(undefined, changed, file);
        expect(result.error).toBeTruthy();
        expect(result.token).toBeUndefined();
      }
      const reordered = [header, boston, denver, exact].join("\n");
      expect((await send(undefined, decision, reordered)).error).toBeTruthy();
      const deselected = await send(undefined, { ...request, excluded: [2] }, file);
      expect(deselected.preview?.rows.map((r) => r.outcome)).toEqual(["excluded", "valid", "duplicate"]);
      const fresh = await send(undefined, decision, file);
      expect(fresh.preview?.rows.map((r) => r.outcome)).toEqual(["valid", "valid", "duplicate"]);
      expect(fresh.preview?.rows[2]).toMatchObject({ matchType: "url", separate: false });
      expect(fresh.offers?.[4]).toBeUndefined();
      const forged = { ...decision, choices: { ...decision.choices, 4: first.offers![3] } };
      expect((await send(undefined, forged, file)).token).toBeUndefined();
      expect((await send(fresh.token, request, file)).error).toBeTruthy();
      expect(await db.job.count({ where: { userId: owner } })).toBe(0);
      const [a, b] = await Promise.all([send(fresh.token, decision, file), send(fresh.token, decision, file)]);
      expect(a.saved).toEqual(b.saved);
      expect(Object.keys(a.saved!)).toEqual(["2", "3"]);
      expect((await send(fresh.token, decision, file, true)).saved).toEqual(a.saved);
      expect((await send(fresh.token, request, file, true)).saved).toBeUndefined();
      expect(await db.job.count({ where: { userId: owner } })).toBe(2);
    });
    it("compares every owned match, rejects stale decisions and serializes competing single reviews", async () => {
      const draft = { company: "Palm", title: "Role", location: "Boston", url: "https://example.org/B" };
      await db.job.createMany({ data: [
        { ...draft, userId: other },
        { ...draft, userId: owner, status: "ARCHIVED", location: "Denver", url: "https://example.org/A" },
        { ...draft, userId: owner, status: "REJECTED", location: "Paris", url: null },
      ] });
      const request: ImportRequest = {
        kind: "single", proof: service.sourceProof(owner, "single", draft, [1]),
        items: [{ line: 1, selected: true, draft }],
      };
      const first = await send(undefined, request);
      expect(first.preview?.validRowCount).toBe(0);
      expect(first.preview?.rows[0].matches.map((m) => m.status).sort()).toEqual(["ARCHIVED", "REJECTED"]);
      const initial = { ...request, choices: { 1: first.offers![1] } };
      const old = await send(undefined, initial);
      expect(old.preview?.validRowCount).toBe(1);
      await db.job.updateMany({ where: { userId: owner, status: "REJECTED" }, data: { location: "Rome" } });
      expect((await send(old.token, initial)).error).toMatch(/changed/);
      expect((await send(undefined, initial)).token).toBeUndefined();
      const offer = (await send(undefined, request)).offers![1];
      const current = { ...request, choices: { 1: offer } };
      const edited = { ...current, items: [{ line: 1, selected: true, draft: { ...draft, title: "Role!" } }] };
      expect((await send(undefined, edited)).error).toBeTruthy();
      const now = Date.now();
      const clock = vi.spyOn(Date, "now").mockReturnValue(now + 1800001);
      expect((await send(undefined, current)).error).toMatch(/expired/);
      clock.mockRestore();
      const a = await send(undefined, current);
      const b = await send(undefined, current);
      const race = await Promise.all([send(a.token, current), send(b.token, current)]);
      expect(race.filter((r) => r.saved?.[1])).toHaveLength(1);
      expect(race.filter((r) => r.error?.includes("changed"))).toHaveLength(1);
      const repeated = await send(undefined, request);
      expect(repeated.offers).toEqual({});
      expect(repeated.preview?.rows[0].matchType).toBe("url");
      expect(await db.job.count({ where: { userId: owner } })).toBe(3);
      [owner, other] = [other, owner];
      expect((await send(a.token, current, text, true)).saved).toBeUndefined();
      expect((await send(undefined, current)).preview).toBeUndefined();
    });
    it("stops a dependent override on failed insert, reconciles siblings and retries only corrected rows", async () => {
      const items = [1, 3, 4].map((line) => ({
        line, selected: true,
        draft: { company: "Palm", title: line === 4 ? "Other" : "Role", url: "https://example.org/" + line },
      }));
      const proof = service.sourceProof(owner, "bulk", items, [1, 3, 4]);
      const request: ImportRequest = { kind: "bulk", proof, items };
      const initial = await send(undefined, request);
      const decided = { ...request, choices: { 3: initial.offers![3] } };
      const reviewed = await send(undefined, decided);
      expect(reviewed.preview?.validRowCount).toBe(3);
      // This expired collision forces only the first transaction to roll back.
      await db.importReceipt.create({ data: {
        operationId: reviewed.token!.split(".")[0], rowKey: "1", userId: owner,
        requestDigest: "collision", outcome: {}, expiresAt: new Date(0),
      } });
      const partial = await send(reviewed.token, decided);
      expect(partial.error).toMatch(/1, 3/);
      expect(Object.keys(partial.saved!)).toEqual(["4"]);
      expect((await send(reviewed.token, decided, text, true)).saved).toEqual(partial.saved);
      const retry = { ...request, items: items.slice(0, 2) };
      retry.items[0] = { ...items[0], draft: { ...items[0].draft, url: "https://example.org/new" } };
      expect((await send(undefined, { ...retry, choices: decided.choices })).token).toBeUndefined();
      const retryReview = await send(undefined, retry);
      const confirmed = { ...retry, choices: { 3: retryReview.offers![3] } };
      const fresh = await send(undefined, confirmed);
      const [a, b] = await Promise.all([send(fresh.token, confirmed), send(fresh.token, confirmed)]);
      expect(a.saved).toEqual(b.saved);
      expect(Object.keys(a.saved!)).toEqual(["1", "3"]);
      expect(await db.job.count({ where: { userId: owner } })).toBe(3);
      expect((await send(reviewed.token, decided)).error).toMatch(/changed/);
    });
    it("reconciles old review receipts without enabling legacy writes", async () => {
      const { signature } = await import("@/lib/writes");
      const { token } = await send();
      const payload = token!.split(".").slice(0, 4).join(".");
      const old = payload + "." + signature("review-v1", owner, "csv", service.digest([text, csv]), payload);
      expect((await send(old)).error).toMatch(/unavailable/);
      const committed = await send(token);
      expect((await send(old, csv, text, true)).saved).toEqual(committed.saved);
      expect((await send(old)).saved).toBeUndefined();
    });
    it("rejects tampered source, mapping, selection, replay by another user and obsolete forms", async () => {
      const { token } = await send();
      expect(token).toBeTruthy();
      expect(token).not.toContain("Palm");
      expect((await send(token, csv, text + "x")).error).toBeTruthy();
      expect(
        (await send(token, { ...csv, mapping: { ...csv.mapping, deadline: "col_2" } })).error,
      ).toBeTruthy();
      expect((await send(token, { ...csv, excluded: [3] })).error).toBeTruthy();
      expect((await send(token + "x")).error).toBeTruthy();
      expect((await send(undefined, { ...csv, mapping })).error).toMatch(/mapped/);
      expect((await action(new FormData())).error).toBeTruthy();
      expect(await db.job.count({ where: { userId: owner } })).toBe(0);
      const saved = await send(token);
      expect(Object.keys(saved.saved ?? {})).toHaveLength(2);
      [owner, other] = [other, owner];
      expect((await send()).error).toMatch(/Account changed/);
      const ownToken = (await import("@/lib/writes")).issueDraft(owner, "csv");
      for (const lookup of [true, false]) {
        const denied = await send(token, csv, text, lookup);
        expect(denied.error).toBeTruthy();
        expect(denied.saved).toBeUndefined();
        const swapped = await send(token, { ...csv, draftToken: ownToken }, text, lookup);
        expect(swapped.error).toMatch(/Review unavailable/);
        expect(swapped.saved).toBeUndefined();
      }
      expect(await db.job.count({ where: { userId: owner } })).toBe(0);
    });
    it("rechecks the entire file behind a competing job writer before inserting anything", async () => {
      const { withOwner } = await import("@/lib/writes");
      const { token } = await send();
      let confirmation: ReturnType<typeof send> | undefined;
      await withOwner(owner, async (tx) => {
        await tx.job.create({ data: { userId: owner, company: "Palm", title: "Role" } });
        confirmation = send(token);
        // Give confirmation time to reach the held lock on another connection.
        await tx.$queryRaw`SELECT 1 FROM pg_sleep(0.1)`;
      });
      expect((await confirmation)?.error).toMatch(/changed/);
      expect(await db.job.count({ where: { userId: owner } })).toBe(1);
      expect(await db.importReceipt.count({ where: { userId: owner } })).toBe(0);
    });

    it("serializes both same-operation replay and different reviews, retaining only minimal outcomes", async () => {
      const a = await send(),
        b = await send();
      const [one, two] = await Promise.all([send(a.token), send(a.token)]);
      expect(one.saved).toEqual(two.saved);
      expect(one.saved?.[2]).toBeTruthy();
      expect((await send(b.token)).error).toMatch(/changed/);
      const jobs = await db.job.findMany({ where: { userId: owner } });
      expect(jobs).toHaveLength(2);
      expect(jobs.find((j) => j.company === "Palm")).toMatchObject({
        deadline: null,
        followUpAt: new Date("2027-01-14"),
      });
      const receipts = await db.importReceipt.findMany({ where: { userId: owner } });
      expect(receipts).toHaveLength(1);
      expect(JSON.stringify(receipts)).not.toMatch(/Palm|Architect/);
      expect(receipts[0].expiresAt.getTime() - Date.now()).toBeGreaterThan(86300000);
      await db.job.deleteMany({ where: { userId: owner } });
      expect((await send(a.token)).saved).toEqual(one.saved);
      expect(await db.job.count({ where: { userId: owner } })).toBe(0);
    });
    it("commits a single reviewed URL once without refetching or accepting changed drafts", async () => {
      const draft = { company: "Palm", title: "Coordinator", url: "https://example.org/Role" };
      const proof = service.sourceProof(owner, "single", draft, [1]);
      const request: ImportRequest = {
        kind: "single",
        proof,
        items: [{ line: 1, selected: true, draft }],
      };
      const first = await send(undefined, request);
      const edited = {
        ...request,
        items: [{ line: 1, selected: true, draft: { ...draft, title: "Manager" } }],
      };
      expect((await send(first.token, edited)).error).toBeTruthy();
      expect((await send(first.token, { ...request, proof: proof + "x" })).error).toBeTruthy();
      const result = await send(first.token, request);
      expect(result.saved?.[1]).toBeTruthy();
      expect((await send(first.token, request)).saved).toEqual(result.saved);
      expect((await send(undefined, edited)).preview?.validRowCount).toBe(0);
      expect(await db.job.count({ where: { userId: owner } })).toBe(1);
    });

    it("rejects changes to match evidence even with equal counts, ignores other accounts", async () => {
      for (const userId of [owner, other])
        await db.job.create({
          data: {
            company: userId === owner ? "Palm" : "Bay",
            title: userId === owner ? "Role" : "Architect",
            status: "ARCHIVED",
            userId,
          },
        });
      const first = await send();
      expect(first.preview?.validRowCount).toBe(1);
      await db.job.updateMany({ where: { userId: owner }, data: { location: "Denver" } });
      expect((await send(first.token)).error).toMatch(/changed/);
      expect(await db.job.count({ where: { userId: owner } })).toBe(1);
    });
    it("hides expired receipts immediately and prunes at most 100 owned rows per new commit", async () => {
      const { token } = await send();
      await send(token);
      const expired = new Date(0);
      await db.importReceipt.updateMany({ where: { userId: owner }, data: { expiresAt: expired } });
      await db.importReceipt.createMany({
        data: Array.from({ length: 102 }, (_, i) => ({
          userId: i === 0 ? other : owner,
          operationId: crypto.randomUUID(), rowKey: "all", requestDigest: "fixture",
          outcome: {}, expiresAt: expired,
        })),
      });
      const count = (userId: string) =>
        db.importReceipt.count({ where: { userId, expiresAt: expired } });
      expect((await send(token, csv, text, true)).saved).toEqual({});
      expect(await count(owner)).toBe(102);
      for (const [company, remaining] of [["Green", 2], ["Blue", 0]] as const) {
        const source = text.replaceAll("Palm", company);
        const fresh = await send(undefined, csv, source);
        const receipt = await send(fresh.token, csv, source);
        expect(receipt.saved?.[2]).toBeTruthy();
        expect((await send(fresh.token, csv, source, true)).saved).toEqual(receipt.saved);
        expect(await count(owner)).toBe(remaining);
        expect(await count(other)).toBe(1);
      }
    });
    it("expires writes at 30 minutes, keeps lookup available, prunes after retention", async () => {
      const a = await send();
      const committed = await send(a.token);
      const b = await send(undefined, csv, text.replaceAll("Palm", "Green"));
      const now = Date.now();
      const clock = vi.spyOn(Date, "now").mockReturnValue(now + 1800001);
      expect((await send(b.token, csv, text.replaceAll("Palm", "Green"))).error).toMatch(/expired/);
      expect((await send(a.token, csv, text, true)).saved).toEqual(committed.saved);
      clock.mockRestore();
      await db.importReceipt.updateMany({
        where: { userId: owner },
        data: { expiresAt: new Date(0) },
      });
      const source = text.replaceAll("Palm", "Green");
      const fresh = await send(undefined, csv, source);
      expect((await send(fresh.token, csv, source)).saved?.[2]).toBeTruthy();
      expect(await db.importReceipt.count({ where: { userId: owner } })).toBe(1);
    });
    it("rolls back all inserts if the receipt fails, then allows a legitimate retry", async () => {
      const { token } = await send();
      const operationId = token!.split(".")[0];
      await db.importReceipt.create({
        data: {
          userId: owner,
          operationId,
          rowKey: "all",
          requestDigest: "collision",
          outcome: {},
          expiresAt: new Date(0),
        },
      });
      const failed = await send(token);
      expect(failed.uncertain).toBe(true);
      expect(failed.error).not.toContain("Prisma");
      expect(await db.job.count({ where: { userId: owner } })).toBe(0);
      const fresh = await send();
      expect((await send(fresh.token)).saved?.[3]).toBeTruthy();
    });
    it("pins URL source order and successful lines, reconciles partial failures and concurrent bulk retries by receipt", async () => {
      const items = [1, 2, 4].map((line) => ({
        line,
        selected: true,
        draft: { company: "Bright", title: "Role " + line },
      }));
      const proof = service.sourceProof(owner, "bulk", items, [1, 2, 4]);
      const request: ImportRequest = { kind: "bulk", items, proof };
      expect(
        (await send(undefined, { ...request, items: items.slice().reverse() })).error,
      ).toBeTruthy();
      expect(
        (await send(undefined, { ...request, items: [{ ...items[0], line: 3 }] })).error,
      ).toBeTruthy();
      const review = await send(undefined, request);
      expect(review.preview?.validRowCount).toBe(3);
      const operationId = review.token!.split(".")[0];
      // Conflicting live receipt digest cannot be replayed by this operation.
      await db.importReceipt.create({
        data: {
          userId: owner,
          operationId,
          rowKey: "2",
          requestDigest: "different",
          outcome: {},
          expiresAt: new Date(Date.now() + 60000),
        },
      });
      expect((await send(review.token, request)).error).toMatch(/mismatch/);
      const next = await send(undefined, request);
      const [one, two] = await Promise.all([send(next.token, request), send(next.token, request)]);
      expect(one.saved).toEqual(two.saved);
      expect(Object.keys(one.saved!)).toEqual(["1", "2", "4"]);
      expect((await send(next.token, request, text, true)).saved).toEqual(one.saved);
      expect(await db.job.count({ where: { userId: owner } })).toBe(3);
    });
    it("retains independent siblings and reconciles a failed middle line without resaving the first", async () => {
      const rows = [1, 2, 3].map((rowNumber) => ({
        rowNumber,
        selected: true,
        errors: [],
        job: {
          company: "Test",
          title: "Role " + rowNumber,
          status: "SAVED" as const,
          salaryMin: rowNumber === 2 ? 2147483648 : 0,
        },
      }));
      // Inject an out-of-range PostgreSQL value below the action validator.
      const plan = { kind: "bulk" as const, request: service.digest(rows), rows };
      const { token } = await service.review(owner, plan);
      const outcome = await service.confirm(owner, plan, token!);
      expect(outcome.error).toMatch(/2/);
      expect(Object.keys(outcome.saved!)).toEqual(["1", "3"]);
      const lookup = await service.confirm(owner, plan, token!, true);
      expect(lookup.saved).toEqual(outcome.saved);
      const draft = { company: "Test", title: "Role 2", salaryMin: "0" };
      const request: ImportRequest = {
        kind: "bulk",
        items: [{ line: 2, selected: true, draft }],
        proof: service.sourceProof(owner, "bulk", rows, [1, 2, 3]),
      };
      const retry = await send(undefined, request);
      expect((await send(retry.token, request)).saved?.[2]).toBeTruthy();
      expect(await db.job.count({ where: { userId: owner } })).toBe(3);
    });
  },
);
