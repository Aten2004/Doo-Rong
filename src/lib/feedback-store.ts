import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { unstable_cache } from "next/cache";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  AdminOverview,
  DailyVisitPoint,
  DeviceType,
  FeedbackCategory,
  FeedbackItem,
  FeedbackStatus,
  VisitRecord,
} from "@/types/feedback";
import { getAdminPasswordConfig } from "@/lib/admin-auth";
import { buildSupabaseFetch, isSupabaseConfigured } from "@/lib/supabase";

const LOCAL_STORE_PATH = path.join(process.cwd(), ".data", "local-store.json");
const MAX_LOCAL_VISITS = 5000;
const MAX_LOCAL_FEEDBACK = 1000;
// Supabase PostgREST caps single-request responses at 1,000 rows by default.
const SUPABASE_PAGE_SIZE = 1000;
const MAX_ADMIN_SCAN_ROWS = 20_000;

async function fetchPaginatedSupabaseRows<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  maxRows = MAX_ADMIN_SCAN_ROWS,
): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; offset < maxRows; offset += SUPABASE_PAGE_SIZE) {
    const to = Math.min(offset + SUPABASE_PAGE_SIZE - 1, maxRows - 1);
    const { data, error } = await fetchPage(offset, to);
    if (error) throw error;
    const batch = data ?? [];
    all.push(...batch);
    if (batch.length < SUPABASE_PAGE_SIZE) break;
  }
  return all;
}

interface LocalStoreData {
  feedback: FeedbackItem[];
  visits: VisitRecord[];
}

export function getAnonWriteClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: buildSupabaseFetch(anonKey, { timeoutMs: 5000, revalidate: false }),
    },
  });
}

export function getServiceRoleClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: buildSupabaseFetch(serviceKey, { timeoutMs: 6000, revalidate: false }),
    },
  });
}

async function readLocalStore(): Promise<LocalStoreData> {
  try {
    const raw = await fs.readFile(LOCAL_STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<LocalStoreData>;
    return {
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : [],
      visits: Array.isArray(parsed.visits) ? parsed.visits : [],
    };
  } catch {
    return { feedback: [], visits: [] };
  }
}

async function writeLocalStore(data: LocalStoreData): Promise<void> {
  await fs.mkdir(path.dirname(LOCAL_STORE_PATH), { recursive: true });
  await fs.writeFile(LOCAL_STORE_PATH, JSON.stringify(data, null, 2), "utf8");
}

/** Format ISO timestamp into YYYY-MM-DD in Asia/Bangkok (UTC+7). */
function bkkDateKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Daily rotating privacy-safe visitor hash (never stores raw IP). */
export function hashVisitor(ip: string, userAgent: string): string {
  const day = bkkDateKey(new Date());
  return createHash("sha256").update(`${day}|${ip}|${userAgent}`).digest("hex").slice(0, 16);
}

async function notifyEmailIfConfigured(item: FeedbackItem): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const to = process.env.FEEDBACK_NOTIFY_EMAIL?.trim();
  if (!apiKey || !to) return;

  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify({
        from: "DOO RONG Feedback <onboarding@resend.dev>",
        to: [to],
        subject: `[ดูโรง Feedback] ${item.category} (${item.auditoriumCode ?? "-"} ${item.seatCode ?? ""})`,
        text: [
          `หมวดหมู่: ${item.category}`,
          `โรง / ที่นั่ง: ${item.auditoriumCode ?? "-"} / ${item.seatCode ?? "-"}`,
          `คะแนน: ${item.rating ?? "-"}/5`,
          `ติดต่อกลับ: ${item.contact ?? "-"}`,
          "",
          item.message,
        ].join("\n"),
      }),
    });
  } catch (err) {
    console.warn("[doo-rong] Resend email notification failed:", err);
  }
}

