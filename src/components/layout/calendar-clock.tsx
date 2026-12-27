"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

import { type calendarSnapshot, dayInZone, validZone } from "@/lib/calendar";
import { saveDeviceZone } from "@/server/device-zone";

export function CalendarClock({ now, zone, today, fallback }: ReturnType<typeof calendarSnapshot>) {
  const router = useRouter();
  const lastRequest = useRef<string | null>(null);
  const serverMs = now.getTime();

  useEffect(() => {
    // Use elapsed time to check the server snapshot, including after sleep.
    // Only a fresh server render can change the displayed day.
    const start = Date.now();
    let timer: number;
    let refreshed = false;
    function check() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const device = validZone(new Intl.DateTimeFormat().resolvedOptions().timeZone);
      const estimated = new Date(serverMs + (Date.now() - start));
      if (device && (fallback || device !== zone) && lastRequest.current !== device) {
        lastRequest.current = device;
        void saveDeviceZone(device).catch(() => { lastRequest.current = null; });
      } else if (device === zone && !fallback) {
        lastRequest.current = null;
      }
      if (!refreshed && dayInZone(estimated, zone) !== today) {
        refreshed = true;
        router.refresh();
      }
      // Align the check to the next minute even on a DST transition day.
      timer = window.setTimeout(check, 60_000 - (estimated.getTime() % 60_000));
    }
    check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [serverMs, zone, today, fallback, router]);

  return null;
}
