import { getAiAvailability } from "@/features/ai-usage/availability";
import { issueDraft } from "@/lib/writes";
import { requireUser } from "@/features/auth/require-user";
import { ProfileForm } from "@/features/profiles/components/profile-form";
import { getProfileForCurrentUser } from "@/features/profiles/queries";

import { formatInstant } from "@/lib/calendar";
import { getCalendar } from "@/server/calendar";

export const metadata = { title: "Profile | Track My Apps" };

export default async function ProfilePage() {
  const user = await requireUser();
  const [profile, availability] = await Promise.all([getProfileForCurrentUser(), getAiAvailability()]);
  const { zone } = await getCalendar();

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 id="career-profile-form-title" className="folio-title">Profile</h1>
          <p className="mt-1 text-muted-foreground">
            {profile ? "Update your preferences and experience." : "Start with a target role or a few skills."} All fields are optional.
          </p>
        </div>
        <a href="#resume-tools" className="inline-flex min-h-9 items-center text-sm font-semibold text-accent-foreground underline underline-offset-4 hover:text-foreground">
          {availability.available ? "Import from a resume" : "Resume options"}
        </a>
      </header>

      <ProfileForm
        key={user.id}
        availability={availability}
        draftToken={issueDraft(user.id, "profile")}
        viewerName={user.name ?? null}
        lastUpdatedLabel={
          profile ? formatInstant(profile.updatedAt, zone) : "No profile saved yet"
        }
        profile={profile}
      />
    </div>
  );
}
