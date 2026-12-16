import { NextResponse, type NextRequest } from "next/server";
import {
  CANDIDATE_BRANCHES,
  getBranchVotes,
  getRequestIp,
  hashVoterFromRequest,
  slugifyBranchKey,
  toggleBranchVote,
} from "@/lib/community-store";

export const dynamic = "force-dynamic";

const WINDOW_MS = 10 * 60 * 1000;
const MAX_VOTES_PER_WINDOW = 25;
const rateMap = new Map<string, { count: number; resetAt: number }>();

function allowVote(ip: string): boolean {
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_VOTES_PER_WINDOW) return false;
  entry.count += 1;
  return true;
}

export async function GET(req: NextRequest) {
  try {
    const voterHash = hashVoterFromRequest(req);
    const data = await getBranchVotes(voterHash);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.warn("[doo-rong] getBranchVotes failed:", err);
    return NextResponse.json({ error: "โหลดผลโหวตสาขาไม่สำเร็จ" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const ip = getRequestIp(req);
  if (!allowVote(ip)) {
    return NextResponse.json(
      { error: "กดโหวตถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง" },
      { status: 429 },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }

  const rawKey = typeof body.branchKey === "string" ? body.branchKey.trim() : "";
  const rawLabel = typeof body.branchLabel === "string" ? body.branchLabel.trim() : "";

  const matchedCandidate = CANDIDATE_BRANCHES.find((c) => c.key === rawKey);
  let branchKey: string;
  let branchLabel: string;

  if (matchedCandidate) {
    branchKey = matchedCandidate.key;
    branchLabel = matchedCandidate.label;
  } else if (rawLabel.length >= 2 && rawLabel.length <= 60) {
    branchLabel = rawLabel;
    branchKey =
      rawKey && /^custom-[a-z0-9\u0E00-\u0E7F-]{2,52}$/i.test(rawKey)
        ? rawKey
        : slugifyBranchKey(rawLabel);
  } else {
    return NextResponse.json(
      { error: "กรุณาระบุชื่อสาขา 2–60 ตัวอักษร" },
      { status: 400 },
    );
  }

  try {
    const voterHash = hashVoterFromRequest(req);
    const result = await toggleBranchVote({ branchKey, branchLabel, voterHash });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.warn("[doo-rong] toggleBranchVote failed:", err);
    return NextResponse.json({ error: "บันทึกโหวตไม่สำเร็จ" }, { status: 500 });
  }
}
