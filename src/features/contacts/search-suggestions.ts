import type { JobContactType } from "@/features/contacts/options";

export type NetworkingSearchSuggestion = {
  contactType: JobContactType;
  label: string;
  query: string;
  explanation: string;
};

function quotedSearchTerm(value: string) {
  return `"${value.replace(/\s+/g, " ").trim().replaceAll('"', "")}"`;
}

export function getNetworkingSearchSuggestions(
  company: string,
  title: string,
): NetworkingSearchSuggestion[] {
  const companyTerm = quotedSearchTerm(company);
  const titleTerm = quotedSearchTerm(title);

  return [
    {
      contactType: "RECRUITER",
      label: "Find recruiters",
      query: `${companyTerm} recruiter ${titleTerm}`,
      explanation: "Recruiters may help route your application.",
    },
    {
      contactType: "HIRING_MANAGER",
      label: "Find hiring managers",
      query: `${companyTerm} hiring manager ${titleTerm}`,
      explanation: "A likely manager may understand the team's hiring needs.",
    },
    {
      contactType: "ENGINEER",
      label: "Find team members",
      query: `${companyTerm} ${titleTerm} LinkedIn`,
      explanation: "Team members can explain the day-to-day work.",
    },
    {
      contactType: "CONNECTION",
      label: "Find connections",
      query: `site:linkedin.com/in ${companyTerm} ${titleTerm}`,
      explanation: "Look for alumni or existing connections with relevant context.",
    },
    {
      contactType: "LEADERSHIP",
      label: "Find leaders",
      query: `site:linkedin.com/in ${companyTerm} director ${titleTerm}`,
      explanation: "For smaller companies, a leader may have direct role context.",
    },
  ];
}

export function getWebSearchUrl(query: string) {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}