export interface InsertFeedbackInput {
  category: FeedbackCategory;
  auditoriumCode: string | null;
  seatCode: string | null;
  rating: number | null;
  message: string;
  contact: string | null;
  userAgent: string | null;
}

export async function insertFeedback(input: InsertFeedbackInput): Promise<{ id: string }> {
  const now = new Date().toISOString();
  const id = randomUUID();
  const item: FeedbackItem = {
    id,
    category: input.category,
    auditoriumCode: input.auditoriumCode,
    seatCode: input.seatCode,
    rating: input.rating,
    message: input.message,
    contact: input.contact,
    userAgent: input.userAgent,
    status: "new",
    createdAt: now,
  };

  const client = getServiceRoleClient() ?? getAnonWriteClient();
  if (client) {
    const { data, error } = await client
      .from("feedback_messages")
      .insert({
        id,
        category: item.category,
        auditorium_code: item.auditoriumCode,
        seat_code: item.seatCode,
        rating: item.rating,
        message: item.message,
        contact: item.contact,
        user_agent: item.userAgent,
        status: "new",
      })
      .select("id")
      .single();
    if (error) throw error;
    void notifyEmailIfConfigured(item);
    return { id: String(data?.id ?? id) };
  }

  const store = await readLocalStore();
  store.feedback.unshift(item);
  if (store.feedback.length > MAX_LOCAL_FEEDBACK) store.feedback.length = MAX_LOCAL_FEEDBACK;
  await writeLocalStore(store);
  void notifyEmailIfConfigured(item);
  return { id };
}

export interface InsertVisitInput {
  path: string;
  auditoriumCode: string | null;
  deviceType: DeviceType;
  referrer: string | null;
  visitorHash: string;
}

export async function insertVisit(input: InsertVisitInput): Promise<void> {
  const client = getServiceRoleClient() ?? getAnonWriteClient();
  if (client) {
    const { error } = await client.from("page_visits").insert({
      path: input.path,
      auditorium_code: input.auditoriumCode,
      device_type: input.deviceType,
      referrer: input.referrer,
      visitor_hash: input.visitorHash,
    });
    if (error) throw error;
    return;
  }

  const store = await readLocalStore();
  store.visits.unshift({
    id: randomUUID(),
    path: input.path,
    auditoriumCode: input.auditoriumCode,
    deviceType: input.deviceType,
    referrer: input.referrer,
    visitorHash: input.visitorHash,
    createdAt: new Date().toISOString(),
  });
  if (store.visits.length > MAX_LOCAL_VISITS) store.visits.length = MAX_LOCAL_VISITS;
  await writeLocalStore(store);
}

