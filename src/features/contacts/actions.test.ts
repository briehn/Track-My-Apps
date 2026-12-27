import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  job: { findFirst: vi.fn() },
  contact: { create: vi.fn(), updateMany: vi.fn(), deleteMany: vi.fn(), findFirst: vi.fn() },
  revalidatePath: vi.fn(), requireUser: vi.fn(), lock: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/features/auth/require-user", () => ({ requireUser: mocks.requireUser }));
vi.mock("@/server/db/prisma", () => ({
  prisma: {
    $transaction: (run: (tx: unknown) => unknown) => run({
      job: mocks.job, jobContact: mocks.contact, $queryRaw: mocks.lock,
    }),
  },
}));

import {
  createJobContact, deleteJobContact, updateJobContact, updateOutreachStatus,
} from "@/features/contacts/actions";
import { issueDraft } from "@/lib/writes";

const expected = "2027-01-11T00:00:00.000Z";
function form(intent: string, fields: Record<string, string> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    intent, jobId: "job", contactId: "contact", parentUpdatedAt: expected, expectedUpdatedAt: expected,
    ...fields,
  })) data.set(key, value);
  return data;
}

describe("job contact actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEXTAUTH_SECRET", "synthetic-test-key");
    mocks.requireUser.mockResolvedValue({ id: "owner" });
    mocks.lock.mockResolvedValue([{ id: "owned" }]);
    mocks.job.findFirst.mockResolvedValue({ id: "job" });
  });

  it("requires a draft bound to the owned parent and denies stale parents", async () => {
    const data = form("create-contact", {
      name: "Pat", contactType: "OTHER", outreachStatus: "CLOSED", followUpAt: "2027-01-14",
      draftToken: issueDraft("owner", "contact", "other"),
    });
    expect(await createJobContact({}, data)).toMatchObject({ conflict: true });
    data.set("draftToken", issueDraft("owner", "contact", "job"));
    mocks.job.findFirst.mockResolvedValueOnce(null);
    expect(await createJobContact({}, data)).toMatchObject({ conflict: true });
    expect(mocks.contact.create).not.toHaveBeenCalled();
    expect(await createJobContact({}, data)).toEqual({ saved: true });
    expect(mocks.job.findFirst).toHaveBeenCalledWith({
      where: { id: "job", userId: "owner", updatedAt: new Date(expected) }, select: { id: true },
    });
    expect(mocks.contact.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ jobId: "job", userId: "owner", followUpAt: new Date("2027-01-14T00:00:00Z") }),
    });
  });

  it("scopes edit, status and delete through the parent and current version", async () => {
    mocks.contact.findFirst.mockResolvedValue({ lastContactedAt: new Date("2027-01-06T09:00:00Z") });
    mocks.contact.updateMany.mockResolvedValue({ count: 1 });
    mocks.contact.deleteMany.mockResolvedValue({ count: 1 });
    const where = { id: "contact", userId: "owner", jobId: "job", job: { userId: "owner" }, updatedAt: new Date(expected) };
    expect(await updateJobContact({}, form("update-contact", {
      name: "Casey", lastContactedAt: "2027-01-06", followUpAt: "",
    }))).toEqual({ saved: true });
    expect(mocks.contact.updateMany).toHaveBeenCalledWith({
      where, data: { name: "Casey", lastContactedAt: undefined, followUpAt: null, updatedAt: expect.any(Date) },
    });
    expect(await updateOutreachStatus({}, form("update-outreach", {
      outreachStatus: "RESPONDED", expectedOutreachStatus: "CONTACTED",
    }))).toEqual({ saved: true });
    expect(mocks.contact.updateMany).toHaveBeenCalledWith({
      where: { ...where, outreachStatus: "CONTACTED" }, data: { outreachStatus: "RESPONDED", updatedAt: expect.any(Date) },
    });
    expect(await deleteJobContact({}, form("delete-contact", { confirmDelete: "on" }))).toEqual({ saved: true });
    expect(mocks.contact.deleteMany).toHaveBeenCalledWith({ where });
  });

  it("denies missing confirmation, foreign, stale and unversioned contacts", async () => {
    mocks.contact.deleteMany.mockResolvedValue({ count: 0 });
    expect(await deleteJobContact({}, form("delete-contact"))).toMatchObject({ conflict: true });
    expect(await deleteJobContact({}, form("delete-contact", { confirmDelete: "on", expectedUpdatedAt: "" })))
      .toMatchObject({ conflict: true });
    expect(mocks.contact.deleteMany).not.toHaveBeenCalled();
    expect(await deleteJobContact({}, form("delete-contact", { confirmDelete: "on" }))).toMatchObject({ conflict: true });
    expect(await updateJobContact({}, form("update-contact", { title: "New" }))).toMatchObject({ conflict: true });
    expect(mocks.contact.updateMany).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
