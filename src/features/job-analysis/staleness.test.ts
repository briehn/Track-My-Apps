import { describe, expect, it } from "vitest";
import { analysisFreshness, descriptionHash, normalizeDescription } from "./staleness";

describe("analysis provenance", () => {
  const source = descriptionHash("First\n\nSecond");
  it("compares exactly the text used for generation", () => {
    const equivalent = "  First \t\r\n\r\n\r\nSecond\t";
    expect(normalizeDescription(equivalent)).toBe("First\n\nSecond");
    expect(source).toMatch(/^v1:[a-f0-9]{64}$/);
    expect(analysisFreshness("First\nSecond", source)).toBe("stale");
    expect(analysisFreshness(null, source)).toBe("stale");
    expect(analysisFreshness(equivalent, source)).toBe("current");
  });

  it.each([null, "v1:", source.replace("v1:", "v2:")])("never infers missing or unsupported provenance", hash => {
    expect(analysisFreshness("First\n\nSecond", hash)).toBe("unknown");
  });
});