function buildStats(rows: VisitRecord[], totalVisitsOverride?: number) {
  const now = new Date();
  const todayKey = bkkDateKey(now);

  // Separate landing page visits from interaction events (/event/theater, /event/3d, /event/share)
  const pageVisits = rows.filter((v) => !v.path.startsWith("/event/"));

  // Build 14-day window (oldest -> newest)
  const dayKeys: string[] = [];
  const dayMap = new Map<string, { visits: number; hashes: Set<string> }>();
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000);
    const key = bkkDateKey(d);
    dayKeys.push(key);
    dayMap.set(key, { visits: 0, hashes: new Set() });
  }
  const last7Keys = new Set(dayKeys.slice(-7));
  const todayHashes = new Set<string>();
  const hashes7d = new Set<string>();

  const deviceBreakdown: Record<DeviceType, number> = {
    mobile: 0,
    tablet: 0,
    desktop: 0,
  };
  const audCounts = new Map<string, number>();

  let todayVisits = 0;
  let visits7d = 0;

  for (const v of pageVisits) {
    const k = bkkDateKey(v.createdAt);
    const hash = v.visitorHash ?? v.id;

    if (k === todayKey) {
      todayVisits++;
      todayHashes.add(hash);
    }
    if (last7Keys.has(k)) {
      visits7d++;
      hashes7d.add(hash);
    }
    const bucket = dayMap.get(k);
    if (bucket) {
      bucket.visits++;
      bucket.hashes.add(hash);
    }

    if (v.deviceType in deviceBreakdown) {
      deviceBreakdown[v.deviceType]++;
    }
    if (v.auditoriumCode) {
      audCounts.set(v.auditoriumCode, (audCounts.get(v.auditoriumCode) ?? 0) + 1);
    }
  }

  const theaterClickCounts = new Map<string, number>();
  let mobile3dOpens = 0;
  let shareClicks = 0;
  let pwaInstalls = 0;
  let pwaOpens = 0;
  for (const ev of rows) {
    if (ev.path === "/event/theater" && ev.auditoriumCode) {
      theaterClickCounts.set(ev.auditoriumCode, (theaterClickCounts.get(ev.auditoriumCode) ?? 0) + 1);
    } else if (ev.path === "/event/3d") {
      mobile3dOpens++;
    } else if (ev.path === "/event/share") {
      shareClicks++;
    } else if (ev.path === "/event/pwa-install") {
      pwaInstalls++;
    } else if (ev.path === "/event/pwa-open") {
      pwaOpens++;
    }
  }

  const dailySeries: DailyVisitPoint[] = dayKeys.map((date) => {
    const entry = dayMap.get(date)!;
    const [, m, d] = date.split("-");
    return {
      date,
      label: `${Number(d)}/${Number(m)}`,
      visits: entry.visits,
      uniqueVisitors: entry.hashes.size,
    };
  });

  const topAuditoriums = Array.from(audCounts.entries())
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 9);

  const theaterClicks = Array.from(theaterClickCounts.entries())
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  return {
    totalVisits: totalVisitsOverride ?? pageVisits.length,
    todayVisits,
    uniqueToday: todayHashes.size,
    visits7d,
    unique7d: hashes7d.size,
    deviceBreakdown,
    topAuditoriums,
    theaterClicks,
    mobile3dOpens,
    shareClicks,
    pwaInstalls,
    pwaOpens,
    dailySeries,
    recentVisits: pageVisits.slice(0, 30),
  };
}

