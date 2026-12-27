"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDirtyGuard } from "@/hooks/use-dirty-guard";
import { useFormWrite } from "@/hooks/use-form-write";
import { createJob } from "../actions";

export function FirstJob({ token }: { token: string }) {
  const [draftToken] = useState(token);
  const [draft, setDraft] = useState({company:"", title:""});
  const bypass = useDirtyGuard(!!(draft.company || draft.title), () => setDraft({company:"",title:""}));
  const { submit, state, pending } = useFormWrite(createJob, {}, () => bypass());
  useEffect(() => {
    if (!pending && state.fieldErrors) {
      document.getElementById(state.fieldErrors.company ? "company" : "title")?.focus();
    }
  }, [state, pending]);
  return (
    <form action={submit} className="space-y-5 rounded-lg border bg-card p-5 text-sm font-semibold sm:p-8">
      <input type="hidden" name="draftToken" value={draftToken} />
      <input type="hidden" name="intent" value="create-job" />
      {(["company", "title"] as const).map(key => (
        <div key={key}>
          <label htmlFor={key}>{key === "company" ? "Company" : "Job title"}</label>
          <Input required autoComplete="off" placeholder={key === "company" ? "e.g. Harbor" : "e.g. Program Coordinator"} id={key} name={key} value={draft[key]} disabled={pending}
            onChange={e => setDraft({...draft, [key]:e.currentTarget.value})}
            aria-invalid={!!state.fieldErrors?.[key]} aria-describedby={key+"-error"} />
          <p id={key+"-error"} className="mt-1.5 text-destructive empty:mt-0" role="alert">{state.fieldErrors?.[key]?.[0]}</p>
        </div>
      ))}
      {state.formError && <p role="alert">{state.formError}</p>}
      <div className="grid grid-cols-2 items-center gap-4 text-center">
        <Button className="col-span-2" type="submit" disabled={pending}>{pending ? "Saving…" : "Save job"}</Button>
        <Link href="/jobs/new" className="min-h-7 text-accent-foreground underline underline-offset-4">All job fields</Link>
        <Link href="/jobs/import" className="min-h-7 text-accent-foreground underline underline-offset-4">Import CSV</Link>
      </div>
    </form>
  );
}
