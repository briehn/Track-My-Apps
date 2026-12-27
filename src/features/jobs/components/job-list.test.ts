import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { JobListItem } from "../queries";
import { JobList } from "./job-list";

vi.mock("@/server/calendar", () => ({
  getCalendar: async () => ({ today: "2027-01-11", zone: "UTC" }),
}));

// The menu imports authenticated server actions. Only its placement matters here.
vi.mock("./job-quick-actions", () => ({
  JobQuickActions: ({ job }: { job: JobListItem }) => createElement("button", {
    "aria-label": `Actions for ${job.title} at ${job.company}`,
  }),
}));

const job: JobListItem = {
  id: "harbor",
  company: "Harbor",
  title: "Platform Engineer",
  status: "SAVED",
  previousStatus: null,
  location: null,
  remoteType: null,
  employmentType: null,
  url: null,
  deadline: null,
  followUpAt: null,
  createdAt: new Date("2027-01-10T12:00Z"),
  updatedAt: new Date("2027-01-10T12:00Z"),
};

async function render(layout: "cards" | "table", data = job) {
  return renderToStaticMarkup(await JobList({ jobs: [data], layout, sort: "newest" }));
}

it("links the entire card content once, leaving the action trigger outside", async () => {
  const card = await render("cards", {
    ...job, location: "Portland", deadline: new Date("2027-01-12T00:00Z"),
  });
  expect(card.match(/<a /g)).toHaveLength(1);
  const [link, actions] = card.split("</a>");
  expect(link).toContain('href="/jobs/harbor"');
  expect(link).toMatch(/<a [^>]*>.*>Harbor<.*>Platform Engineer<.*>Portland<.*Deadline/);
  expect(link).not.toMatch(/<button|Job reminder|unknown/i);
  expect(actions).toMatch(/<button [^>]*aria-label="Actions for Platform Engineer at Harbor"/);
});

it("does not leave empty date captions on a sparse card", async () => {
  expect(await render("cards")).not.toMatch(/Deadline|Job reminder|unknown/i);
});

it("keeps seven comparable table cells with one native link and a separate menu", async () => {
  const body = (await render("table")).split("<tbody>")[1];
  expect(body.match(/<td /g)).toHaveLength(7);
  expect(body.match(/<a /g)).toHaveLength(1);
  expect(body).toMatch(/<td [^>]*><a [^>]*href="\/jobs\/harbor".*<\/a>.*<td [^>]*>.*<button /);
  expect(body).not.toMatch(/<tr [^>]*(role=|tabindex=)/i);
});
