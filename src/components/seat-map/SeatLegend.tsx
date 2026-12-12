"use client";

import type { SeatLayout, ZoneType } from "@/types/cinema";
import { SELECTED_COLOR, ZONE_COLORS, scoreColor } from "@/lib/theme";
import { IconStar } from "@/components/ui/Icons";

interface Props {
  layout: SeatLayout;
  heatmap: boolean;
  compact?: boolean;
}

export default function SeatLegend({ layout, heatmap, compact }: Props) {
  const zonesInUse = Array.from(new Set(layout.rows.map((r) => r.zone))) as ZoneType[];

  if (heatmap) {
    return (
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-300">
        <span className="hud-label">คะแนนมุมมองและเสียง</span>
        <div className="flex items-center gap-1.5">
          <span className="text-zinc-400">ต่ำ</span>
          <div
            className="h-2 w-28 rounded-full border border-metal"
            style={{
              background: `linear-gradient(90deg, ${scoreColor(0)}, ${scoreColor(40)}, ${scoreColor(70)}, ${scoreColor(84)}, ${scoreColor(100)})`,
            }}
          />
          <span className="inline-flex items-center gap-1 font-medium text-gold">
            <IconStar className="h-3 w-3" />
            <span>Sweet Spot</span>
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-wrap items-center ${
        compact ? "gap-x-3 gap-y-1.5" : "gap-x-4 gap-y-2"
      } text-[11px] text-zinc-200`}
    >
      {zonesInUse.map((z) => {
        const info = layout.zones?.[z];
        const isWide = z === "double_sofa" || z === "opera";
        return (
          <div key={z} className="flex items-center gap-1.5">
            <span
              className={`inline-block h-3 rounded-[3px] ${isWide ? "w-5" : "w-3"} ${
                z === "opera" ? "ring-1 ring-gold" : ""
              }`}
              style={{ background: ZONE_COLORS[z].fill }}
            />
            <span>{info?.labelTh ?? z}</span>
          </div>
        );
      })}
      <div className="flex items-center gap-1.5">
        <span
          className="inline-block h-3 w-3 rounded-[3px] ring-1 ring-gold"
          style={{ background: SELECTED_COLOR }}
        />
        <span>ที่เลือก</span>
      </div>
      <div className="flex items-center gap-1.5">
        <span className="inline-block rounded-[2px] bg-emerald-600 px-1 text-[8px] font-bold leading-3 text-white">
          EXIT
        </span>
        <span>ทางออก</span>
      </div>
    </div>
  );
}
