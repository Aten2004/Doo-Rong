import type { RatingKey, ZoneType } from "@/types/cinema";

export const ZONE_COLORS: Record<ZoneType, { fill: string; stroke: string }> = {
  normal: { fill: "#DC2626", stroke: "#991B1B" },
  honeymoon: { fill: "#9333EA", stroke: "#6B21A8" },
  double_sofa: { fill: "#4F46E5", stroke: "#3730A3" },
  premium: { fill: "#2563EB", stroke: "#1E40AF" },
  opera: { fill: "#E11D48", stroke: "#D4AF37" },
};

export const SELECTED_COLOR = "#FDE68A";

export const RATING_STYLE: Record<RatingKey, { bg: string; text: string; ring: string; icon: string }> = {
  golden: { bg: "bg-gold/20", text: "text-gold", ring: "ring-gold/60", icon: "★" },
  great: { bg: "bg-emerald-500/15", text: "text-emerald-300", ring: "ring-emerald-400/50", icon: "◆" },
  good: { bg: "bg-sky-500/15", text: "text-sky-300", ring: "ring-sky-400/50", icon: "●" },
  fair: { bg: "bg-zinc-500/15", text: "text-zinc-300", ring: "ring-zinc-400/40", icon: "○" },
  neck: { bg: "bg-amber-500/15", text: "text-amber-200", ring: "ring-amber-400/50", icon: "▲" },
  offaxis: { bg: "bg-amber-500/10", text: "text-amber-200", ring: "ring-amber-400/40", icon: "↗" },
};

/** Heatmap color for a 0–100 score. */
export function scoreColor(score: number): string {
  const s = Math.max(0, Math.min(100, score));
  if (s >= 85) return "#D4AF37";
  const hue = (s / 85) * 130; // red → green
  return `hsl(${hue.toFixed(0)} 70% 45%)`;
}
