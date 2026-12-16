"use client";

import type { Seat, Telemetry } from "@/types/cinema";
import { IconCompare, IconX } from "@/components/ui/Icons";

interface Props {
  seatA: Seat;
  telA: Telemetry;
  seatB: Seat;
  telB: Telemetry;
  onSwap: () => void;
  onClose: () => void;
  className?: string;
}

export default function SeatCompareBar({
  seatA,
  telA,
  seatB,
  telB,
  onSwap,
  onClose,
  className,
}: Props) {
  const sameSeat = seatA.code === seatB.code;

  if (sameSeat) {
    return (
      <div
        className={`flex items-center justify-between gap-2 border-b border-sky-500/35 bg-sky-950/35 px-3 py-1.5 text-[11px] text-sky-100 ${className ?? ""}`}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-sky-500 font-mono text-[10px] font-bold text-white">
            A
          </span>
          <span className="truncate">
            ล็อกที่นั่ง <strong className="font-mono text-sky-300">{seatA.code}</strong> แล้ว — แตะที่นั่งอื่นบนผังเพื่อเทียบ (B)
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded px-1.5 py-0.5 text-zinc-400 hover:bg-panel hover:text-zinc-100"
          aria-label="ปิดโหมดเทียบที่นั่ง"
        >
          <IconX className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className={`border-b border-metal bg-obsidian/90 px-3 py-2 text-[11px] ${className ?? ""}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-medium text-zinc-200">
          <IconCompare className="h-3.5 w-3.5 text-gold" />
          <span>เปรียบเทียบ 2 ที่นั่ง</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSwap}
            className="chip px-2 py-0.5 text-[10px] text-sky-300 hover:border-sky-400"
            title="สลับที่นั่งหลักในกล้อง 3D"
          >
            สลับดู A ↔ B
          </button>
          <button
            type="button"
            onClick={onClose}
            className="chip px-2 py-0.5 text-[10px]"
            aria-label="ปิดโหมดเทียบที่นั่ง"
          >
            ปิด
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {/* Seat A */}
        <div className="rounded-lg border border-sky-500/40 bg-sky-950/25 px-2.5 py-1.5">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-sky-500 font-mono text-[10px] font-bold text-white">
                A
              </span>
              <span className="tabular font-mono text-xs font-bold text-zinc-100">
                {seatA.code}
              </span>
            </div>
            <span className="truncate text-[10px] text-sky-200">{telA.rating.labelTh}</span>
          </div>
          <div className="tabular mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-zinc-300">
            <span>ระยะ {telA.distanceM.toFixed(1)} ม.</span>
            <span>เงย {telA.verticalAngleDeg.toFixed(1)}°</span>
            <span>เสียง {telA.audio.score}%</span>
          </div>
        </div>

        {/* Seat B (Currently in 3D view) */}
        <div className="rounded-lg border border-gold/45 bg-gold/10 px-2.5 py-1.5">
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-gold font-mono text-[10px] font-bold text-obsidian">
                B
              </span>
              <span className="tabular font-mono text-xs font-bold text-gold">
                {seatB.code}
              </span>
            </div>
            <span className="truncate text-[10px] text-zinc-200">{telB.rating.labelTh}</span>
          </div>
          <div className="tabular mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-zinc-300">
            <span>ระยะ {telB.distanceM.toFixed(1)} ม.</span>
            <span>เงย {telB.verticalAngleDeg.toFixed(1)}°</span>
            <span>เสียง {telB.audio.score}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
