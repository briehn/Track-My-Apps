import { describe, expect, it } from "vitest";
import { importGreenhouseJob } from "./greenhouse";
import { normalizeImportedHtmlToPlainText } from "./html-to-plain-text";
import { detectJobImportSource } from "./job-url";

describe("imported description limits", () => {
  it("recognizes encoded closing tags without treating spaces as a tag", () => {
    expect(normalizeImportedHtmlToPlainText("&lt;p&gt;Role&lt;/p&gt;")).toBe("Role");
    expect(normalizeImportedHtmlToPlainText("&lt;" + " ".repeat(10000) + "!")).toBe("< !");
  });

  it("rejects excess text instead of silently truncating it", () => {
    const limit = "a".repeat(1_000_000);
    expect(normalizeImportedHtmlToPlainText(limit)).toHaveLength(limit.length);
    expect(() => normalizeImportedHtmlToPlainText(limit + "b")).toThrow(/text limit/);
  });

  it("rejects excessive nesting without returning a partial draft", async () => {
    const detected = detectJobImportSource("https://boards.greenhouse.io/example/jobs/12345");
    if (!detected.success || detected.source.kind !== "GREENHOUSE") {
      throw new Error("Expected a Greenhouse fixture");
    }
    const content = "Before" + "<div>".repeat(129) + "After";
    const result = await importGreenhouseJob(detected.source, async () => ({
      company_name: "Example",
      title: "Editor",
      content,
    }));
    expect(result).toMatchObject({ success: false, error: { code: "EXTRACTION_FAILED" } });
    expect(result).not.toHaveProperty("seed");
  });

  it("keeps paragraph spacing and normalizes multi-level list indentation once", () => {
    const content = "<p>Start\n</p><ul><li>A<ul><li>B<ol><li>C</li></ol></li></ul></li></ul>End";
    expect(normalizeImportedHtmlToPlainText(content)).toBe("Start\n\n- A\n  - B\n  - C\n\nEnd");
  });
});
