import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAdminOverview } from "@/lib/feedback-store";

export const dynamic = "force-dynamic";

function formatAdminError(err: unknown): string {
  const record =
    typeof err === "object" && err !== null ? (err as Record<string, unknown>) : null;
  const code = typeof record?.code === "string" ? record.code.trim() : "";
  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof record?.message === "string"
        ? record.message
        : "";
  const message = rawMessage.replace(/\s+/g, " ").trim();
  const detail = [code, message].filter(Boolean).join(": ").slice(0, 160);
  const suffix = detail ? ` (${detail})` : "";

  if (
    code === "42P01" ||
    code === "PGRST205" ||
    /does not exist|schema cache|Could not find the table/i.test(message)
  ) {
    return `ยังไม่ได้สร้างตาราง feedback_messages / page_visits ใน Supabase — กรุณารันคำสั่ง SQL สร้างตารางใน Supabase SQL Editor${suffix}`;
  }

  if (/Invalid API key|JWT|permission denied|\b401\b|\b403\b/i.test(message)) {
    return `SUPABASE_SERVICE_ROLE_KEY ไม่ถูกต้องหรือไม่มีสิทธิ์เข้าถึง — กรุณาตรวจสอบ Environment Variables บน Vercel${suffix}`;
  }

  if (
    err instanceof Error &&
    (err.name === "TimeoutError" ||
      err.name === "AbortError" ||
      /fetch failed/i.test(message))
  ) {
    return `เชื่อมต่อ Supabase ไม่สำเร็จหรือหมดเวลา — กรุณาตรวจสอบ NEXT_PUBLIC_SUPABASE_URL และสถานะโปรเจกต์ Supabase${suffix}`;
  }

  return detail ? `โหลดข้อมูลไม่สำเร็จ (${detail})` : "โหลดข้อมูลไม่สำเร็จ";
}

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const overview = await getAdminOverview();
    return NextResponse.json(overview, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[doo-rong] getAdminOverview failed:", err);
    return NextResponse.json({ error: formatAdminError(err) }, { status: 500 });
  }
}
