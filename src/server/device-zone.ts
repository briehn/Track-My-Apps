"use server";

import { cookies } from "next/headers";

import { requireUser } from "@/features/auth/require-user";
import { validZone } from "@/lib/calendar";

export async function saveDeviceZone(value: string) {
  await requireUser();
  const zone = validZone(value);
  if (!zone) return;
  // Next re-renders the active route after an action updates its cookies.
  (await cookies()).set("device-zone", zone, {
    path: "/", sameSite: "lax", httpOnly: true, maxAge: 31_536_000,
  });
}
