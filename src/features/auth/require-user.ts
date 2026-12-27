import { redirect } from "next/navigation";
import { cache } from "react";

import { auth } from "@/features/auth/auth";

// Share the session lookup only within one Server Component render.
// Each query still requires an identity and applies its own ownership checks.
export const requireUser = cache(async function requireUser() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/sign-in");
  }

  return session.user;
});
