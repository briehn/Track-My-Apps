import { describe, expect, it } from "vitest";
import { dayInZone } from "@/lib/calendar";
import { projectAgenda } from "./dashboard-focus";

const today = dayInZone(new Date("2027-01-12T04:59:59Z"), "America/New_York");
const date = (n?: number) => n ? new Date(Date.UTC(2027, 0, n)) : null;
function job(id: string, deadline?: number, reminder?: number) {
  return { id, company: id, title: "Architect", location: null, status: "SAVED" as const,
    deadline: date(deadline), followUpAt: date(reminder) };
}
const person = (id: string, jobId: string, n: number, closed = false) => ({
  id, jobId, name: "Blair", outreachStatus: closed ? "CLOSED" : "CONTACTED", followUpAt: date(n),
});

describe("owned commitments", () => {
  it("selects the earning day before ordering and preserves all six events", () => {
    const result = projectAgenda([job("A", 10, 12), job("B", 15, 11), job("C", 13),
      job("D", undefined, 14), job("E", 16)], [], today);
    expect(result.live.map(e => [e.key, e.day])).toEqual([
      ["reminder:B", "2027-01-11"], ["reminder:A", "2027-01-12"],
      ["deadline:C", "2027-01-13"], ["reminder:D", "2027-01-14"],
      ["deadline:B", "2027-01-15"], ["deadline:E", "2027-01-16"],
    ]);
    expect(result.past.map(e => e.key)).toEqual(["deadline:A"]);
  });

  it("keeps deadline priority and deterministic cross-kind ties", () => {
    const jobs = [job("b", 11, 11), job("a", 11, 11), job("z"), job("A", 10, 10)];
    const people = [person("y","b",11),person("c","a",11),person("b","a",11),person("d","b",9)];
    const result = projectAgenda(jobs, people, today);
    expect(result.live.map(e=>e.key)).toEqual(["deadline:a","deadline:b","contact:b:d","reminder:A",
      "contact:a:b","contact:a:c","contact:b:y","reminder:a","reminder:b"]);
    expect(projectAgenda(jobs.reverse(), people.reverse(), today)).toEqual(result);
    expect(projectAgenda(jobs, people, "2027-01-12").closing).toBe(0);
  });

  it("keeps every pause cause ahead of elapsed-day classification", () => {
    const result = projectAgenda([{...job("a",9,10),status:"REJECTED"},
      {...job("b",12),status:"ARCHIVED"},job("c")],
      [person("x","a",8,true),person("y","c",9,true),person("z","b",9),person("u","missing",9)],today);
    expect(result.live).toHaveLength(0);
    expect(result.past).toHaveLength(0);
    expect(result.paused.map(e=>e.key)).toEqual(["contact:a:x","deadline:a","contact:b:z","contact:c:y","reminder:a","deadline:b"]);
    expect(result.paused[0].reasons).toHaveLength(2);
  });

  it("keeps all hard deadlines reachable across an overdue backlog and both week boundaries", () => {
    const jobs = [job("a",11),job("b",11),job("c",11),job("e",12),job("d",12),job("f",18),job("g",19)];
    const result = projectAgenda(jobs,Array.from({length:100},(_,i)=>person(String(i),"b",7)),today);
    expect(result.live.slice(0,3).every(e=>e.kind==="deadline")).toBe(true);
    expect(result).toMatchObject({closing:3,week:3,nearest:{key:"deadline:d"},overdue:100});
    expect(projectAgenda([job("a",19)],[],today)).toMatchObject({week:0,nearest:{key:"deadline:a"}});
  });
});