function countFeedback(items: FeedbackItem[]): Record<FeedbackStatus | "all", number> {
  const counts: Record<FeedbackStatus | "all", number> = {
    all: items.length,
    new: 0,
    reviewed: 0,
    resolved: 0,
  };
  for (const it of items) {
    if (it.status in counts) counts[it.status]++;
  }
  return counts;
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const { usingDefaultPassword } = getAdminPasswordConfig();

  if (isSupabaseConfigured()) {
    const adminClient = getServiceRoleClient();
    if (!adminClient) {
      return {
        storageMode: "supabase",
        missingServiceKey: true,
        usingDefaultPassword,
        stats: buildStats([], 0),
        feedback: { items: [], counts: countFeedback([]) },
      };
    }

    const since14d = new Date(Date.now() - 15 * 86_400_000).toISOString();
    const [fbRes, pageVisitsData, eventsData, totalCountRes] = await Promise.all([
      adminClient
        .from("feedback_messages")
        .select("id, category, auditorium_code, seat_code, rating, message, contact, user_agent, status, created_at")
        .order("created_at", { ascending: false })
        .limit(150),
      fetchPaginatedSupabaseRows((from, to) =>
        adminClient
          .from("page_visits")
          .select("id, path, auditorium_code, device_type, referrer, visitor_hash, created_at")
          .gte("created_at", since14d)
          .not("path", "like", "/event/%")
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to),
      ),
      fetchPaginatedSupabaseRows((from, to) =>
        adminClient
          .from("page_visits")
          .select("id, path, auditorium_code, created_at")
          .gte("created_at", since14d)
          .like("path", "/event/%")
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to),
      ),
      adminClient
        .from("page_visits")
        .select("id", { count: "exact", head: true })
        .not("path", "like", "/event/%"),
    ]);

    if (fbRes.error) throw fbRes.error;

    const feedbackItems: FeedbackItem[] = (fbRes.data ?? []).map((r) => ({
      id: String(r.id),
      category: r.category as FeedbackCategory,
      auditoriumCode: (r.auditorium_code as string | null) ?? null,
      seatCode: (r.seat_code as string | null) ?? null,
      rating: r.rating !== null && r.rating !== undefined ? Number(r.rating) : null,
      message: String(r.message),
      contact: (r.contact as string | null) ?? null,
      userAgent: (r.user_agent as string | null) ?? null,
      status: r.status as FeedbackStatus,
      createdAt: String(r.created_at),
    }));

    const pageVisitRows: VisitRecord[] = pageVisitsData.map((r) => ({
      id: String(r.id),
      path: String(r.path),
      auditoriumCode: (r.auditorium_code as string | null) ?? null,
      deviceType: (r.device_type as DeviceType) ?? "desktop",
      referrer: (r.referrer as string | null) ?? null,
      visitorHash: (r.visitor_hash as string | null) ?? null,
      createdAt: String(r.created_at),
    }));

    const eventRows: VisitRecord[] = eventsData.map((r) => ({
      id: String(r.id),
      path: String(r.path),
      auditoriumCode: (r.auditorium_code as string | null) ?? null,
      deviceType: "desktop",
      referrer: null,
      visitorHash: null,
      createdAt: String(r.created_at),
    }));

    return {
      storageMode: "supabase",
      missingServiceKey: false,
      usingDefaultPassword,
      stats: buildStats([...pageVisitRows, ...eventRows], totalCountRes.count ?? pageVisitRows.length),
      feedback: { items: feedbackItems, counts: countFeedback(feedbackItems) },
    };
  }

  // Local dev JSON fallback
  const local = await readLocalStore();
  return {
    storageMode: "local",
    missingServiceKey: false,
    usingDefaultPassword,
    stats: buildStats(local.visits),
    feedback: { items: local.feedback, counts: countFeedback(local.feedback) },
  };
}

export async function updateFeedbackStatus(id: string, status: FeedbackStatus): Promise<void> {
  if (isSupabaseConfigured()) {
    const adminClient = getServiceRoleClient();
    if (!adminClient) throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing");
    const { error } = await adminClient
      .from("feedback_messages")
      .update({ status })
      .eq("id", id);
    if (error) throw error;
    return;
  }

  const local = await readLocalStore();
  const target = local.feedback.find((f) => f.id === id);
  if (target) {
    target.status = status;
    await writeLocalStore(local);
  }
}

export async function deleteFeedback(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const adminClient = getServiceRoleClient();
    if (!adminClient) throw new Error("SUPABASE_SERVICE_ROLE_KEY is missing");
    const { error } = await adminClient.from("feedback_messages").delete().eq("id", id);
    if (error) throw error;
    return;
  }

  const local = await readLocalStore();
  local.feedback = local.feedback.filter((f) => f.id !== id);
  await writeLocalStore(local);
}

const getCachedSupabaseVisitCount = unstable_cache(
  async (): Promise<number> => {
    const client = getServiceRoleClient() ?? getAnonWriteClient();
    if (!client) return 0;
    try {
      const { count, error } = await client
        .from("page_visits")
        .select("id", { count: "exact", head: true })
        .not("path", "like", "/event/%");
      if (error) return 0;
      return count ?? 0;
    } catch {
      return 0;
    }
  },
  ["public-total-visits-v1"],
  { revalidate: 300 },
);

/** Privacy-safe cumulative visitor count for the public status modal (cached 5 min). */
export async function getPublicTotalVisits(): Promise<number> {
  if (isSupabaseConfigured()) {
    return getCachedSupabaseVisitCount();
  }
  const local = await readLocalStore();
  return local.visits.filter((v) => !v.path.startsWith("/event/")).length;
}
