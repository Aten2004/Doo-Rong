import { NextResponse, type NextRequest } from "next/server";
import type { DeviceType } from "@/types/feedback";
import { hashVisitor, insertVisit } from "@/lib/feedback-store";

export const dynamic = "force-dynamic";

const ALLOWED_DEVICES = new Set<DeviceType>(["mobile", "tablet", "desktop"]);
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PINGS = 40;
const rateMap = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

function allowVisit(ip: string): boolean {
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_PINGS) return false;
  entry.count += 1;
  return true;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (!allowVisit(ip)) {
    return NextResponse.json({ ok: true, throttled: true }, { headers: { "Cache-Control": "no-store" } });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    // Allow empty/beacon fallback
  }

  const rawDevice = String(body.deviceType ?? "desktop") as DeviceType;
  const deviceType: DeviceType = ALLOWED_DEVICES.has(rawDevice) ? rawDevice : "desktop";
  const path = String(body.path ?? "/").slice(0, 120);
  const auditoriumCode = body.auditoriumCode
    ? String(body.auditoriumCode).trim().slice(0, 32)
    : null;
  const referrer = body.referrer ? String(body.referrer).trim().slice(0, 240) : null;
  const ua = req.headers.get("user-agent") ?? "";
  const visitorHash = hashVisitor(ip, ua);

  try {
    await insertVisit({ path, auditoriumCode, deviceType, referrer, visitorHash });
  } catch (err) {
    console.warn("[doo-rong] insertVisit failed:", err);
  }

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
