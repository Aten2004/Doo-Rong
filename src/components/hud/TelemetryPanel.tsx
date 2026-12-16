"use client";

import { useState, type ReactNode } from "react";
import type { Auditorium, Seat, Telemetry } from "@/types/cinema";
import { MAX_OFF_AXIS_DEG, SMPTE_MAX_VERTICAL_DEG } from "@/lib/acoustics-optics";
import {
  isKidsAuditorium,
  resolveSoundSystem,
  soundSystemLabel,
} from "@/lib/theater-geometry";
import { RATING_STYLE } from "@/lib/theme";
import {
  IconAlertTriangle,
  IconCheck,
  IconChevronDown,
  RatingIcon,
} from "@/components/ui/Icons";

interface Props {
  seat: Seat;
  aud: Auditorium;
  telemetry: Telemetry;
  compact?: boolean;
  defaultExpanded?: boolean;
  footerSlot?: ReactNode;
  className?: string;
}

export default function TelemetryPanel({
  seat,
  aud,
  telemetry,
  compact,
  defaultExpanded = true,
  footerSlot,
  className,
}: Props) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const zoneInfo = aud.seatLayout.zones?.[seat.zone];
  const rStyle = RATING_STYLE[telemetry.rating.key];
  const soundInfo = soundSystemLabel(resolveSoundSystem(aud));
  const isKids = isKidsAuditorium(aud);
  const neckWarn = telemetry.rating.key === "neck";
  const offAxisWarn = Math.abs(telemetry.horizontalAngleDeg) > MAX_OFF_AXIS_DEG;
  const horizDir =
    Math.abs(telemetry.horizontalAngleDeg) < 2
      ? "กลางจอ"
      : telemetry.horizontalAngleDeg > 0
        ? "ด้านขวา"
        : "ด้านซ้าย";

  const filteredWarnings = telemetry.warnings.filter(
    (w) => !(telemetry.obstruction && w.startsWith("ศีรษะแถวหน้าบังจอ")),
  );

  return (
    <div className={`panel ${compact ? "p-2.5" : "px-3 py-2.5"} ${className ?? ""}`}>
      {/* Header Row: Seat + Zone + Inline Quick Telemetry (when collapsed) + Rating + Expand */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="tabular inline-flex items-center rounded-lg border border-gold/50 bg-gold/15 px-2.5 py-0.5 font-mono text-sm font-bold text-gold">
            {seat.code}
          </span>
          <div className="text-xs leading-tight">
            <div className="font-medium text-zinc-100">{zoneInfo?.labelTh ?? seat.zone}</div>
            {zoneInfo && (
              <div className="text-[11px] text-zinc-400">
                {zoneInfo.labelEn}
              </div>
            )}
          </div>
        </div>

        {/* Inline compact strip when collapsed on desktop */}
        {!expanded && !compact && (
          <div className="tabular hidden items-center gap-2 rounded-lg border border-metal/80 bg-obsidian/70 px-2.5 py-1 text-[11px] xl:flex">
            <span className="text-zinc-300">
              <span className="text-zinc-400">ระยะ</span>{" "}
              <strong className="font-mono text-zinc-100">{telemetry.distanceM.toFixed(1)} ม.</strong>
            </span>
            <span className="h-3 w-px bg-metal" />
            <span className={neckWarn ? "text-amber-200" : "text-zinc-300"}>
              <span className={neckWarn ? "text-amber-200/80" : "text-zinc-400"}>เงย</span>{" "}
              <strong className="font-mono">{telemetry.verticalAngleDeg.toFixed(1)}°</strong>
            </span>
            <span className="h-3 w-px bg-metal" />
            <span className={offAxisWarn ? "text-amber-200" : "text-zinc-300"}>
              <span className={offAxisWarn ? "text-amber-200/80" : "text-zinc-400"}>เอียง</span>{" "}
              <strong className="font-mono">{Math.abs(telemetry.horizontalAngleDeg).toFixed(1)}°</strong>
            </span>
            <span className="h-3 w-px bg-metal" />
            <span className="text-zinc-300">
              <span className="text-zinc-400">เสียง</span>{" "}
              <strong className="font-mono text-gold">{telemetry.audio.score}%</strong>
            </span>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${rStyle.bg} ${rStyle.text} ${rStyle.ring}`}
          >
            <RatingIcon ratingKey={telemetry.rating.key} className="h-3.5 w-3.5" />
            <span>{telemetry.rating.labelTh}</span>
            {!compact && (
              <span className="hidden text-[10px] opacity-80 2xl:inline">
                · {telemetry.rating.labelEn}
              </span>
            )}
          </span>
          <span className="tabular rounded-lg border border-metal bg-panel px-2 py-0.5 font-mono text-xs font-semibold text-zinc-100">
            {telemetry.overallScore}/100
          </span>
          {!compact && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              aria-label={expanded ? "ย่อข้อมูลมุมมอง" : "ดูรายละเอียดมุมมอง"}
              className="btn-ghost px-2 py-1 text-[11px] text-zinc-300"
            >
              <span>{expanded ? "ย่อ" : "รายละเอียด"}</span>
              <IconChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  expanded ? "rotate-180" : ""
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {/* Detailed 4-Metric Grid */}
      {(expanded || compact) && (
        <div className={`mt-2.5 grid gap-2 ${compact ? "grid-cols-2" : "grid-cols-4"}`}>
          {/* 1. Distance */}
          <div className="rounded-lg border border-metal/80 bg-obsidian/70 px-2.5 py-1.5">
            <div className="hud-label">ระยะห่างจอ</div>
            <div className="tabular mt-0.5 font-mono text-sm font-semibold text-zinc-100">
              {telemetry.distanceM.toFixed(1)}{" "}
              <span className="text-[11px] font-normal text-zinc-400">ม.</span>
            </div>
            <div className="tabular text-[10px] text-zinc-400">
              FOV แนวนอน {telemetry.fovHorizontalDeg}°
            </div>
          </div>

          {/* 2. Vertical / Neck Tilt */}
          <div
            className={`rounded-lg border px-2.5 py-1.5 ${
              neckWarn ? "border-amber-500/40 bg-amber-500/10" : "border-metal/80 bg-obsidian/70"
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className={`text-[10px] font-medium uppercase tracking-wider ${
                  neckWarn ? "text-amber-200/85" : "text-zinc-400"
                }`}
              >
                มุมเงยคอ
              </span>
              {neckWarn && (
                <span className="text-[10px] font-medium text-amber-200/90">
                  ใกล้จอ
                </span>
              )}
            </div>
            <div
              className={`tabular mt-0.5 font-mono text-sm font-semibold ${
                neckWarn ? "text-amber-200" : "text-zinc-100"
              }`}
            >
              {telemetry.verticalAngleDeg.toFixed(1)}°
            </div>
            <div
              className={`tabular text-[10px] ${
                neckWarn ? "text-amber-200/80" : "text-zinc-400"
              }`}
            >
              ขอบบน {telemetry.topAngleDeg.toFixed(0)}° (เกณฑ์มาตรฐาน ≤ {SMPTE_MAX_VERTICAL_DEG}°)
            </div>
          </div>

          {/* 3. Horizontal Off-Axis */}
          <div
            className={`rounded-lg border px-2.5 py-1.5 ${
              offAxisWarn
                ? "border-amber-500/40 bg-amber-500/10"
                : "border-metal/80 bg-obsidian/70"
            }`}
          >
            <div
              className={`text-[10px] font-medium uppercase tracking-wider ${
                offAxisWarn ? "text-amber-200/85" : "text-zinc-400"
              }`}
            >
              มุมด้านข้าง
            </div>
            <div
              className={`tabular mt-0.5 font-mono text-sm font-semibold ${
                offAxisWarn ? "text-amber-200" : "text-zinc-100"
              }`}
            >
              {Math.abs(telemetry.horizontalAngleDeg).toFixed(1)}°
            </div>
            <div
              className={`text-[10px] ${offAxisWarn ? "text-amber-200/80" : "text-zinc-400"}`}
            >
              {horizDir}
            </div>
          </div>

          {/* 4. Audio Sweet Spot */}
          <div className="rounded-lg border border-metal/80 bg-obsidian/70 px-2.5 py-1.5">
            <div className="hud-label flex items-center justify-between">
              <span>{soundInfo.short}</span>
              <span className="tabular font-mono text-[11px] font-semibold text-gold">
                {telemetry.audio.score}%
              </span>
            </div>
            <div className="tabular mt-1 flex items-center gap-1.5 text-[10px] text-zinc-200">
              <span className="font-mono">L {telemetry.audio.leftPct}%</span>
              <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-metal">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-gold transition-all duration-200"
                  style={{ width: `${telemetry.audio.leftPct}%` }}
                />
              </div>
              <span className="font-mono">R {telemetry.audio.rightPct}%</span>
            </div>
            <div className="tabular mt-0.5 text-[10px] text-zinc-400">
              F {telemetry.audio.frontPct}% · S {telemetry.audio.surroundPct}%
              {telemetry.audio.heightPct > 0 ? ` · H ${telemetry.audio.heightPct}%` : ""}
            </div>
          </div>
        </div>
      )}

      {/* Obstruction, Kids Mode & Warnings */}
      {(telemetry.obstruction || isKids || filteredWarnings.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {isKids && (
            <span className="inline-flex items-center rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-200">
              โหมด Kids · แสง +30% · เสียง -20%
            </span>
          )}
          {telemetry.obstruction && (
            <span
              className={`tabular inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                telemetry.obstruction.blockedPct > 0
                  ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                  : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
              }`}
            >
              {telemetry.obstruction.blockedPct > 0 ? (
                <>
                  <IconAlertTriangle className="h-3 w-3 shrink-0" />
                  <span>ศีรษะแถวหน้าบังจอ {telemetry.obstruction.blockedPct}%</span>
                </>
              ) : (
                <>
                  <IconCheck className="h-3 w-3 shrink-0" />
                  <span>
                    ไม่ถูกบังจอ · C-value {telemetry.obstruction.cValueM.toFixed(2)} ม.
                  </span>
                </>
              )}
            </span>
          )}
          {filteredWarnings.map((w, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-200"
            >
              <span>{w}</span>
            </span>
          ))}
        </div>
      )}

      {(expanded || compact) && footerSlot && <div className="mt-2 border-t border-metal/60 pt-2">{footerSlot}</div>}
    </div>
  );
}
