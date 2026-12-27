"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { CircleCheck, CircleAlert } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import type { AiAvailability } from "@/features/ai-usage/availability";
import type { GenerationState } from "@/features/ai-usage/generate";
import { AI_USAGE_POLICY } from "@/features/ai-usage/policy";
import { analyzeJobDescription } from "@/features/job-analysis/actions";
import type { AnalysisFreshness } from "@/features/job-analysis/staleness";
import { analyzeJobMatch } from "@/features/job-match/actions";
import { JobMatchCard } from "@/features/job-match/components/job-match-card";
import type { JobMatchReport } from "@/features/job-match/schemas";
import { generateInterviewPrep } from "@/features/interview-prep/actions";
import { InterviewPrepCard } from "@/features/interview-prep/components/interview-prep-card";
import type { InterviewPrepReport } from "@/features/interview-prep/schemas";
import { DetailLink } from "./record-link";

type Props = {
  jobId: string;
  analysisContent: ReactNode;
  freshness: AnalysisFreshness | null;
  analysisVersion: string;
  guidanceVersion: string;
  descriptionError: string | null;
  hasProfile: boolean;
  hasResumeText: boolean;
  availability: AiAvailability;
};

const labels = {
  analysis: "Job Analysis",
  match: "Profile Match",
  prep: "Interview Prep",
};
type Tab = keyof typeof labels;
const tabs: Tab[] = ["analysis", "match", "prep"];
const freshnessText = {
  unknown: "Freshness unknown. We can’t verify which description was analyzed.",
  stale: "Outdated analysis. The description changed or was removed. Check the posting before relying on this report.",
  current: "Saved analysis matches the current description.",
};

