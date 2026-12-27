"use client";

import { Bell, Check, UserRound } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useFormWrite } from "@/hooks/use-form-write";
import { useDirtyGuard } from "@/hooks/use-dirty-guard";
import { dayKey, formatDay, parseDay } from "@/lib/calendar";
import { changeContactReminder, changeJobReminder } from "../reminder-actions";

type Target = {
  jobId: string;
  label: string;
  date: Date | null;
  updatedAt: Date;
  reasons: string[];
  today: string;
  contact?: { id: string; parentUpdatedAt: Date };
};
type Intent = "schedule" | "reschedule" | "remove" | "complete";

export function ReminderControl(props: Target) {
  const { contact, date, today, reasons, label } = props;
  const [intent, setIntent] = useState<Intent>();
  const [message, setMessage] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const day = date && dayKey(date);
  const elapsed = day && day < today;
  const Icon = contact ? UserRound : Bell;
  const kind = contact ? "Contact follow-up" : "Job reminder";
  function start(next: Intent, button: HTMLButtonElement) {
    trigger.current = button;
    setMessage("");
    setIntent(next);
  }
  function close(feedback = "") {
    setMessage(feedback);
    setIntent(undefined);
    requestAnimationFrame(() => (feedback || !trigger.current?.isConnected ? primary.current : trigger.current)?.focus());
  }
  return (
    <div className={contact ? "flex min-w-0 flex-wrap items-center justify-between gap-2" : "min-w-0"}
      id={contact ? undefined : "job-reminder"} data-day={day ?? ""} data-dated={!!day} tabIndex={contact ? undefined : -1}>
      <div>
        <p className={`flex items-center gap-2 text-sm font-semibold ${contact ? "text-contact" : "text-reminder"}`}>
          <Icon size={16} className="shrink-0" aria-hidden="true" />{kind}
        </p>
        {date ? (
          <p className={`mt-1 text-base leading-6 ${elapsed && !reasons.length ? "text-destructive" : ""}`}>
            <time className="font-bold" dateTime={day ?? undefined}>{formatDay(date)}</time>
            {elapsed ? reasons.length ? " · Past" : " · Overdue" : day === today ? " · Today" : ""}
          </p>
        ) : !contact && <p className="mt-1 text-sm leading-6 text-muted-foreground">Not scheduled</p>}
        {!!reasons.length && <p className="folio-meta">Stays paused · {reasons.join(" and ")}</p>}
      </div>
      {(!intent || intent === "remove" || intent === "complete") && (
        <div className={`flex flex-wrap items-center gap-1 ${contact ? "" : "mt-2"}`}>
          <Button type="button" ref={primary} variant="outline" disabled={!!intent}
            onClick={e => start(date ? "reschedule" : "schedule", e.currentTarget)}>{date ? "Reschedule" : "Schedule"}</Button>
          {date && <>
            <Button type="button" variant="ghost" className="gap-1 px-2 text-accent-foreground hover:underline" onClick={e => start("complete", e.currentTarget)}><Check aria-hidden="true" />Complete</Button>
            <Button type="button" variant="ghost" className="px-2 text-muted-foreground hover:underline" onClick={e => start("remove", e.currentTarget)}>Remove</Button>
          </>}
        </div>
      )}
      {intent && <ChangeDate target={props} intent={intent} close={close} />}
      <p role="status" className="basis-full text-sm text-success empty:hidden">{message && label + " · " + message}</p>
    </div>
  );
}

function ChangeDate({target, intent, close}: {target: Target; intent: Intent; close: (feedback?: string) => void}) {
  // Keep the reviewed target and version together even if the page refreshes while editing.
  const [{jobId, contact, updatedAt, date, label}] = useState(target);
  const original = date ? dayKey(date) : "";
  const [day, setDay] = useState(original);
  const cancel = useRef<HTMLButtonElement>(null);
  const clearing = intent === "complete" || intent === "remove";
  const kind = contact ? "contact follow-up" : "job reminder";
  const bypass = useDirtyGuard(day !== original, () => close());
  const { state, pending, submit } = useFormWrite(contact ? changeContactReminder : changeJobReminder, {}, () => {
    bypass();
    close(clearing ? (intent === "complete" ? "Completed" : "Removed") : "Scheduled for " + formatDay(parseDay(day)!));
  });
  const form = (
    <form action={submit} className="mt-3 min-w-0 basis-full space-y-2" aria-busy={pending}>
      <input type="hidden" name="target" value={contact ? "contact" : "job"} />
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="jobId" value={jobId} />
      <input type="hidden" name="expectedUpdatedAt" value={updatedAt.toISOString()} />
      <input type="hidden" name="expectedDay" value={original} />
      {contact && <>
        <input type="hidden" name="contactId" value={contact.id} />
        <input type="hidden" name="parentUpdatedAt" value={contact.parentUpdatedAt.toISOString()} />
      </>}
      {clearing ? <input type="hidden" name="confirm" value={intent} /> : (
        <label className="block text-sm font-medium">
          New {kind} date
          <Input type="date" name="day" required autoFocus value={day}
            disabled={pending} onChange={e => setDay(e.currentTarget.value)} />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button ref={cancel} type="button" variant="secondary" disabled={pending} onClick={() => close()}>Cancel</Button>
        <Button type="submit" disabled={pending || !!state.conflict}>
          {pending ? "Saving…" : intent === "complete" ? "Mark complete" : intent === "remove" ? "Remove date" : "Save date"}
        </Button>
      </div>
      {state.formError && <p className="text-sm text-destructive" role="alert">{state.formError}{" "}
        <a href={`/jobs/${jobId}#${contact ? "contact-" + contact.id : "job-reminder"}`} target="_blank" rel="noreferrer" className="underline">Compare saved date</a>
        {state.conflict && " · Reload before trying again."}
      </p>}
    </form>
  );
  if (!clearing || !date) return form;
  return (
    <Dialog open onOpenChange={open => { if (!open && !pending) close(); }}>
      <DialogContent initialFocus={cancel}>
        <DialogTitle>{intent === "complete" ? "Complete" : "Remove"} {kind}?</DialogTitle>
        <DialogDescription className="mt-3">
          This clears only the {formatDay(date)} {kind} for <bdi>{label}</bdi>. No outreach is recorded. Other dates stay unchanged.
        </DialogDescription>
        {form}
      </DialogContent>
    </Dialog>
  );
}
