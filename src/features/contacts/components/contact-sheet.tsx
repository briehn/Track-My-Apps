"use client";

import { useState } from "react";
import { confirmDiscard } from "@/hooks/use-dirty-guard";
import { PencilIcon, PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { ApplicationStatus } from "@/features/jobs/status";
import { ContactForm } from "@/features/contacts/components/contact-form";
import type { JobContact } from "@/features/contacts/queries";

type ContactSheetProps = {
  status: ApplicationStatus;
  company: string;
  contact?: JobContact;
  jobId: string;
  draftToken?: string;
  parentUpdatedAt: Date;
};

export function ContactSheet({ status, company, contact, jobId, draftToken, parentUpdatedAt }: ContactSheetProps) {
  const isEditing = Boolean(contact);
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const close = () => {
    setOpen(false);
    setDirty(false);
    setBusy(false);
  };

  return (
    <Sheet open={open} onOpenChange={(next) => {
      if (next) setOpen(true);
      else if (!busy && (!dirty || confirmDiscard())) close();
    }}>
      <SheetTrigger
        render={
          <Button variant={isEditing ? "ghost" : "secondary"} type="button"
            className={isEditing ? "max-[480px]:px-3" : undefined}
            title={isEditing ? "Edit contact" : undefined}>
            {isEditing ? <PencilIcon aria-hidden="true" /> : <PlusIcon aria-hidden="true" />}
            {isEditing ? <span className="max-[480px]:sr-only">Edit</span> : "Add contact"}
          </Button>
        }
      />
      <SheetContent side="right" className="data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <div className="h-full overflow-y-auto overscroll-contain">
          <SheetHeader>
            <SheetTitle>{isEditing ? "Edit contact" : "Add contact"}</SheetTitle>
            <SheetDescription>
              {isEditing
                ? `Update ${contact?.name}’s details for ${company}.`
                : `Keep track of a conversation at ${company}.`}
            </SheetDescription>
          </SheetHeader>
          <div className="px-5 pb-8 sm:px-6">
            <ContactForm
              status={status}
              jobId={jobId}
              defaultCompany={company}
              contact={contact}
              draftToken={draftToken}
              parentUpdatedAt={parentUpdatedAt}
              onBusy={setBusy}
              onDirty={setDirty}
              onSaved={close}
            />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
