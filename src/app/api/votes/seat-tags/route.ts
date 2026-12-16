import { NextResponse, type NextRequest } from "next/server";
import {
  ALLOWED_SEAT_TAG_KEYS,
  getRequestIp,
  getRowSeatTags,
  hashVoterFromRequest,
  toggleRowSeatTag,
} from "@/lib/community-store";

export const dynamic = "force-dynamic";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_TAGS_PER_WINDOW = 40;
const rateMap = new Map<string, { count: number; resetAt: number }>();

function allowTag(ip: string): boolean {
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_TAGS_PER_WINDOW) return false;
  entry.count += 1;
  return true;
}

export async function GET(req: NextRequest) {
  const audCode = (req.nextUrl.searchParams.get("aud") ?? "").trim().slice(0, 32);
  const rowLabel = (req.nextUrl.searchParams.get("row") ?? "").trim().slice(0, 8);
  if (!audCode || !rowLabel) {
    return NextResponse.json({ error: "ระบุโรงและแถวไม่ครบ" }, { status: 400 });
  }

  try {
    const voterHash = hashVoterFromRequest(req);
    const data = await getRowSeatTags(audCode, rowLabel, voterHash);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.warn("[doo-rong] getRowSeatTags failed:", err);
    return NextResponse.json({ error: "โหลดแท็กประสบการณ์ไม่สำเร็จ" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const ip = getRequestIp(req);
  if (!allowTag(ip)) {
    return NextResponse.json(
      { error: "กดแท็กถี่เกินไป กรุณารอสักครู่" },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const audCode = typeof body.audCode === "string" ? body.audCode.trim().slice(0, 32) : "";
  const rowLabel = typeof body.rowLabel === "string" ? body.rowLabel.trim().slice(0, 8) : "";
  const tagKey = typeof body.tagKey === "string" ? body.tagKey.trim() : "";

  if (!audCode || !rowLabel || !ALLOWED_SEAT_TAG_KEYS.has(tagKey)) {
    return NextResponse.json({ error: "ข้อมูลแท็กไม่ถูกต้อง" }, { status: 400 });
  }

  try {
    const voterHash = hashVoterFromRequest(req);
    const result = await toggleRowSeatTag({ audCode, rowLabel, tagKey, voterHash });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.warn("[doo-rong] toggleRowSeatTag failed:", err);
    return NextResponse.json({ error: "บันทึกแท็กไม่สำเร็จ" }, { status: 500 });
  }
}
