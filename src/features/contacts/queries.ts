import { requireUser } from "@/features/auth/require-user";
import { soonest } from "@/lib/calendar";
import { prisma } from "@/server/db/prisma";

export function getJobContactScope(userId: string, jobId: string) {
  return {
    jobId,
    userId,
    job: {
      userId,
    },
  };
}

export async function getJobContactsForCurrentUser(jobId: string) {
  const user = await requireUser();

  const contacts = await prisma.jobContact.findMany({
    where: getJobContactScope(user.id, jobId),
    select: {
      id: true,
      name: true,
      title: true,
      company: true,
      profileUrl: true,
      email: true,
      contactType: true,
      relevanceNotes: true,
      outreachStatus: true,
      lastContactedAt: true,
      followUpAt: true,
      notes: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return contacts.sort(soonest("followUpAt"));
}

export type JobContact = Awaited<
  ReturnType<typeof getJobContactsForCurrentUser>
>[number];
