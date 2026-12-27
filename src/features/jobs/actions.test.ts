import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  job: { deleteMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  redirect: vi.fn(), revalidatePath: vi.fn(), requireUser: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/features/auth/require-user", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/server/db/prisma", () => ({
  prisma: {
    $transaction: (run: (tx: unknown) => unknown) => run({
      job: mocks.job, $queryRaw: () => [{ id: "user_one" }],
    }),
  },
}));

import { archiveJob, createJob, deleteJob, updateJob, updateJobStatus } from "@/features/jobs/actions";
import { issueDraft } from "@/lib/writes";

const expected = "2027-01-11T00:00:00.000Z";
function form(intent: string, fields: Record<string, string> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    intent, jobId: "job_owned", expectedUpdatedAt: expected, ...fields,
  })) data.set(key, value);
  return data;
}

describe("manual jobs", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXTAUTH_SECRET", "synthetic-test-key");
    mocks.requireUser.mockResolvedValue({ id: "user_one" });
  });

  it("requires explicit delete confirmation, operation and version", async () => {
    await expect(deleteJob({}, form("delete-job"))).resolves.toEqual({
      formError: "Confirm permanent deletion before deleting this job.",
    });
    for (const key of ["intent", "expectedUpdatedAt"]) {
      const data = form("delete-job", { confirmDelete: "on", [key]: "" });
      expect(await deleteJob({}, data)).toMatchObject({ conflict: true });
    }
    expect(mocks.job.deleteMany).not.toHaveBeenCalled();
  });

  it("scopes deletion and refreshes dependent reads only after a single owned delete", async () => {
    mocks.job.deleteMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    const data = form("delete-job", { confirmDelete: "on" });
    expect(await deleteJob({}, data)).toMatchObject({ conflict: true });
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
    await deleteJob({}, data);
    expect(mocks.job.deleteMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: "job_owned", userId: "user_one", updatedAt: new Date(expected) }),
    });
    for (const path of ["/jobs", "/dashboard", "/jobs/job_owned", "/jobs/job_owned/edit"]) {
      expect(mocks.revalidatePath).toHaveBeenCalledWith(path);
    }
    expect(mocks.redirect).toHaveBeenCalledWith("/jobs");
  });

  it("validates both retained salary bounds and preserves a legacy date on an unrelated edit", async () => {
    mocks.job.findFirst.mockResolvedValue({
      salaryMin: 20, salaryMax: 40, deadline: new Date("2027-01-14T19:00:00Z"),
    });
    for (const [key, value] of [["salaryMin", "41"], ["salaryMax", "19"]]) {
      const result = await updateJob({}, form("update-job", { [key]: value }));
      expect(result.fieldErrors).toHaveProperty(key);
    }
    expect(mocks.job.updateMany).not.toHaveBeenCalled();
    mocks.job.updateMany.mockResolvedValue({ count: 1 });
    expect(await updateJob({}, form("update-job", {
      company: "Bay", location: "", deadline: "2027-01-14", salaryMin: "0", userId: "other",
    }))).toEqual({ saved: true });
    const data = mocks.job.updateMany.mock.calls[0][0].data;
    expect(data).toEqual({ company: "Bay", location: null, salaryMin: 0, updatedAt: expect.any(Date) });
    expect(data.updatedAt.getTime()).toBeGreaterThan(Date.parse(expected));
  });

  it("does not write on checks, mismatched retries, or an invalid draft binding", async () => {
    const draftToken = issueDraft("user_one", "job");
    const data = form("create-job", { draftToken, title: "Architect", company: "Bay", checkOnly: "yes" });
    expect((await createJob({}, data)).formError).toContain("Review");
    data.delete("checkOnly");
    mocks.job.findFirst.mockResolvedValue({ title: "Architect", company: "Bay", status: "SAVED" });
    expect(await createJob({}, data)).toEqual({ saved: true });
    data.set("company", "New");
    expect(await createJob({}, data)).toMatchObject({ conflict: true });
    for (const token of [issueDraft("other", "job"), issueDraft("user_one", "note"), draftToken + "x"]) {
      data.set("draftToken", token);
      expect(await createJob({}, data)).toMatchObject({ conflict: true });
    }
    expect(mocks.job.create).not.toHaveBeenCalled();
  });

  it("checks the original stage and version and never overwrites applied times", async () => {
    mocks.job.findFirst.mockResolvedValue({ appliedAt: new Date() });
    mocks.job.updateMany.mockResolvedValue({ count: 1 });
    expect(await updateJobStatus({}, form("update-status", {
      expectedStatus: "SAVED", status: "APPLIED",
    }))).toEqual({ saved: true });
    expect(mocks.job.updateMany).toHaveBeenCalledWith({
      where: { id: "job_owned", status: "SAVED", userId: "user_one", updatedAt: new Date(expected) },
      data: { status: "APPLIED", appliedAt: undefined, updatedAt: expect.any(Date) },
    });
    mocks.job.updateMany.mockResolvedValue({ count: 0 });
    expect(await archiveJob({}, form("archive-job", { expectedStatus: "SAVED" }))).toMatchObject({ conflict: true });
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("rejects generic archive and restore requests before a write", async () => {
    mocks.job.findFirst.mockResolvedValue({ appliedAt: null });
    for (const [expectedStatus, status] of [["SAVED", "ARCHIVED"], ["ARCHIVED", "REJECTED"]]) {
      const result = await updateJobStatus({}, form("update-status", { expectedStatus, status }));
      expect(result.conflict).toBe(true);
    }
    expect(mocks.job.updateMany).not.toHaveBeenCalled();
  });

  it("guards competing archive actions and permits a deliberate retry after a failed write", async () => {
    const request = form("archive-job", { expectedStatus: "OFFER", returnTo: "/jobs?layout=table" });
    mocks.job.findFirst.mockResolvedValue({ status: "OFFER" });
    mocks.job.updateMany.mockRejectedValueOnce(new Error("sensitive")).mockResolvedValueOnce({ count: 1 });
    const result = await archiveJob({}, request);
    expect(result.uncertain).toBe(true);
    expect(result.formError).not.toContain("sensitive");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
    await archiveJob({}, request);
    expect(mocks.job.updateMany).toHaveBeenLastCalledWith({
      where: { id: "job_owned", status: "OFFER", userId: "user_one", updatedAt: new Date(expected) },
      data: { status: "ARCHIVED", previousStatus: "OFFER", updatedAt: expect.any(Date) },
    });
    expect(mocks.redirect).toHaveBeenCalledWith("/jobs?layout=table");
  });

  it("keeps unauthenticated redirects outside error mapping and sanitizes storage failures", async () => {
    const data = form("delete-job", { confirmDelete: "on" });
    mocks.requireUser.mockRejectedValueOnce(new Error("redirect"));
    await expect(deleteJob({}, data)).rejects.toThrow("redirect");
    mocks.job.deleteMany.mockRejectedValue(new Error("private fixture"));
    const result = await deleteJob({}, data);
    expect(result.uncertain).toBe(true);
    expect(result.formError).not.toContain("private fixture");
  });
});
