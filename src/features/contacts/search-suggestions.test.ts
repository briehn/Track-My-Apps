import { describe, expect, it } from "vitest";

import { getNetworkingSearchSuggestions, getWebSearchUrl } from "@/features/contacts/search-suggestions";

describe("getNetworkingSearchSuggestions", () => {
  it("creates deterministic public search queries from the saved company and job title", () => {
    const suggestions = getNetworkingSearchSuggestions("Acme Labs", "Senior Software Engineer");

    expect(suggestions.map((suggestion) => suggestion.query)).toEqual([
      '"Acme Labs" recruiter "Senior Software Engineer"',
      '"Acme Labs" hiring manager "Senior Software Engineer"',
      '"Acme Labs" "Senior Software Engineer" LinkedIn',
      'site:linkedin.com/in "Acme Labs" "Senior Software Engineer"',
      'site:linkedin.com/in "Acme Labs" director "Senior Software Engineer"',
    ]);
    expect(getWebSearchUrl(suggestions[0].query)).toBe("https://www.google.com/search?q=%22Acme%20Labs%22%20recruiter%20%22Senior%20Software%20Engineer%22");
  });

  it.each(["Platform Engineer", "Product Designer", "Editorial Assistant", "Pediatric Nurse"])(
    "keeps all five manual searches specific to the %s role",
    (title) => {
      const suggestions = getNetworkingSearchSuggestions("North & West", title);
      expect(suggestions).toHaveLength(5);
      expect(suggestions.map(({ label }) => label)).toContain("Find team members");
      for (const { query } of suggestions) {
        expect(query).toContain('"North & West"');
        expect(query).toContain('"' + title + '"');
        expect(query).not.toMatch(/engineering manager/i);
        expect(new URL(getWebSearchUrl(query)).searchParams.get("q")).toBe(query);
      }
    },
  );

  it("normalizes whitespace and prevents job content from breaking query quotes", () => {
    const suggestions = getNetworkingSearchSuggestions('  Acme "Labs"  ', "  Staff   Engineer ");

    expect(suggestions[0].query).toBe('"Acme Labs" recruiter "Staff Engineer"');
    expect(suggestions[1].query).toBe('"Acme Labs" hiring manager "Staff Engineer"');
  });
});
