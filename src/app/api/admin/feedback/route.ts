import { NextResponse, type NextRequest } from "next/server";
import type { FeedbackStatus } from "@/types/feedback";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { deleteFeedback, updateFeedbackStatus } from "@/lib/feedback-store";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES = new Set<FeedbackStatus>(["new", "reviewed", "resolved"]);

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { id?: string; status?: string };
  try {
    body = (await req.json()) as { id?: string; status?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const id = String(body.id ?? "").trim();
  const status = String(body.status ?? "") as FeedbackStatus;
  if (!id || !ALLOWED_STATUSES.has(status)) {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  try {
    await updateFeedbackStatus(id, status);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[doo-rong] updateFeedbackStatus failed:", err);
    return NextResponse.json({ error: "อัปเดตสถานะไม่สำเร็จ" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get("id")?.trim() ?? "";
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  try {
    await deleteFeedback(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[doo-rong] deleteFeedback failed:", err);
    return NextResponse.json({ error: "ลบฟีดแบคไม่สำเร็จ" }, { status: 500 });
  }
}
