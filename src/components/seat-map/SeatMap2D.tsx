"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import type { Auditorium, RoomGeometry, Seat, Telemetry } from "@/types/cinema";
import { SELECTED_COLOR, ZONE_COLORS, scoreColor } from "@/lib/theme";
import { IconMaximize, IconMinus, IconPlus } from "@/components/ui/Icons";

interface Props {
  aud: Auditorium;
  room: RoomGeometry;
  seats: Seat[];
  selectedCode: string | null;
  onSelect: (seat: Seat) => void;
  scores?: Map<string, Telemetry> | null;
  heatmap?: boolean;
  highlightedCodes?: Set<string> | null;
  compareCode?: string | null;
  className?: string;
}

const S = 34; // px per meter
const MARGIN = 34; // room for row labels
const SCREEN_GAP = 74; // compressed visual gap between screen & row A

interface View { s: number; x: number; y: number }

function SeatMap2D({
  aud,
  room,
  seats,
  selectedCode,
  onSelect,
  scores,
  heatmap,
  highlightedCodes,
  compareCode,
  className,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ s: 1, x: 0, y: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const pinchDist = useRef<number | null>(null);

  // ── Map projection ──────────────────────────────────────────────────────
  const firstZ = room.rows[0]?.zFront ?? 0;
  const lastRow = room.rows[room.rows.length - 1];
  const lastZ = lastRow ? lastRow.zFront + lastRow.depthM : 10;
  const screenY = 26;
  const rowsTop = screenY + SCREEN_GAP;
  const width = room.widthM * S + MARGIN * 2;
  const height = rowsTop + (lastZ - firstZ) * S + 46;
  const px = useCallback((x: number) => MARGIN + (x + room.widthM / 2) * S, [room.widthM]);
  const py = useCallback((z: number) => rowsTop + (z - firstZ) * S, [rowsTop, firstZ]);

  // Reset view when the auditorium changes
  useEffect(() => setView({ s: 1, x: 0, y: 0 }), [aud.id]);

  // ── Wheel zoom (non-passive) ────────────────────────────────────────────
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const p = { x: e.clientX - r.left, y: e.clientY - r.top };
      setView((v) => zoomAt(v, p, Math.exp(-e.deltaY * 0.0015)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) moved.current = 0;
    pinchDist.current = null;
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    if (pointers.current.size === 1) {
      const dx = cur.x - prev.x, dy = cur.y - prev.y;
      moved.current += Math.abs(dx) + Math.abs(dy);
      if (moved.current > 6) setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (pointers.current.size === 2) {
      pointers.current.set(e.pointerId, cur);
      const [a, b] = Array.from(pointers.current.values());
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const r = containerRef.current!.getBoundingClientRect();
      const mid = { x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
      if (pinchDist.current) {
        const f = d / pinchDist.current;
        setView((v) => zoomAt(v, mid, f));
      }
      pinchDist.current = d;
      moved.current += 20;
      return;
    }
    pointers.current.set(e.pointerId, cur);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    pinchDist.current = null;
  };

  const handleSeatClick = useCallback(
    (seat: Seat) => {
      if (moved.current > 8) return;
      onSelect(seat);
    },
    [onSelect],
  );

  // ── Static decorations (memoised) ───────────────────────────────────────
  const decor = useMemo(() => {
    const W = aud.screenWidthM;
    const xl = px(-W / 2), xr = px(W / 2);
    const bow = aud.screenCurveRadiusM ? Math.min(16, (W * W) / (8 * aud.screenCurveRadiusM) * S * 2.2) : 0;
    const steps: ReactElement[] = [];
    const leds: ReactElement[] = [];
    const crossAisles: ReactElement[] = [];
    room.aisles.forEach(([a, b], ai) => {
      const inner = ai > 0 && ai < room.aisles.length - 1;
      const x1 = inner ? px(a) : ai === 0 ? px(b) - 1.0 * S : px(a);
      const x2 = inner ? px(b) : ai === 0 ? px(b) : px(a) + 1.0 * S;
      room.rows.forEach((r) => {
        const y = py(r.zFront);
        steps.push(<line key={`s${ai}-${r.index}`} x1={x1 + 2} x2={x2 - 2} y1={y} y2={y} stroke="#2E3546" strokeWidth={1.4} />);
        steps.push(<line key={`h${ai}-${r.index}`} x1={x1 + 2} x2={x2 - 2} y1={y + (r.depthM * S) / 2} y2={y + (r.depthM * S) / 2} stroke="#232938" strokeWidth={1} />);
      });
      if (inner) {
        leds.push(
          <line key={`led${ai}a`} x1={x1 + 1} x2={x1 + 1} y1={py(firstZ)} y2={py(lastZ)} stroke="#F59E0B" strokeOpacity={0.35} strokeWidth={1} strokeDasharray="2 6" />,
          <line key={`led${ai}b`} x1={x2 - 1} x2={x2 - 1} y1={py(firstZ)} y2={py(lastZ)} stroke="#F59E0B" strokeOpacity={0.35} strokeWidth={1} strokeDasharray="2 6" />,
        );
      }
    });
    room.rows.forEach((r) => {
      if (r.gapBeforeM < 1.0) return;
      const yTop = py(r.zFront - r.gapBeforeM) + 2;
      const bandH = Math.max(8, r.gapBeforeM * S - 4);
      crossAisles.push(
        <g key={`ca-${r.index}`}>
          <rect
            x={MARGIN + 10}
            y={yTop}
            width={room.widthM * S - 20}
            height={bandH}
            rx={4}
            fill="#161B26"
            stroke="#242A38"
            strokeDasharray="4 4"
            opacity={0.75}
          />
          <text
            x={width / 2}
            y={yTop + bandH / 2 + 3}
            textAnchor="middle"
            fontSize={8.5}
            fontWeight={500}
            fill="#94A3B8"
            letterSpacing={1.5}
          >
            ทางเดินกลาง · CROSS AISLE
          </text>
        </g>,
      );
    });
    return (
      <g>
        <defs>
          <linearGradient id="screenGlow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#CBD5E1" stopOpacity="0.28" />
            <stop offset="1" stopColor="#CBD5E1" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* room outline */}
        <rect x={MARGIN} y={screenY - 14} width={room.widthM * S} height={height - screenY - 4} rx={14} fill="#10131A" stroke="#242A38" />
        {/* screen + glow */}
        <path d={`M${xl},${screenY + bow} Q${(xl + xr) / 2},${screenY - bow} ${xr},${screenY + bow} L${xr - 40},${rowsTop - 6} L${xl + 40},${rowsTop - 6} Z`} fill="url(#screenGlow)" />
        <path d={`M${xl},${screenY + bow} Q${(xl + xr) / 2},${screenY - bow} ${xr},${screenY + bow}`} fill="none" stroke="#E2E8F0" strokeWidth={4} strokeLinecap="round" />
        <text x={(xl + xr) / 2} y={screenY + 22} textAnchor="middle" fontSize={11} fontWeight={500} fill="#CBD5E1" letterSpacing={3}>
          SCREEN · จอภาพ {aud.screenWidthM}×{aud.screenHeightM} ม.
        </text>
        <text x={(xl + xr) / 2} y={rowsTop - 14} textAnchor="middle" fontSize={9.5} fill="#94A3B8">
          ระยะถึงแถว {room.rows[0]?.label ?? "หน้า"} ≈ {aud.distanceToFirstRowM} ม.
        </text>
        {crossAisles}
        {steps}
        {leds}
        {/* exits */}
        <ExitSign x={MARGIN + 6} y={rowsTop - 22} />
        <ExitSign x={MARGIN + room.widthM * S - 36} y={rowsTop - 22} />
        <ExitSign x={MARGIN + 6} y={height - 30} />
        <ExitSign x={MARGIN + room.widthM * S - 36} y={height - 30} />
        {/* row labels */}
        {room.rows.map((r) => {
          const y = py(r.zSeat) + 4;
          return (
            <g key={r.label} fontSize={11} fontWeight={600} fill="#94A3B8">
              <text x={MARGIN / 2} y={y} textAnchor="middle">{r.label}</text>
              <text x={width - MARGIN / 2} y={y} textAnchor="middle">{r.label}</text>
            </g>
          );
        })}
        <text x={width / 2} y={height - 12} textAnchor="middle" fontSize={9} fill="#64748B" letterSpacing={2}>
          PROJECTION BOOTH · ห้องฉาย
        </text>
      </g>
    );
  }, [aud, room, px, py, firstZ, lastZ, height, rowsTop, width]);

  return (
    <div className={`relative overflow-hidden ${className ?? ""}`}>
      <div
        ref={containerRef}
        className="h-full w-full touch-none select-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        <div
          className="flex h-full w-full items-start justify-center p-2"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})`, transformOrigin: "0 0" }}
        >
          <svg viewBox={`0 0 ${width} ${height}`} className="h-full max-h-full w-full max-w-full" preserveAspectRatio="xMidYMin meet">
            {decor}
            {seats.map((seat) => {
              const isSelected = seat.code === selectedCode;
              const isCompareA = Boolean(compareCode && seat.code === compareCode && !isSelected);
              const compareTag: "A" | "B" | null =
                compareCode && isSelected && compareCode !== selectedCode
                  ? "B"
                  : compareCode && seat.code === compareCode
                    ? "A"
                    : null;
              const hasFilter = Boolean(highlightedCodes);
              const isMatched = hasFilter ? highlightedCodes!.has(seat.code) : false;
              return (
                <SeatShape
                  key={seat.code}
                  seat={seat}
                  x={px(seat.position[0])}
                  y={py(seat.position[2])}
                  selected={isSelected}
                  highlighted={hasFilter && isMatched}
                  dimmed={hasFilter && !isMatched && !isSelected && !isCompareA}
                  compareTag={compareTag}
                  heatColor={heatmap && scores ? scoreColor(scores.get(seat.code)?.overallScore ?? 0) : null}
                  zoneLabel={aud.seatLayout.zones?.[seat.zone]?.labelTh ?? seat.zone}
                  onClick={handleSeatClick}
                />
              );
            })}
          </svg>
        </div>
      </div>
      {/* zoom controls (vertically centered on right so they never overlap top/bottom EXIT signs) */}
      <div className="absolute right-2.5 top-1/2 flex -translate-y-1/2 flex-col items-center gap-1">
        <button
          type="button"
          aria-label="ขยายผังที่นั่ง"
          title="ขยาย (+)"
          className="btn-ghost h-9 w-9 p-0"
          onClick={() => setView((v) => zoomAt(v, center(containerRef.current), 1.3))}
        >
          <IconPlus className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="ย่อผังที่นั่ง"
          title="ย่อ (−)"
          className="btn-ghost h-9 w-9 p-0"
          onClick={() => setView((v) => zoomAt(v, center(containerRef.current), 1 / 1.3))}
        >
          <IconMinus className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="รีเซ็ตมุมมองผัง"
          title="พอดีจอ"
          disabled={view.s === 1 && view.x === 0 && view.y === 0}
          className="btn-ghost h-9 w-9 p-0"
          onClick={() => setView({ s: 1, x: 0, y: 0 })}
        >
          <IconMaximize className="h-3.5 w-3.5" />
        </button>
        {Math.abs(view.s - 1) > 0.05 && (
          <span className="tabular rounded-md border border-metal bg-charcoal/90 px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
            {view.s.toFixed(1)}×
          </span>
        )}
      </div>
    </div>
  );
}

function center(el: HTMLElement | null) {
  if (!el) return { x: 0, y: 0 };
  return { x: el.clientWidth / 2, y: el.clientHeight / 2 };
}

function zoomAt(v: View, p: { x: number; y: number }, f: number): View {
  const s = Math.min(4, Math.max(0.6, v.s * f));
  const k = s / v.s;
  return { s, x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k };
}

function ExitSign({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x} y={y} width={30} height={13} rx={2} fill="#059669" />
      <text x={x + 15} y={y + 10} textAnchor="middle" fontSize={8} fontWeight={700} fill="#ECFDF5">EXIT</text>
    </g>
  );
}

interface SeatShapeProps {
  seat: Seat;
  x: number;
  y: number;
  selected: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  compareTag?: "A" | "B" | null;
  heatColor: string | null;
  zoneLabel: string;
  onClick: (s: Seat) => void;
}

const SeatShape = memo(function SeatShape({
  seat,
  x,
  y,
  selected,
  highlighted = false,
  dimmed = false,
  compareTag = null,
  heatColor,
  zoneLabel,
  onClick,
}: SeatShapeProps) {
  const w = seat.widthM * S;
  let left = x - w * 0.42;
  let right = x + w * 0.42;
  if (seat.pairSide === 0) right = x + w / 2;
  if (seat.pairSide === 1) left = x - w / 2;
  const h =
    (seat.zone === "opera"
      ? 0.72
      : seat.zone === "double_sofa"
        ? 0.68
        : seat.zone === "honeymoon" || seat.zone === "premium"
          ? 0.56
          : 0.52) * S;
  const top = y - h / 2;
  const zone = ZONE_COLORS[seat.zone];
  const fill = selected ? SELECTED_COLOR : heatColor ?? zone.fill;
  const rx = seat.zone === "opera" || seat.zone === "double_sofa" ? 6 : 4;
  return (
    <g
      onClick={() => onClick(seat)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick(seat);
        }
      }}
      tabIndex={0}
      style={dimmed ? { opacity: 0.25 } : undefined}
      className="cursor-pointer transition-[filter,opacity] duration-150 hover:brightness-125 focus-visible:outline-none"
      role="button"
      aria-label={`ที่นั่ง ${seat.code} (${zoneLabel})`}
      aria-pressed={selected}
    >
      <title>{`${seat.code} · ${zoneLabel}`}</title>
      {selected && (
        <rect x={left - 4} y={top - 4} width={right - left + 8} height={h + 8} rx={rx + 3} fill="none" stroke="#D4AF37" strokeWidth={2}>
          <animate attributeName="stroke-opacity" values="1;0.35;1" dur="1.6s" repeatCount="indefinite" />
        </rect>
      )}
      {compareTag === "A" && !selected && (
        <rect x={left - 4} y={top - 4} width={right - left + 8} height={h + 8} rx={rx + 3} fill="none" stroke="#38BDF8" strokeWidth={2} />
      )}
      {highlighted && !selected && compareTag !== "A" && (
        <rect x={left - 2.5} y={top - 2.5} width={right - left + 5} height={h + 5} rx={rx + 2} fill="none" stroke="#34D399" strokeOpacity={0.85} strokeWidth={1.5} />
      )}
      <rect
        x={left}
        y={top}
        width={right - left}
        height={h}
        rx={rx}
        fill={fill}
        stroke={selected ? "#FFF7D6" : zone.stroke}
        strokeWidth={selected || seat.zone === "opera" ? 1.5 : 1}
        opacity={heatColor && !selected ? 0.95 : 1}
      />
      {seat.zone === "opera" && !selected && (
        <rect x={left + 2} y={top + 1.5} width={right - left - 4} height={2} rx={1} fill="#FDE68A" opacity={0.6} />
      )}
      {seat.zone === "double_sofa" && !selected && (
        <rect x={left + 2} y={top + 2} width={right - left - 4} height={2} rx={1} fill="#A5B4FC" opacity={0.45} />
      )}
      {/* backrest strip (back of seat faces the projection booth) */}
      <rect x={left + 2} y={top + h - 4} width={right - left - 4} height={3} rx={1.5} fill="#000" opacity={0.28} />
      <text
        x={x}
        y={top + h / 2 + 2.5}
        textAnchor="middle"
        fontSize={seat.zone === "opera" ? 9 : 7.5}
        fontWeight={600}
        fill={selected ? "#3B2F05" : "#fff"}
        opacity={0.92}
        pointerEvents="none"
      >
        {seat.number}
      </text>
      {compareTag && (
        <g pointerEvents="none">
          <rect
            x={left - 5}
            y={top - 7}
            width={11}
            height={10}
            rx={3}
            fill={compareTag === "A" ? "#0284C7" : "#D4AF37"}
          />
          <text
            x={left + 0.5}
            y={top + 0.5}
            textAnchor="middle"
            fontSize={7}
            fontWeight={700}
            fill={compareTag === "A" ? "#fff" : "#1C1400"}
          >
            {compareTag}
          </text>
        </g>
      )}
    </g>
  );
});

export default memo(SeatMap2D);
