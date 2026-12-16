import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { NextRequest } from "next/server";
import { getAnonWriteClient, getServiceRoleClient } from "@/lib/feedback-store";
import { isSupabaseConfigured } from "@/lib/supabase";

export interface CandidateBranch {
  key: string;
  label: string;
  area: string;
}

export const CANDIDATE_BRANCHES: CandidateBranch[] = [
  { key: "siam-paragon", label: "สยามพารากอน (Siam Paragon)", area: "กรุงเทพฯ" },
  { key: "iconsiam", label: "ไอคอนสยาม (ICONSIAM)", area: "กรุงเทพฯ" },
  { key: "central-ladprao", label: "เซ็นทรัล ลาดพร้าว", area: "กรุงเทพฯ" },
  { key: "central-westgate", label: "เซ็นทรัล เวสต์เกต", area: "นนทบุรี" },
  { key: "mega-bangna", label: "เมกา บางนา", area: "สมุทรปราการ" },
  { key: "centralworld", label: "เซ็นทรัลเวิลด์ (centralwOrld)", area: "กรุงเทพฯ" },
  { key: "esplanade-ratchada", label: "เอสพลานาด รัชดา", area: "กรุงเทพฯ" },
  { key: "central-chiangmai", label: "เซ็นทรัล เชียงใหม่ (เฟสติวัล)", area: "เชียงใหม่" },
  { key: "central-hatyai", label: "เซ็นทรัล หาดใหญ่", area: "สงขลา" },
];

export interface SeatTagOption {
  key: string;
  label: string;
}

export const SEAT_TAG_OPTIONS: SeatTagOption[] = [
  { key: "immersive", label: "จอเต็มตา" },
  { key: "comfy_neck", label: "ไม่เมื่อยคอ" },
  { key: "great_sound", label: "เสียงกระหึ่ม" },
  { key: "clear_view", label: "คนหน้าไม่บัง" },
  { key: "spacious", label: "นั่งสบาย" },
];

export const ALLOWED_SEAT_TAG_KEYS = new Set(SEAT_TAG_OPTIONS.map((t) => t.key));

export interface BranchVoteSummary {
  key: string;
  label: string;
  area?: string;
  votes: number;
  voted: boolean;
}

export interface SeatTagSummary {
  key: string;
  label: string;
  count: number;
  voted: boolean;
}

interface LocalCommunityData {
  branchVotes: { key: string; label: string; voterHash: string; createdAt: string }[];
  seatTags: { audCode: string; rowLabel: string; tagKey: string; voterHash: string }[];
}

const LOCAL_COMMUNITY_PATH = path.join(process.cwd(), ".data", "community-store.json");

function isMissingTableError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const r = err as Record<string, unknown>;
  const code = typeof r.code === "string" ? r.code : "";
  const msg = typeof r.message === "string" ? r.message : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /does not exist|schema cache|Could not find the table/i.test(msg)
  );
}

async function readLocalCommunity(): Promise<LocalCommunityData> {
  try {
    const raw = await fs.readFile(LOCAL_COMMUNITY_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalCommunityData>;
    return {
      branchVotes: Array.isArray(parsed.branchVotes) ? parsed.branchVotes : [],
      seatTags: Array.isArray(parsed.seatTags) ? parsed.seatTags : [],
    };
  } catch {
    return { branchVotes: [], seatTags: [] };
  }
}

async function writeLocalCommunity(data: LocalCommunityData): Promise<void> {
  await fs.mkdir(path.dirname(LOCAL_COMMUNITY_PATH), { recursive: true });
  await fs.writeFile(LOCAL_COMMUNITY_PATH, JSON.stringify(data, null, 2), "utf8");
}

/** Stable privacy-safe voter hash derived from client IP + User-Agent (never stores raw IP). */
export function hashVoterFromRequest(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  const ip = fwd ? fwd.split(",")[0].trim() : (req.headers.get("x-real-ip") ?? "unknown");
  const ua = req.headers.get("user-agent") ?? "";
  return createHash("sha256").update(`doorong-community|${ip}|${ua}`).digest("hex").slice(0, 20);
}

export function getRequestIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

export function slugifyBranchKey(label: string): string {
  const ascii = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0E00-\u0E7F]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  if (ascii.length >= 2) return `custom-${ascii}`;
  const hash = createHash("sha1").update(label.trim()).digest("hex").slice(0, 10);
  return `custom-${hash}`;
}

