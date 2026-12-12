import { NextResponse, type NextRequest } from "next/server";
import {
  adminCookieOptions,
  checkLoginThrottle,
  recordLoginAttempt,
  signAdminToken,
  verifyPasswordInput,
} from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const throttle = checkLoginThrottle(ip);
  if (!throttle.allowed) {
    return NextResponse.json(
      { error: `ลองผิดหลายครั้งเกินไป กรุณารอ ${throttle.retryAfterSec} วินาที` },
      { status: 429 },
    );
  }

  let body: { password?: string } = {};
  try {
    body = (await req.json()) as { password?: string };
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const check = verifyPasswordInput(String(body.password ?? ""));
  if (!check.ok) {
    if (check.reason === "not_configured") {
      return NextResponse.json(
        { error: "ยังไม่ได้ตั้งค่า ADMIN_PASSWORD ใน Environment Variables บน Vercel" },
        { status: 503 },
      );
    }
    recordLoginAttempt(ip, false);
    return NextResponse.json({ error: "รหัสผ่านไม่ถูกต้อง" }, { status: 401 });
  }

  recordLoginAttempt(ip, true);
  const res = NextResponse.json({ ok: true });
  res.cookies.set({ ...adminCookieOptions(), value: signAdminToken() });
  return res;
}
