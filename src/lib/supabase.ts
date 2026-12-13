// Server-side module (used by Server Components & route handlers only).
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  Auditorium,
  BranchWithAuditoriums,
  CinemaCatalog,
  ModelConfig,
  SeatLayout,
} from "@/types/cinema";
import { SEED_CATALOG } from "@/lib/seed-rangsit";

/** Layout data changes rarely → cache for 1 hour (ISR + Data Cache). */
export const LAYOUT_REVALIDATE_SECONDS = 3600;
const SUPABASE_TIMEOUT_MS = 5000;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim(),
  );
}

export function isOpaqueSupabaseKey(key: string): boolean {
  return key.startsWith("sb_secret_") || key.startsWith("sb_publishable_");
}

export function buildSupabaseFetch(
  apiKey: string,
  opts: { timeoutMs?: number; revalidate: number | false },
): typeof fetch {
  const timeoutMs = opts.timeoutMs ?? SUPABASE_TIMEOUT_MS;
  return (input, init) => {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal
      ? AbortSignal.any([init.signal, timeoutSignal])
      : timeoutSignal;

    const headers = new Headers(init?.headers);
    // New Supabase opaque keys (sb_secret_* / sb_publishable_*) are not JWTs;
    // omit Authorization: Bearer <key> so PostgREST doesn't reject it as an invalid JWT.
    if (isOpaqueSupabaseKey(apiKey) && headers.get("authorization") === `Bearer ${apiKey}`) {
      headers.delete("authorization");
    }

    return fetch(input, {
      ...init,
      headers,
      signal,
      ...(opts.revalidate === false
        ? { cache: "no-store" as const }
        : { next: { revalidate: opts.revalidate, tags: ["cinema-layouts"] } }),
    });
  };
}

/**
 * Supabase client whose requests go through Next.js' Data Cache with a 1-hour
 * revalidate window and a 5s abort timeout so concurrent traffic never exhausts
 * Free Tier connections or stalls serverless workers.
 */
function getCachedClient(revalidate: number | false = LAYOUT_REVALIDATE_SECONDS): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  return createClient(
    url,
    anonKey,
    {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: buildSupabaseFetch(anonKey, { timeoutMs: SUPABASE_TIMEOUT_MS, revalidate }) },
    },
  );
}

/** Uncached client for explicit health / keep-alive pings. */
export function getUncachedClient() {
  return getCachedClient(false);
}

/* ── DB row → domain mappers ─────────────────────────────────────────────── */
type Row = Record<string, unknown>;
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function mapAuditorium(r: Row): Auditorium {
  return {
    id: String(r.id),
    branchId: String(r.branch_id),
    code: String(r.code),
    displayName: String(r.display_name),
    screenType: r.screen_type === "giant" ? "giant" : "standard",
    screenWidthM: Number(r.screen_width_m),
    screenHeightM: Number(r.screen_height_m),
    screenCurveRadiusM: num(r.screen_curve_radius_m),
    distanceToFirstRowM: Number(r.distance_to_first_row_m),
    rowPitchM: Number(r.row_pitch_m),
    riserHeightM: Number(r.riser_height_m),
    glbModelUrl: (r.glb_model_url as string | null) ?? null,
    modelConfig: (r.model_config_json as ModelConfig | null) ?? null,
    seatLayout: r.seat_layout_json as SeatLayout,
  };
}

/** Single nested PostgREST query (1 round-trip, explicit column projection). */
async function loadFromSupabase(client: SupabaseClient): Promise<CinemaCatalog> {
  const { data: chains, error } = await client
    .from("cinema_chains")
    .select(
      `
      id, slug, display_name, placeholder_note,
      branches (
        id, chain_id, slug, display_name, location_area, placeholder_note, is_active,
        auditoriums (
          id, branch_id, code, display_name, screen_type,
          screen_width_m, screen_height_m, screen_curve_radius_m,
          distance_to_first_row_m, row_pitch_m, riser_height_m,
          glb_model_url, model_config_json, seat_layout_json, sort_order
        )
      )
    `,
    )
    .order("created_at")
    .limit(1);

  if (error) throw error;
  const chain = chains?.[0] as Row | undefined;
  if (!chain) throw new Error("No cinema_chains rows");

  const rawBranches = (chain.branches as Row[] | null) ?? [];
  const mapped: BranchWithAuditoriums[] = rawBranches
    .filter((b) => b.is_active !== false)
    .sort((a, c) => String(a.display_name).localeCompare(String(c.display_name)))
    .map((b) => ({
      id: String(b.id),
      chainId: String(b.chain_id),
      slug: String(b.slug),
      displayName: String(b.display_name),
      locationArea: (b.location_area as string) ?? null,
      placeholderNote: (b.placeholder_note as string) ?? null,
      isActive: Boolean(b.is_active),
      auditoriums: ((b.auditoriums as Row[]) ?? [])
        .sort((a, c) => Number(a.sort_order ?? 0) - Number(c.sort_order ?? 0))
        .map(mapAuditorium),
    }));

  if (!mapped.some((b) => b.auditoriums.length)) throw new Error("No auditoriums");

  return {
    source: "supabase",
    chain: {
      id: String(chain.id),
      slug: String(chain.slug),
      displayName: String(chain.display_name),
      placeholderNote: (chain.placeholder_note as string) ?? null,
    },
    branches: mapped,
  };
}

/** Cross-request Next.js Data Cache (only caches successful Supabase reads). */
const loadCachedCatalogFromSupabase = unstable_cache(
  async () => {
    const client = getCachedClient();
    if (!client) throw new Error("Supabase not configured");
    return loadFromSupabase(client);
  },
  ["cinema-catalog-v2"],
  { revalidate: LAYOUT_REVALIDATE_SECONDS, tags: ["cinema-layouts"] },
);

/**
 * Load the cinema catalog. Falls back to the local Rangsit seed when Supabase
 * env vars are missing or the request fails/times out, so `npm run dev` works
 * with zero setup and transient errors are never cached.
 */
export const getCinemaCatalog = cache(async (): Promise<CinemaCatalog> => {
  if (!isSupabaseConfigured()) return SEED_CATALOG;
  try {
    return await loadCachedCatalogFromSupabase();
  } catch (err) {
    console.warn("[doo-rong] Supabase load failed — using local seed data.", err);
    return SEED_CATALOG;
  }
});
