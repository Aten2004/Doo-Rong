import { NextResponse } from "next/server";
import { adminCookieOptions } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set({ ...adminCookieOptions(0), value: "" });
  return res;
}
