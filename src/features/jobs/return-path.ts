import { buildJobsQueryString, normalizeJobsLayoutParam, normalizeJobsSearchParams, type JobsSearchParamsInput } from "./list-params";

// Never follow a submitted URL. Rebuild one of the two local routes from its public filter contract.
export function returnPath(input: unknown) {
  if (typeof input !== "string" || input.length > 8192) return "/jobs";
  const [path, query] = input.split("#")[0].split("?");
  const search = new URLSearchParams(query);
  if (path === "/dashboard") {
    const kind = search.get("kind");
    return kind && ["deadline", "contact", "reminder"].includes(kind) ? "/dashboard?kind=" + kind : path;
  }
  if (path !== "/jobs") return "/jobs";
  const params: JobsSearchParamsInput = Object.fromEntries(Array.from(search.keys(), key => [key, search.getAll(key)]));
  return path + buildJobsQueryString(normalizeJobsSearchParams(params), {}, {layout: normalizeJobsLayoutParam(params)});
}
