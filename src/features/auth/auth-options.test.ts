import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/server/db/prisma", () => ({ prisma: {} }));
vi.mock("next-auth", () => ({ AuthError: class extends Error { type = "SessionTokenError"; } }));

beforeEach(() => {
  for (const key of ["NEXTAUTH_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) {
    vi.stubEnv(key, "synthetic");
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("returns only presentation fields and expiry from the database session", async () => {
  const { authOptions } = await import("./auth-options");
  const callback = authOptions.callbacks.session;
  const user = { id: "sample", name: "Demo", email: "sample@example.invalid" };
  const expires = new Date("2027-01-03");
  const adapterUser = { ...user, image: "https://example.invalid/photo", emailVerified: new Date("2026-01-01"), createdAt: new Date() };
  // Auth.js types intersect JWT and database strategies. Simulate the database adapter only.
  const result = await callback({
    session: { id: "record", userId: user.id, sessionToken: "fixture", user: adapterUser, expires },
    user: adapterUser,
    newSession: { user: { id: "ignored" } },
    trigger: "update",
  } as unknown as Parameters<typeof callback>[0]);
  expect(JSON.parse(JSON.stringify(result))).toEqual({ user, expires: expires.toISOString() });
});

it("limits auth diagnostics to a stable category", async () => {
  const { authOptions } = await import("./auth-options");
  const { AuthError } = await import("next-auth");
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  authOptions.logger.error(new AuthError("synthetic adapter details"));
  authOptions.logger.error(new Error("synthetic callback parameters"));
  expect(log.mock.calls).toEqual([
    ["Authentication failed", "SessionTokenError"],
    ["Authentication failed", "Unknown"],
  ]);
});