export function AIInsightsPanel(props: Props) {
  const [active, setActive] = useState<Tab>("analysis");
  const [session, setSession] = useState(0);

  useLayoutEffect(() => {
    // Remove transient text before the browser freezes the document. On
    // history restoration, recheck the account and sources on the server.
    function clear() {
      flushSync(() => setSession(value => value + 1));
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("next-auth") : null;
    if (channel) channel.onmessage = event => {
      if (event.data?.data?.trigger === "signout") clear();
    };
    window.addEventListener("pagehide", clear);
    window.addEventListener("pageshow", restore);
    return () => {
      channel?.close();
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  function activate(tab: Tab) {
    setActive(tab);
    document.getElementById("insights-tab-" + tab)?.focus();
  }

  function move(event: KeyboardEvent, tab: Tab) {
    const index = tabs.indexOf(tab);
    const destinations: Record<string, Tab> = {
      ArrowRight: tabs[(index + 1) % tabs.length],
      ArrowLeft: tabs[(index + tabs.length - 1) % tabs.length],
      Home: "analysis",
      End: "prep",
    };
    const next = destinations[event.key];
    if (!next) return;
    event.preventDefault();
    activate(next);
  }

  return (
    <div className="space-y-4 [overflow-wrap:anywhere]">
      <div role="tablist" aria-label="AI insights views"
        className="inline-grid w-full grid-cols-3 gap-1 sm:w-auto">
        {tabs.map(tab => (
          <button key={tab} type="button" role="tab" id={"insights-tab-" + tab}
            aria-selected={active === tab} aria-controls={"insights-panel-" + tab}
            tabIndex={active === tab ? 0 : -1}
            className="min-h-11 border-b-[3px] border-transparent px-1 py-2 text-sm leading-[1.125rem] font-semibold text-muted-foreground hover:bg-muted aria-selected:border-accent-foreground aria-selected:text-accent-foreground sm:px-4"
            onClick={() => activate(tab)} onKeyDown={event => move(event, tab)}>
            <span className="max-[400px]:inline-block max-[400px]:max-w-[5rem]">{labels[tab]}</span>
          </button>
        ))}
      </div>
      <InsightsSession key={props.guidanceVersion + session} {...props} active={active} activate={activate} />
    </div>
  );
}

function InsightsSession({
  jobId, freshness, analysisContent, analysisVersion, guidanceVersion, hasProfile, hasResumeText,
  descriptionError, availability, active, activate,
}: Props & { active: Tab; activate: (tab: Tab) => void }) {
  const [match, setMatch] = useState<JobMatchReport>();
  const [prep, setPrep] = useState<InterviewPrepReport>();
  const [pending, setPending] = useState<Tab>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [exhausted, setExhausted] = useState({ analysis: false, guidance: false });
  const busy = useRef(false);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // A successful re-analysis replaces this session. Keep the keyboard
      // position if focus would otherwise vanish with its action button.
      if (document.activeElement?.id === "insights-run-analysis") {
        document.getElementById("insights-tab-analysis")?.focus({ preventScroll: true });
      }
    };
  }, []);

  const actions = {
    analysis: freshness ? "Re-analyze job description" : "Analyze job description",
    match: "Compare my profile",
    prep: "Generate interview prep",
  };

  function atLimit(tab: Tab) {
    const group = tab === "analysis" ? "analysis" : "guidance";
    return availability[group] || exhausted[group];
  }

  async function run(tab: Tab) {
    if (busy.current || blocked || !availability.available || atLimit(tab)) return;
    busy.current = true;
    setPending(tab);
    setError("");
    setMessage(labels[tab] + " in progress…");
    const form = new FormData();
    form.set("jobId", jobId);
    form.set("revision", tab === "analysis" ? analysisVersion : guidanceVersion);
    try {
      let result: GenerationState;
      if (tab === "match") {
        const response = await analyzeJobMatch({}, form);
        if (mounted.current && response.report) setMatch(response.report);
        result = response;
      } else if (tab === "prep") {
        const response = await generateInterviewPrep({}, form);
        if (mounted.current && response.report) setPrep(response.report);
        result = response;
      } else {
        result = await analyzeJobDescription({}, form);
      }
      if (!mounted.current) return;
      if (result.exhausted) {
        setExhausted(previous => ({ ...previous, [tab === "analysis" ? "analysis" : "guidance"]: true }));
      }
      if (result.refreshRequired) {
        setBlocked(true);
        setMatch(undefined);
        setPrep(undefined);
      }
      setMessage(result.formError ? "" : labels[tab] + " complete.");
      setError(result.formError ?? "");
    } catch {
      if (!mounted.current) return;
      setBlocked(true);
      setMessage("");
      setError("The response was interrupted. This request may count toward your limit. Reload to check before trying again.");
    } finally {
      busy.current = false;
      if (mounted.current) setPending(undefined);
    }
  }

  return (
    <div className="space-y-4">
      {freshness && !blocked && (
        <p role="status" className={freshness === "current"
          ? "flex items-center gap-2 text-sm font-medium text-success"
          : "flex items-start gap-2 rounded-md border-l-4 border-accent-foreground bg-accent px-3 py-2 text-sm font-semibold text-accent-foreground"}>
          {freshness === "current"
            ? <CircleCheck className="size-4 shrink-0" aria-hidden />
            : <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />}
          {freshnessText[freshness]}
        </p>
      )}
      {!availability.available && (
        <p className="text-sm font-semibold">
          AI generation is unavailable.{freshness && " Your saved analysis is still available."}
        </p>
      )}
      <p role="status" className={pending ? "text-sm font-semibold" : "sr-only"}>{message}</p>
      {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
      {tabs.map(tab => {
        const analyzing = tab === "analysis";
        const eligible = analyzing ? !descriptionError : freshness && (tab === "prep" || hasProfile);
        const exhausted = atLimit(tab);
        return (
          <section key={tab} role="tabpanel" tabIndex={0} hidden={active !== tab}
            id={"insights-panel-" + tab} aria-labelledby={"insights-tab-" + tab}
            aria-busy={pending === tab} className="space-y-5">
            <div className="grid gap-4 text-sm leading-[1.375rem] min-[961px]:grid-cols-[minmax(0,1fr)_36%] min-[961px]:gap-6">
              <div className="max-w-[68ch] space-y-2">
                {analyzing ? (
                  <>
                    <p>OpenAI reviews your saved job description. It needs at least 80 characters after trimming and at most 10,000 in total.</p>
                    {descriptionError && <p className="font-semibold">{descriptionError} <DetailLink jobId={jobId} edit="description" className="inline-flex min-h-7 items-center text-accent-foreground underline underline-offset-4 hover:text-foreground pointer-coarse:min-h-11">Edit description</DetailLink></p>}
                  </>
                ) : (
                  <>
                    <p>OpenAI receives the company, role, work mode, employment type and saved analysis.
                      We include your saved target role, experience range, skills, summary, work preferences and up to 6,000 characters of resume text when available.</p>
                    {!freshness && <p>Saved analysis required. <button type="button" className="min-h-7 font-semibold underline underline-offset-4 hover:text-accent-foreground" onClick={() => activate("analysis")}>Go to Job Analysis</button></p>}
                    {!hasProfile ? (
                      <p>{tab === "match" ? "Save a profile first. A partial profile is enough." : "Profile optional. Without one, prep uses only the role and saved analysis."} <Link href="/profile" className="font-semibold underline underline-offset-4 hover:text-accent-foreground">Go to profile</Link></p>
                    ) : !hasResumeText && <p>No saved resume text. Personalized evidence will be limited.</p>}
                  </>
                )}
                <p className="text-muted-foreground">Source text may contain personal information. Check OpenAI results for mistakes.{!analyzing && " These reports cannot predict hiring outcomes."}</p>
              </div>
              <div className="space-y-1">
                <p className="font-semibold">{analyzing
                  ? `Saved analysis · ${AI_USAGE_POLICY.JOB_ANALYSIS.dailyLimit} per day`
                  : `Temporary · ${AI_USAGE_POLICY.JOB_MATCH.dailyLimit} reports per day across match and prep`}</p>
                <p>{analyzing
                  ? "We save the latest analysis and usage details. Re-analysis replaces the result and clears temporary reports."
                  : "Reports clear when you leave, reload, sign out or change the inputs. Only usage details are saved."}</p>
                <p className="folio-meta">Limits reset at midnight UTC. Completed requests count even if a save fails.</p>
              </div>
            </div>
            {exhausted && <p className="text-sm font-semibold">{analyzing ? "Analysis limit reached." : "Match and prep limit reached."} Reload after midnight UTC to continue.</p>}
            {eligible && (
              <Button type="button" id={"insights-run-" + tab} disabled={!availability.available || blocked || exhausted || Boolean(pending)}
                variant={analyzing && freshness ? "secondary" : "default"}
                focusableWhenDisabled onClick={() => run(tab)}>
                {pending === tab ? "Working…" : actions[tab]}
              </Button>
            )}
            {analyzing && analysisContent}
            {tab === "match" && match && <JobMatchCard report={match} />}
            {tab === "prep" && prep && <InterviewPrepCard report={prep} />}
          </section>
        );
      })}
    </div>
  );
}
