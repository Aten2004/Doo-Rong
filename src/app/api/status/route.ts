import { NextResponse } from "next/server";
import { SITE } from "@/config/site";
import { getPublicTotalVisits } from "@/lib/feedback-store";
import { getCinemaCatalog, isSupabaseConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const [catalog, totalVisits] = await Promise.all([
    getCinemaCatalog(),
    getPublicTotalVisits(),
  ]);

  const totalBranches = catalog.branches.length;
  const totalAuditoriums = catalog.branches.reduce((acc, b) => acc + b.auditoriums.length, 0);

  return NextResponse.json(
    {
      status: "operational" as const,
      version: SITE.version,
      revisionNote: SITE.revisionNote,
      time: new Date().toISOString(),
      storageMode: isSupabaseConfigured() ? "supabase" : "local",
      totalBranches,
      totalAuditoriums,
      totalVisits,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
      },
    },
  );
}