function summarizeBranchVotes(
  rows: { branch_key: string; branch_label: string; voter_hash: string }[],
  voterHash: string,
): BranchVoteSummary[] {
  const map = new Map<string, BranchVoteSummary>();
  for (const c of CANDIDATE_BRANCHES) {
    map.set(c.key, { key: c.key, label: c.label, area: c.area, votes: 0, voted: false });
  }
  for (const r of rows) {
    const existing = map.get(r.branch_key) ?? {
      key: r.branch_key,
      label: r.branch_label,
      votes: 0,
      voted: false,
    };
    existing.votes += 1;
    if (r.voter_hash === voterHash) existing.voted = true;
    map.set(r.branch_key, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.votes - a.votes);
}

export async function getBranchVotes(
  voterHash: string,
): Promise<{ items: BranchVoteSummary[]; setupRequired: boolean }> {
  if (isSupabaseConfigured()) {
    const client = getServiceRoleClient() ?? getAnonWriteClient();
    if (client) {
      const { data, error } = await client
        .from("branch_votes")
        .select("branch_key, branch_label, voter_hash")
        .limit(5000);
      if (error) {
        if (isMissingTableError(error)) {
          return { items: summarizeBranchVotes([], voterHash), setupRequired: true };
        }
        throw error;
      }
      return {
        items: summarizeBranchVotes(data ?? [], voterHash),
        setupRequired: false,
      };
    }
  }

  const local = await readLocalCommunity();
  return {
    items: summarizeBranchVotes(
      local.branchVotes.map((v) => ({
        branch_key: v.key,
        branch_label: v.label,
        voter_hash: v.voterHash,
      })),
      voterHash,
    ),
    setupRequired: false,
  };
}

export async function toggleBranchVote(input: {
  branchKey: string;
  branchLabel: string;
  voterHash: string;
}): Promise<{ items: BranchVoteSummary[]; setupRequired: boolean; voted: boolean }> {
  if (isSupabaseConfigured()) {
    const client = getServiceRoleClient() ?? getAnonWriteClient();
    if (client) {
      const { data: existing, error: findErr } = await client
        .from("branch_votes")
        .select("id")
        .eq("branch_key", input.branchKey)
        .eq("voter_hash", input.voterHash)
        .maybeSingle();

      if (findErr) {
        if (isMissingTableError(findErr)) {
          return { items: summarizeBranchVotes([], input.voterHash), setupRequired: true, voted: false };
        }
        throw findErr;
      }

      let voted = false;
      if (existing?.id) {
        const { error: delErr } = await client.from("branch_votes").delete().eq("id", existing.id);
        if (delErr) throw delErr;
      } else {
        const { error: insErr } = await client.from("branch_votes").insert({
          id: randomUUID(),
          branch_key: input.branchKey,
          branch_label: input.branchLabel,
          voter_hash: input.voterHash,
        });
        if (insErr) throw insErr;
        voted = true;
      }

      const fresh = await getBranchVotes(input.voterHash);
      return { ...fresh, voted };
    }
  }

  const local = await readLocalCommunity();
  const idx = local.branchVotes.findIndex(
    (v) => v.key === input.branchKey && v.voterHash === input.voterHash,
  );
  let voted = false;
  if (idx >= 0) {
    local.branchVotes.splice(idx, 1);
  } else {
    local.branchVotes.push({
      key: input.branchKey,
      label: input.branchLabel,
      voterHash: input.voterHash,
      createdAt: new Date().toISOString(),
    });
    voted = true;
  }
  await writeLocalCommunity(local);
  const fresh = await getBranchVotes(input.voterHash);
  return { ...fresh, voted };
}

function summarizeSeatTags(
  rows: { tag_key: string; voter_hash: string }[],
  voterHash: string,
): SeatTagSummary[] {
  const counts = new Map<string, { count: number; voted: boolean }>();
  for (const r of rows) {
    const cur = counts.get(r.tag_key) ?? { count: 0, voted: false };
    cur.count += 1;
    if (r.voter_hash === voterHash) cur.voted = true;
    counts.set(r.tag_key, cur);
  }
  return SEAT_TAG_OPTIONS.map((opt) => {
    const c = counts.get(opt.key);
    return {
      key: opt.key,
      label: opt.label,
      count: c?.count ?? 0,
      voted: c?.voted ?? false,
    };
  });
}

export async function getRowSeatTags(
  audCode: string,
  rowLabel: string,
  voterHash: string,
): Promise<{ tags: SeatTagSummary[]; setupRequired: boolean }> {
  if (isSupabaseConfigured()) {
    const client = getServiceRoleClient() ?? getAnonWriteClient();
    if (client) {
      const { data, error } = await client
        .from("seat_tag_votes")
        .select("tag_key, voter_hash")
        .eq("auditorium_code", audCode)
        .eq("row_label", rowLabel)
        .limit(2000);
      if (error) {
        if (isMissingTableError(error)) {
          return { tags: summarizeSeatTags([], voterHash), setupRequired: true };
        }
        throw error;
      }
      return {
        tags: summarizeSeatTags(data ?? [], voterHash),
        setupRequired: false,
      };
    }
  }

  const local = await readLocalCommunity();
  const matching = local.seatTags
    .filter((t) => t.audCode === audCode && t.rowLabel === rowLabel)
    .map((t) => ({ tag_key: t.tagKey, voter_hash: t.voterHash }));
  return {
    tags: summarizeSeatTags(matching, voterHash),
    setupRequired: false,
  };
}

export async function toggleRowSeatTag(input: {
  audCode: string;
  rowLabel: string;
  tagKey: string;
  voterHash: string;
}): Promise<{ tags: SeatTagSummary[]; setupRequired: boolean; voted: boolean }> {
  if (isSupabaseConfigured()) {
    const client = getServiceRoleClient() ?? getAnonWriteClient();
    if (client) {
      const { data: existing, error: findErr } = await client
        .from("seat_tag_votes")
        .select("id")
        .eq("auditorium_code", input.audCode)
        .eq("row_label", input.rowLabel)
        .eq("tag_key", input.tagKey)
        .eq("voter_hash", input.voterHash)
        .maybeSingle();

      if (findErr) {
        if (isMissingTableError(findErr)) {
          return { tags: summarizeSeatTags([], input.voterHash), setupRequired: true, voted: false };
        }
        throw findErr;
      }

      let voted = false;
      if (existing?.id) {
        const { error: delErr } = await client.from("seat_tag_votes").delete().eq("id", existing.id);
        if (delErr) throw delErr;
      } else {
        const { error: insErr } = await client.from("seat_tag_votes").insert({
          id: randomUUID(),
          auditorium_code: input.audCode,
          row_label: input.rowLabel,
          tag_key: input.tagKey,
          voter_hash: input.voterHash,
        });
        if (insErr) throw insErr;
        voted = true;
      }

      const fresh = await getRowSeatTags(input.audCode, input.rowLabel, input.voterHash);
      return { ...fresh, voted };
    }
  }

  const local = await readLocalCommunity();
  const idx = local.seatTags.findIndex(
    (t) =>
      t.audCode === input.audCode &&
      t.rowLabel === input.rowLabel &&
      t.tagKey === input.tagKey &&
      t.voterHash === input.voterHash,
  );
  let voted = false;
  if (idx >= 0) {
    local.seatTags.splice(idx, 1);
  } else {
    local.seatTags.push({
      audCode: input.audCode,
      rowLabel: input.rowLabel,
      tagKey: input.tagKey,
      voterHash: input.voterHash,
    });
    voted = true;
  }
  await writeLocalCommunity(local);
  const fresh = await getRowSeatTags(input.audCode, input.rowLabel, input.voterHash);
  return { ...fresh, voted };
}
