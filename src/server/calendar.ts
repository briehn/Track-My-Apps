import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";

import { calendarSnapshot } from "@/lib/calendar";

// Per request, so the layout and page can't disagree at midnight.
export const getCalendar = cache(async () => {
  const zone = (await cookies()).get("device-zone")?.value;
  return calendarSnapshot(new Date(), zone);
});
