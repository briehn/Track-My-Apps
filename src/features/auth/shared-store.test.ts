import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { checkAuthRateLimit } from "./rate-limit";
import { canStartBulkJobUrlImport, canStartSingleJobUrlImport } from "@/features/jobs/import-rate-limit";

const limit = vi.hoisted(() => vi.fn());
vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: () => ({}) } }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow = vi.fn();
    limit = limit;
  },
}));

beforeEach(() => {
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://example.invalid");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "fixture");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function authRequest(pathname: string) {
  return checkAuthRateLimit({ pathname, headers: new Headers({ "x-real-ip": "192.0.2.5" }) });
}

it("enforces the in-process limits when the shared store times out with success", async () => {
  limit.mockResolvedValue({ success: true, reason: "timeout" });
  for (let i = 0; i <= 20; i++) {
    expect(await authRequest("/api/auth/providers")).toMatchObject({ store: "memory", success: i < 20 });
    expect(await canStartBulkJobUrlImport("one")).toBe(i < 3);
    expect(await canStartSingleJobUrlImport("one")).toBe(i < 10);
  }
  expect(await canStartBulkJobUrlImport("two")).toBe(true);
});

it("falls back without logging raw store diagnostics", async () => {
  limit.mockRejectedValue(new Error("fixture-private-detail"));
  expect(await authRequest("/sign-in")).toMatchObject({ store: "memory" });
  expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain("fixture-private-detail");
});

it("respects explicit shared denials", async () => {
  limit.mockResolvedValue({ success: false, remaining: 0, reset: Date.now() + 1000 });
  expect(await authRequest("/api/auth/session")).toMatchObject({ store: "upstash", success: false });
  expect(await canStartBulkJobUrlImport("three")).toBe(false);
  expect(await canStartSingleJobUrlImport("three")).toBe(false);
});
