import { afterEach, expect, it, vi } from "vitest";
import { createOpenAiClient } from "./openai-client";

afterEach(() => {
  vi.unstubAllEnvs();
});

it("keeps SDK payload logging disabled even in a debug environment", () => {
  vi.stubEnv("OPENAI_LOG", "debug");
  expect(createOpenAiClient("synthetic").logLevel).toBe("off");
});
