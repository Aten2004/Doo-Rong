import { NextResponse, type NextRequest } from "next/server";
import { getUncachedClient, isSupabaseConfigured } from "@/lib/supabase";

/**
 * Lightweight health check + rate-limited Supabase keep-alive.
 *
 * - Default `GET /api/health`: pure in-process liveness check (ZERO DB queries),
 *   safe for high-frequency uptime monitors and load tests.
 * - Explicit keep-alive `GET /api/health?db=1` (or Vercel Cron with CRON_SECRET):
 *   runs a fast 1-row DB ping with a 60s per-instance cooldown so floods cannot
 *   exhaust Supabase Free Tier connections.
 */
export const dynamic = "force-dynamic";
export const revalidate = 0;

const DB_PING_COOLDOWN_MS = 60_000;
const DB_PING_TIMEOUT_MS = 4000;

interface CachedPing {
  at: number;
  ok: boolean;
  latencyMs: number;
  message?: string;
}

let lastPing: CachedPing | null = null;

function authorized(req: NextRequest): boolean {
  const key = process.env.HEALTH_CHECK_KEY;
  const cron = process.env.CRON_SECRET;
  if (!key && !cron) return true;
  if (key && req.nextUrl.searchParams.get("key") === key) return true;
  if (cron && req.headers.get("authorization") === `Bearer ${cron}`) return true;
  return false;
}

function wantsDbPing(req: NextRequest): boolean {
  if (req.nextUrl.searchParams.get("db") === "1") return true;
  const cron = process.env.CRON_SECRET;
  if (cron && req.headers.get("authorization") === `Bearer ${cron}`) return true;
  return false;
}

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

export async function GET(req: NextRequest) {
  const base = { service: "doo-rong", time: new Date().toISOString() };

  // Pure liveness by default: never touches Supabase during load tests / probes
  if (!wantsDbPing(req)) {
    return NextResponse.json(
      {
        ...base,
        status: "ok",
        database: isSupabaseConfigured() ? "not_checked" : "not_configured (seed fallback)",
      },
      { headers: NO_STORE_HEADERS },
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ...base, status: "ok", database: "not_configured (seed fallback)" },
      { headers: NO_STORE_HEADERS },
    );
  }

  if (!authorized(req)) {
    return NextResponse.json(
      { ...base, status: "ok", database: "skipped (unauthorized)" },
      { headers: NO_STORE_HEADERS },
    );
  }

  // Cooldown throttle: at most 1 DB ping per 60s per serverless instance
  const now = Date.now();
  if (lastPing && now - lastPing.at < DB_PING_COOLDOWN_MS) {
    return NextResponse.json(
      {
        ...base,
        status: lastPing.ok ? "ok" : "degraded",
        database: lastPing.ok ? "ok (cached)" : "error (cached)",
        latencyMs: lastPing.latencyMs,
        ...(lastPing.message ? { message: lastPing.message } : {}),
      },
      { status: lastPing.ok ? 200 : 503, headers: NO_STORE_HEADERS },
    );
  }

  const started = Date.now();
  const client = getUncachedClient()!;
  try {
    const { error } = await client
      .from("cinema_chains")
      .select("id")
      .limit(1)
      .abortSignal(AbortSignal.timeout(DB_PING_TIMEOUT_MS));

    const latencyMs = Date.now() - started;
    if (error) {
      lastPing = { at: now, ok: false, latencyMs, message: error.message };
      return NextResponse.json(
        { ...base, status: "degraded", database: "error", message: error.message, latencyMs },
        { status: 503, headers: NO_STORE_HEADERS },
      );
    }

    lastPing = { at: now, ok: true, latencyMs };
    return NextResponse.json(
      { ...base, status: "ok", database: "ok", latencyMs },
      { headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    const latencyMs = Date.now() - started;
    const message = err instanceof Error ? err.message : "DB ping failed";
    lastPing = { at: now, ok: false, latencyMs, message };
    return NextResponse.json(
      { ...base, status: "degraded", database: "error", message, latencyMs },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
