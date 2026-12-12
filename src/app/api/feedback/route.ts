import { NextResponse, type NextRequest } from "next/server";
import type { FeedbackCategory } from "@/types/feedback";
import { insertFeedback } from "@/lib/feedback-store";

export const dynamic = "force-dynamic";

const ALLOWED_CATEGORIES = new Set<FeedbackCategory>([
  "bug",
  "suggestion",
  "theater_request",
  "other",
]);

// Rate limit: 5 feedback submissions / 10 min per IP
const WINDOW_MS = 10 * 60 * 1000;
const MAX_SUBMISSIONS = 5;
const rateMap = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_SUBMISSIONS) return false;
  entry.count += 1;
  return true;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "ส่งข้อความถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง" },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const rawCategory = String(body.category ?? "suggestion") as FeedbackCategory;
  const category: FeedbackCategory = ALLOWED_CATEGORIES.has(rawCategory)
    ? rawCategory
    : "suggestion";

  const message = String(body.message ?? "").trim();
  if (message.length < 2 || message.length > 2000) {
    return NextResponse.json(
      { error: "กรุณากรอกข้อความ 2–2,000 ตัวอักษร" },
      { status: 400 },
    );
  }

  const ratingNum =
    body.rating === null || body.rating === undefined || body.rating === ""
      ? null
      : Number(body.rating);
  const rating =
    ratingNum !== null && Number.isInteger(ratingNum) && ratingNum >= 1 && ratingNum <= 5
      ? ratingNum
      : null;

  const contact = body.contact ? String(body.contact).trim().slice(0, 200) : null;
  const auditoriumCode = body.auditoriumCode
    ? String(body.auditoriumCode).trim().slice(0, 32)
    : null;
  const seatCode = body.seatCode ? String(body.seatCode).trim().slice(0, 16) : null;
  const userAgent = req.headers.get("user-agent")?.slice(0, 240) ?? null;

  try {
    const saved = await insertFeedback({
      category,
      auditoriumCode,
      seatCode,
      rating,
      message,
      contact,
      userAgent,
    });
    return NextResponse.json({ ok: true, id: saved.id }, { status: 201 });
  } catch (err) {
    console.error("[doo-rong] insertFeedback failed:", err);
    return NextResponse.json(
      { error: "บันทึกฟีดแบคไม่สำเร็จ กรุณาลองใหม่อีกครั้ง" },
      { status: 500 },
    );
  }
}
