import { expect, it } from "vitest";
import { returnPath } from "./return-path";

it("limits returns to local canonical applied filters", () => {
  for (const value of [null, "//evil.invalid", "/jobs/../account", "/jobs#x", "https://example.test/jobs"]) {
    expect(returnPath(value)).toBe("/jobs");
  }
  expect(returnPath("/jobs?remoteType=REMOTE&status=APPLIED&status=OFFER&layout=table&ignored=x"))
    .toBe("/jobs?statuses=APPLIED&remoteTypes=REMOTE&layout=table");
  expect(returnPath("/dashboard?kind=contact&next=x")).toBe("/dashboard?kind=contact");
  expect(returnPath("/dashboard?kind=//other")).toBe("/dashboard");
  expect(returnPath("/jobs?q=a%26status%3Darchived")).toBe("/jobs?q=a%26status%3Darchived");
});
