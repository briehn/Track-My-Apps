"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useFormWrite } from "@/hooks/use-form-write";
import { applicationStatusOptions, statusLabels } from "../status";
import type { DateReview } from "@/features/jobs/date-review";
import type { WriteResult } from "@/features/jobs/form-writes";

type ReviewResult = WriteResult & { review?: DateReview };

// Keep the exact submitted draft in memory while the user reviews its effects.
// The server verifies the signed review against current rows on confirmation.
export function useDateReview<T extends ReviewResult>(
  action: (previous: T, form: FormData) => Promise<T>,
  trigger: RefObject<HTMLElement | null>,
  onSuccess?: (result: T) => void,
) {
  const cancel = useRef<HTMLButtonElement>(null);
  const select = useRef<HTMLSelectElement>(null);
  const [proposal, setProposal] = useState<{ review: DateReview; data: FormData }>();
  const write = useFormWrite<T>(async (previous, data) => {
    const result = await action(previous, data);
    if (result.review) setProposal({ review: result.review, data });
    else if (result.saved) setProposal(undefined);
    return result;
  }, {} as T, onSuccess);
  const { state, pending, submit } = write;
  const review = proposal?.review;
  const destination = review?.restore && String(proposal?.data.get("status"));
  const needsReview = !!review?.restore && destination !== review.restore.destination;
  // The server can return the review while the original form is still disabled,
  // including when mounted inside the contact sheet.
  useEffect(() => {
    if (review && !pending && select.current !== document.activeElement) cancel.current?.focus();
  }, [review, pending]);
  function dismiss() {
    if (!pending) setProposal(undefined);
  }
  function changeDestination(value: string) {
    if (!proposal?.review.restore || pending) return;
    const data = new FormData();
    for (const [key, entry] of proposal.data) {
      if (key !== "dateReview" && key !== "confirmDates") data.append(key, entry);
    }
    data.set("status", value);
    // Hide the previous evidence until the new destination has its own signed review.
    setProposal({ ...proposal, data });
    submit(data);
  }
  function confirm() {
    if (!proposal || pending) return;
    if (needsReview) return submit(proposal.data);
    proposal.data.set("dateReview", proposal.review.token);
    proposal.data.set("confirmDates", "on");
    submit(proposal.data);
  }

  const dialog = review ? (
    <Dialog open onOpenChange={(open) => { if (!open) dismiss(); }}>
      <DialogContent initialFocus={cancel} finalFocus={trigger} className="[overflow-wrap:anywhere]">
        <DialogTitle>{review.title}</DialogTitle>
        {review.restore && (
          <div className="mt-3 space-y-2">
            <p className="folio-meta">
              {review.restore.previous ? "Previous stage · " + statusLabels[review.restore.previous] : "Previous stage unknown."}
            </p>
            <label className="block font-medium">
              Restore destination
              <select ref={select} value={destination} aria-disabled={pending} disabled={state.conflict}
                onChange={event => changeDestination(event.currentTarget.value)} className="folio-field mt-1">
                {applicationStatusOptions.filter(option => option.value !== "ARCHIVED").map(option => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          </div>
        )}
        <DialogDescription className="mt-3" aria-live="polite">
          {needsReview ? pending ? "Checking dates…" : "Review the selected stage again before restoring." : review.description}
        </DialogDescription>
        {!needsReview && review.changed && (
          <p role="alert" className="mt-3 text-destructive">Dates or pause reasons changed. Review again before saving.</p>
        )}
        {!needsReview && review.lines.length > 0 && (
          <ul className="my-4 divide-y rounded-md bg-muted px-3">
            {review.lines.map((line, index) => <li key={index} className="py-2.5 font-medium">{line}</li>)}
          </ul>
        )}
        {state.formError ? <p className="mb-3 text-destructive" role="alert">{state.formError}</p> : null}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button ref={cancel} type="button" variant="secondary" onClick={dismiss} disabled={pending}>Cancel</Button>
          <Button type="button" onClick={confirm} disabled={pending || state.conflict}
            variant={review.removing ? "destructive" : "default"}>
            {needsReview ? "Review dates" : pending ? "Saving…" : review.confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  ) : null;
  return { ...write, dialog };
}
