import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { JobAnalysisCard } from "./job-analysis-card";

const emptyAnalysis = {
  summary: null,
  requiredSkills: [],
  preferredSkills: [],
  responsibilities: [],
  keywords: [],
  seniorityLevel: null,
  updatedAt: new Date("2026-12-24T12:00:00Z"),
};

it("keeps extracted evidence without placeholder sections for missing fields", () => {
  const analysis = { ...emptyAnalysis, requiredSkills: ["Budgeting"] };
  const markup = renderToStaticMarkup(createElement(JobAnalysisCard, { analysis, zone: "UTC" }));
  expect(markup).toContain("<details");
  expect(markup).toContain("Budgeting");
  expect(markup).not.toMatch(/Preferred skills|None identified|No summary/);
});

it("preserves an empty saved analysis without offering an empty disclosure", () => {
  const markup = renderToStaticMarkup(createElement(JobAnalysisCard, { analysis: emptyAnalysis, zone: "UTC" }));
  expect(markup).toContain("Latest analysis");
  expect(markup).toContain("No details were extracted");
  expect(markup).not.toContain("<details");
});
