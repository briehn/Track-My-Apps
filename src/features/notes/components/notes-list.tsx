"use client";

import { ChildDeleteDialog } from "@/features/jobs/components/child-delete-dialog";
import type { JobNote } from "@/features/notes/queries";
import { formatInstant } from "@/lib/calendar";

type NotesListProps = {
  zone: string;
  jobId: string;
  parentUpdatedAt: Date;
  notes: JobNote[];
};

export function NotesList({ jobId, parentUpdatedAt, notes, zone }: NotesListProps) {
  return (
    <div className="divide-y">
      {notes.map((note) => (
        <article
          key={note.id}
          className="py-3 last:pb-0"
        >
          <div className="flex items-center justify-between gap-2">
            <time dateTime={note.createdAt.toISOString()} className="folio-meta">
              {formatInstant(note.createdAt, zone, true)}
            </time>
            <ChildDeleteDialog
              kind="note"
              label={note.body.length > 80 ? note.body.slice(0, 80) + "…" : note.body}
              jobId={jobId}
              id={note.id}
              updatedAt={note.updatedAt}
              parentUpdatedAt={parentUpdatedAt}
            />
          </div>
          <p dir="auto" className="max-w-[68ch] whitespace-pre-wrap text-base leading-[1.5625rem]">
            {note.body}
          </p>
        </article>
      ))}
    </div>
  );
}
