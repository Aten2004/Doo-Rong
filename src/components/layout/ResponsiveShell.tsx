"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  Auditorium,
  CinemaCatalog,
  FrontRowMode,
  Seat,
  SimulatorSettings,
} from "@/types/cinema";
import { FEATURES, SITE, VIEWER_HEIGHT_PRESETS } from "@/config/site";
import {
  computeTelemetry,
  findFrontSeat,
  scoreAllSeats,
} from "@/lib/acoustics-optics";
import {
  buildRoom,
  buildSeats,
  buildSpeakers,
} from "@/lib/theater-geometry";
import { RATING_STYLE } from "@/lib/theme";
import SeatLegend from "@/components/seat-map/SeatLegend";
import SeatMap2D from "@/components/seat-map/SeatMap2D";
import SimulatorControls from "@/components/hud/SimulatorControls";
import TelemetryPanel from "@/components/hud/TelemetryPanel";
import FeedbackModal from "@/components/feedback/FeedbackModal";
import {
  IconArrowDown,
  IconArrowLeft,
  IconArrowUp,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconCrosshair,
  IconCube3D,
  IconEye,
  IconEyeOff,
  IconFlame,
  IconMessageSquare,
  IconSliders,
  IconSpeaker,
  IconStar,
  RatingIcon,
} from "@/components/ui/Icons";

const CinemaCanvas = dynamic(
  () => import("@/components/viewport-3d/CinemaCanvas"),
  {
    ssr: false,
    loading: () => <CanvasSkeleton />,
  },
);

function CanvasSkeleton() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-obsidian px-6 text-zinc-400">
      <div className="w-full max-w-sm space-y-5 text-center">
        {/* Stylized curved screen skeleton */}
        <div className="mx-auto h-24 w-64 animate-pulse rounded-t-[40px] rounded-b-lg border border-metal bg-gradient-to-b from-panel to-obsidian" />
        {/* Stylized seat rows */}
        <div className="mx-auto flex w-48 flex-col items-center gap-1.5 opacity-60">
          <div className="h-2 w-36 animate-pulse rounded bg-metal" />
          <div className="h-2 w-44 animate-pulse rounded bg-metal" />
          <div className="h-2 w-48 animate-pulse rounded bg-metal" />
        </div>
        <div className="flex items-center justify-center gap-2.5 pt-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/doo-rong-logo.png"
            alt="DOO RONG (ดูโรง)"
            width={28}
            height={28}
            className="h-7 w-7 rounded-lg object-cover"
          />
          <span className="text-xs font-medium tracking-wide text-zinc-300">
            กำลังเตรียมโรงภาพยนตร์ 3D...
          </span>
        </div>
      </div>
    </div>
  );
}

function useIsDesktop(): boolean | null {
  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return isDesktop;
}

const DEFAULT_SETTINGS: SimulatorSettings = {
  viewerHeightCm: 165,
  frontRowMode: "average",
  frontPersonHeightCm: 170,
  aspect: "2.39",
  screenMode: "movie",
  showSpeakers: false,
  fovDeg: 68,
};

const theaterGeometryCache = new WeakMap<
  Auditorium,
  {
    room: ReturnType<typeof buildRoom>;
    seats: ReturnType<typeof buildSeats>;
    speakers: ReturnType<typeof buildSpeakers>;
  }
>();

function getDerivedTheater(aud: Auditorium) {
  const hit = theaterGeometryCache.get(aud);
  if (hit) return hit;
  const room = buildRoom(aud);
  const seats = buildSeats(aud, room);
  const speakers = buildSpeakers(aud, room);
  const derived = { room, seats, speakers };
  theaterGeometryCache.set(aud, derived);
  return derived;
}

interface Props {
  catalog: CinemaCatalog;
}

export default function ResponsiveShell({ catalog }: Props) {
  const isDesktop = useIsDesktop();
  const [branchIdx, setBranchIdx] = useState(0);
  const branch = catalog.branches[branchIdx] ?? catalog.branches[0];
  const [audId, setAudId] = useState<string>(branch.auditoriums[0].id);

  const aud: Auditorium = useMemo(
    () => branch.auditoriums.find((a) => a.id === audId) ?? branch.auditoriums[0],
    [branch, audId],
  );

  const [settings, setSettings] = useState<SimulatorSettings>(DEFAULT_SETTINGS);
  const [heatmap, setHeatmap] = useState(false);
  const [mobile3DOpen, setMobile3DOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [showHud, setShowHud] = useState(true);
  const [showControlsDrawer, setShowControlsDrawer] = useState(false);
  const [headTurned, setHeadTurned] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [glbStatus, setGlbStatus] = useState<"loading" | "ready" | "error" | null>(null);
  const theaterBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Derived room, seats, speakers (cached per Auditorium instance)
  const { room, seats, speakers } = useMemo(() => getDerivedTheater(aud), [aud]);
  const allScores = useMemo(
    () => scoreAllSeats(aud, room, speakers, seats, settings.viewerHeightCm),
    [aud, room, speakers, seats, settings.viewerHeightCm],
  );

  const bestSeat = useMemo(() => {
    let best = seats[0];
    let bestScore = -1;
    for (const s of seats) {
      const sc = allScores.get(s.code)?.overallScore ?? 0;
      if (sc > bestScore) {
        bestScore = sc;
        best = s;
      }
    }
    return best;
  }, [seats, allScores]);

  const [selectedCode, setSelectedCode] = useState<string>(bestSeat.code);

  // Auto-scroll active theater pill into view
  useEffect(() => {
    theaterBtnRefs.current[aud.id]?.scrollIntoView({
      behavior: "smooth",
      inline: "nearest",
      block: "nearest",
    });
  }, [aud.id]);

  // When switching auditorium or branch, jump to its Golden Sweet Spot
  const switchAuditorium = useCallback(
    (nextAudId: string) => {
      setAudId(nextAudId);
      setGlbStatus(null);
      const nextAud = branch.auditoriums.find((a) => a.id === nextAudId);
      if (nextAud) {
        const { room: nr, seats: ns, speakers: nsp } = getDerivedTheater(nextAud);
        const sc = scoreAllSeats(nextAud, nr, nsp, ns, settings.viewerHeightCm);
        let top = ns[0];
        let max = -1;
        for (const s of ns) {
          const val = sc.get(s.code)?.overallScore ?? 0;
          if (val > max) {
            max = val;
            top = s;
          }
        }
        setSelectedCode(top.code);
      }
    },
    [branch.auditoriums, settings.viewerHeightCm],
  );

  const selectedSeat = useMemo(
    () => seats.find((s) => s.code === selectedCode) ?? bestSeat,
    [seats, selectedCode, bestSeat],
  );

  const frontSeat = useMemo(
    () => findFrontSeat(seats, selectedSeat),
    [seats, selectedSeat],
  );

  const frontRowSeats = useMemo(
    () =>
      selectedSeat.rowIndex === 0
        ? []
        : seats.filter((s) => s.rowIndex === selectedSeat.rowIndex - 1),
    [seats, selectedSeat.rowIndex],
  );

  const telemetry = useMemo(
    () =>
      computeTelemetry({
        aud,
        room,
        speakers,
        seat: selectedSeat,
        viewerHeightCm: settings.viewerHeightCm,
        frontSeat,
        frontPersonCm:
          settings.frontRowMode === "empty" ? null : settings.frontPersonHeightCm,
      }),
    [
      aud,
      room,
      speakers,
      selectedSeat,
      settings.viewerHeightCm,
      frontSeat,
      settings.frontRowMode,
      settings.frontPersonHeightCm,
    ],
  );

  const patchSettings = useCallback((patch: Partial<SimulatorSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const triggerResetView = useCallback(() => {
    setResetSignal((n) => n + 1);
  }, []);

  // Seat & row stepping + boundary states
  const rowSeats = useMemo(
    () => seats.filter((s) => s.rowIndex === selectedSeat.rowIndex),
    [seats, selectedSeat.rowIndex],
  );
  const idxInRow = rowSeats.findIndex((s) => s.code === selectedSeat.code);
  const canPrevSeat = idxInRow > 0;
  const canNextSeat = idxInRow >= 0 && idxInRow < rowSeats.length - 1;
  const canRowUp = selectedSeat.rowIndex > 0;
  const canRowDown = selectedSeat.rowIndex < room.rows.length - 1;

  const moveSeat = useCallback(
    (delta: -1 | 1) => {
      const next = rowSeats[idxInRow + delta];
      if (next) setSelectedCode(next.code);
    },
    [rowSeats, idxInRow],
  );

  const moveRow = useCallback(
    (delta: -1 | 1) => {
      const targetRow = selectedSeat.rowIndex + delta;
      const candidates = seats.filter((s) => s.rowIndex === targetRow);
      if (!candidates.length) return;
      let closest = candidates[0];
      for (const c of candidates) {
        if (
          Math.abs(c.position[0] - selectedSeat.position[0]) <
          Math.abs(closest.position[0] - selectedSeat.position[0])
        ) {
          closest = c;
        }
      }
      setSelectedCode(closest.code);
    },
    [seats, selectedSeat.rowIndex, selectedSeat.position],
  );

  // Record 1 lightweight visit ping per browser session for /admin analytics
  useEffect(() => {
    try {
      if (sessionStorage.getItem("doorong_visited")) return;
      sessionStorage.setItem("doorong_visited", "1");
    } catch {
      // ignore storage errors
    }
    const w = window.innerWidth;
    const deviceType = w < 768 ? "mobile" : w < 1024 ? "tablet" : "desktop";
    const payload = JSON.stringify({
      path: "/",
      auditoriumCode: aud.code,
      deviceType,
      referrer: document.referrer || null,
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/track", new Blob([payload], { type: "application/json" }));
    } else {
      void fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard shortcuts (Escape closes mobile modal; Arrows step seats; R resets view)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobile3DOpen) {
        setMobile3DOpen(false);
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        moveSeat(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        moveSeat(1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        moveRow(-1);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        moveRow(1);
      } else if (e.key === "r" || e.key === "R") {
        triggerResetView();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [moveSeat, moveRow, triggerResetView, mobile3DOpen]);

  const ratingStyle = RATING_STYLE[telemetry.rating.key];
  const zoneLabel = aud.seatLayout.zones?.[selectedSeat.zone]?.labelTh ?? selectedSeat.zone;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-obsidian text-zinc-100">
      {/* ── Top App Bar + 9-Theater Scrollable Strip ───────────────────────── */}
      <header className="flex shrink-0 flex-col border-b border-metal bg-charcoal/95">
        <div className="flex items-center justify-between gap-2 px-3 py-2 lg:px-5">
          <div className="min-w-0">
            <div className="text-base font-bold tracking-wide text-gold">
              {SITE.nameTh}
            </div>
            <div className="truncate text-[11px] text-zinc-400">
              {catalog.chain.displayName} ·{" "}
              {catalog.branches.length > 1 ? (
                <select
                  aria-label="เลือกสาขา"
                  value={branchIdx}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    setBranchIdx(idx);
                    const firstAud = catalog.branches[idx]?.auditoriums[0];
                    if (firstAud) switchAuditorium(firstAud.id);
                  }}
                  className="rounded border border-metal bg-panel px-1.5 py-0.5 text-[11px] text-zinc-200"
                >
                  {catalog.branches.map((b, i) => (
                    <option key={b.id} value={i}>
                      {b.displayName}
                    </option>
                  ))}
                </select>
              ) : (
                <span>{branch.displayName}</span>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCode(bestSeat.code)}
              className={`chip tabular ${
                selectedSeat.code === bestSeat.code
                  ? "chip-active"
                  : "border-gold/45 text-gold hover:bg-gold/15"
              }`}
              title={`ข้ามไปยังที่นั่งแนะนำอัตโนมัติของโรงนี้ (${bestSeat.code})`}
            >
              <IconStar className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">ที่นั่งแนะนำ</span>
              <span>({bestSeat.code})</span>
            </button>

            <button
              type="button"
              onClick={() => setHeatmap((v) => !v)}
              aria-pressed={heatmap}
              className={`chip ${heatmap ? "chip-active" : ""}`}
              title="สลับแผนที่ความร้อนคะแนนมุมมองและเสียง"
            >
              <IconFlame className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Heatmap คะแนน</span>
              <span className="sm:hidden">คะแนน</span>
            </button>

            <button
              type="button"
              onClick={() => setFeedbackOpen(true)}
              className="chip"
              title="ส่งข้อเสนอแนะหรือแจ้งปัญหาให้ผู้พัฒนา"
            >
              <IconMessageSquare className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">ฟีดแบค</span>
            </button>

            <span className="hidden rounded-full border border-metal bg-obsidian px-2 py-0.5 text-[10px] text-zinc-400 xl:inline-flex">
              {catalog.source === "supabase" ? "Live DB" : "Seed Template"}
            </span>
          </div>
        </div>

        {/* Single-row horizontally scrollable 9-auditorium selector */}
        <nav
          aria-label="เลือกโรงภาพยนตร์"
          className="flex items-center gap-1.5 overflow-x-auto border-t border-metal/70 bg-obsidian/55 px-3 py-1.5 scrollbar-thin lg:px-5"
        >
          {branch.auditoriums.map((a) => {
            const active = a.id === aud.id;
            const shortLabel =
              a.code === "IMAX"
                ? "Laser"
                : a.code === "GLS"
                  ? "Giant"
                  : a.code === "T09"
                    ? "โรง 09 · Kids"
                    : a.displayName
                        .replace(/\s*\(Ref:[^)]*\)/i, "")
                        .replace(/^Theater\s*/i, "โรง ");
            return (
              <button
                key={a.id}
                ref={(el) => {
                  theaterBtnRefs.current[a.id] = el;
                }}
                type="button"
                aria-pressed={active}
                onClick={() => switchAuditorium(a.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition duration-150 ${
                  active
                    ? "border-gold bg-gold/15 text-gold"
                    : "border-metal bg-panel/80 text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"
                }`}
              >
                <span className="tabular font-mono text-[11px] font-bold">{a.code}</span>
                <span className="text-[11px] opacity-90">{shortLabel}</span>
                {a.screenType === "giant" && (
                  <span className="rounded bg-sky-500/20 px-1 py-0.5 text-[9px] font-semibold leading-none text-sky-300">
                    GIANT
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* ── Main Content: Desktop Split-Screen vs Mobile 2-Step ─────────────── */}
      <main className="flex min-h-0 flex-1 overflow-hidden">
        {/* DESKTOP LEFT PANEL (60%): Live 3D POV + Floating HUD */}
        <section className="relative hidden min-h-0 w-[60%] flex-col bg-obsidian lg:flex">
          {isDesktop === true ? (
            <CinemaCanvas
              aud={aud}
              room={room}
              seats={seats}
              speakers={speakers}
              selectedSeat={selectedSeat}
              frontSeat={frontSeat}
              frontRowSeats={frontRowSeats}
              settings={settings}
              resetSignal={resetSignal}
              onGlbStatus={setGlbStatus}
              onHeadTurnChange={setHeadTurned}
            />
          ) : (
            <CanvasSkeleton />
          )}

          {/* Top Floating Telemetry HUD (compact strip by default to keep screen clear) */}
          <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-col items-stretch gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowHud((v) => !v)}
                  aria-expanded={showHud}
                  className="btn-ghost px-2.5 py-1 text-xs"
                >
                  {showHud ? (
                    <IconEyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <IconEye className="h-3.5 w-3.5" />
                  )}
                  <span>{showHud ? "ซ่อน HUD" : "แสดง HUD ข้อมูลมุมมอง"}</span>
                </button>
                {aud.glbModelUrl && (
                  <span className="rounded-md border border-metal bg-charcoal/90 px-2 py-1 text-[10px] text-zinc-300">
                    GLB: {glbStatus ?? "loading"}
                  </span>
                )}
              </div>
              <div className="pointer-events-auto hidden items-center gap-1.5 rounded-full border border-metal/80 bg-charcoal/85 px-3 py-1 text-[11px] text-zinc-300 backdrop-blur xl:flex">
                <span>ลูกศรเปลี่ยนที่นั่ง</span>
                <span className="text-zinc-600">·</span>
                <span>กด R รีเซ็ตมุมมอง</span>
              </div>
            </div>

            {showHud && (
              <div className="pointer-events-auto">
                <TelemetryPanel
                  seat={selectedSeat}
                  aud={aud}
                  telemetry={telemetry}
                  defaultExpanded={false}
                />
              </div>
            )}
          </div>

          {/* Bottom Floating Controls & Seat Stepper */}
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex flex-col gap-2">
            {showControlsDrawer && (
              <div className="pointer-events-auto">
                <SimulatorControls
                  settings={settings}
                  onChange={patchSettings}
                  onResetView={triggerResetView}
                  headTurned={headTurned}
                />
              </div>
            )}

            <div className="pointer-events-auto panel flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5">
              {/* Quick Seat Stepper */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!canPrevSeat}
                  onClick={() => moveSeat(-1)}
                  className="btn-ghost px-2 py-1 text-xs"
                  title="ที่นั่งซ้าย (←)"
                  aria-label="ที่นั่งซ้าย"
                >
                  <IconChevronLeft className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">ซ้าย</span>
                </button>
                <span className="tabular px-1.5 font-mono text-xs font-bold text-gold">
                  {selectedSeat.code}
                </span>
                <button
                  type="button"
                  disabled={!canNextSeat}
                  onClick={() => moveSeat(1)}
                  className="btn-ghost px-2 py-1 text-xs"
                  title="ที่นั่งขวา (→)"
                  aria-label="ที่นั่งขวา"
                >
                  <span className="hidden xl:inline">ขวา</span>
                  <IconChevronRight className="h-3.5 w-3.5" />
                </button>
                <span className="mx-0.5 h-4 w-px bg-metal" />
                <button
                  type="button"
                  disabled={!canRowUp}
                  onClick={() => moveRow(-1)}
                  className="btn-ghost px-2 py-1 text-xs"
                  title="แถวใกล้จอขึ้น (↑)"
                >
                  <IconArrowUp className="h-3 w-3" />
                  <span>ใกล้จอ</span>
                </button>
                <button
                  type="button"
                  disabled={!canRowDown}
                  onClick={() => moveRow(1)}
                  className="btn-ghost px-2 py-1 text-xs"
                  title="แถวถอยหลัง (↓)"
                >
                  <IconArrowDown className="h-3 w-3" />
                  <span>ถอยหลัง</span>
                </button>
              </div>

              {/* Quick Viewer & Obstruction Presets + Advanced Toggle */}
              <div className="flex flex-wrap items-center gap-1.5">
                {!showControlsDrawer && (
                  <>
                    <div className="hidden items-center gap-1 2xl:flex">
                      <span className="hud-label mr-0.5">สูง</span>
                      {VIEWER_HEIGHT_PRESETS.map((p) => (
                        <button
                          key={p.cm}
                          type="button"
                          onClick={() => patchSettings({ viewerHeightCm: p.cm })}
                          className={`chip tabular px-2 py-0.5 text-[11px] ${
                            settings.viewerHeightCm === p.cm ? "chip-active" : ""
                          }`}
                        >
                          {p.cm}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="hud-label mr-0.5 hidden xl:inline">แถวหน้า</span>
                      {(
                        [
                          ["empty", "ว่าง", 0],
                          ["average", "170", 170],
                          ["tall", "180", 180],
                        ] as [FrontRowMode, string, number][]
                      ).map(([m, label, cm]) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            patchSettings({ frontRowMode: m, frontPersonHeightCm: cm })
                          }
                          className={`chip tabular px-2 py-0.5 text-[11px] ${
                            settings.frontRowMode === m ? "chip-active" : ""
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        patchSettings({
                          aspect: settings.aspect === "2.39" ? "1.85" : "2.39",
                        })
                      }
                      className="chip tabular px-2 py-0.5 text-[11px]"
                      title="สลับอัตราส่วนจอ 2.39:1 / 1.85:1"
                    >
                      {settings.aspect}:1
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        patchSettings({ showSpeakers: !settings.showSpeakers })
                      }
                      className={`chip px-2 py-0.5 text-[11px] ${
                        settings.showSpeakers ? "chip-active" : ""
                      }`}
                    >
                      <IconSpeaker className="h-3 w-3" />
                      <span>Atmos</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={triggerResetView}
                  className={`btn-ghost py-1 text-xs ${
                    headTurned ? "border-gold bg-gold/10 text-gold" : ""
                  }`}
                  title="รีเซ็ตมุมมองกลางจอ (R)"
                >
                  <IconCrosshair className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">รีเซ็ตมุมมอง</span>
                </button>

                <button
                  type="button"
                  aria-expanded={showControlsDrawer}
                  onClick={() => setShowControlsDrawer((v) => !v)}
                  className={`btn-ghost px-2.5 py-1 text-xs ${
                    showControlsDrawer ? "border-gold/70 text-gold" : ""
                  }`}
                >
                  <IconSliders className="h-3.5 w-3.5" />
                  <span>{showControlsDrawer ? "ย่อ" : "ตั้งค่า"}</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* DESKTOP RIGHT PANEL (40%) & MOBILE DEFAULT VIEW (100%): 2D Seat Map */}
        <section className="flex min-h-0 w-full flex-col border-metal bg-charcoal/50 lg:w-[40%] lg:border-l">
          {/* Theater Spec Strip */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-metal px-3 py-1.5 text-xs text-zinc-300">
            <div className="truncate font-medium text-zinc-100">{aud.displayName}</div>
            <div className="tabular flex shrink-0 items-center gap-2 text-[11px] text-zinc-400">
              <span>
                จอ {aud.screenWidthM}×{aud.screenHeightM} ม.
              </span>
              <span className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">
                ยกพื้น {Math.round(aud.riserHeightM * 100)} ซม./แถว
              </span>
              <span>·</span>
              <span>{seats.length} ที่นั่ง</span>
              <span className="hidden rounded border border-metal/80 bg-panel px-1.5 py-0.5 text-[10px] text-zinc-300 sm:inline">
                {aud.glbModelUrl ? "GLB" : "Procedural 3D"}
              </span>
            </div>
          </div>

          {/* 2D Seat Map */}
          <div className="relative min-h-0 flex-1 bg-obsidian/70">
            <SeatMap2D
              aud={aud}
              room={room}
              seats={seats}
              selectedCode={selectedSeat.code}
              onSelect={(s) => setSelectedCode(s.code)}
              scores={allScores}
              heatmap={heatmap}
              className="h-full w-full"
            />
          </div>

          {/* Legend + Desktop Seat Summary */}
          <div className="shrink-0 space-y-2 border-t border-metal bg-charcoal/95 px-3 py-2">
            <SeatLegend layout={aud.seatLayout} heatmap={heatmap} compact />

            {/* Desktop selected seat summary card */}
            <div className="hidden items-center justify-between gap-2 rounded-lg border border-metal bg-obsidian/80 px-3 py-2 lg:flex">
              <div className="flex items-center gap-2.5">
                <span className="tabular rounded-md border border-gold/40 bg-gold/15 px-2 py-0.5 font-mono text-sm font-bold text-gold">
                  {selectedSeat.code}
                </span>
                <div className="text-xs">
                  <div className="font-medium text-zinc-100">{zoneLabel}</div>
                  <div className="tabular text-[11px] text-zinc-400">
                    ระยะ {telemetry.distanceM.toFixed(1)} ม. · เงยคอ{" "}
                    {telemetry.verticalAngleDeg.toFixed(1)}° · เสียง{" "}
                    {telemetry.audio.score}%
                  </div>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${ratingStyle.bg} ${ratingStyle.text} ${ratingStyle.ring}`}
              >
                <RatingIcon ratingKey={telemetry.rating.key} className="h-3 w-3" />
                <span>{telemetry.rating.labelTh}</span>
              </span>
            </div>

            {/* Future community reviews slot (hidden unless ENABLE_COMMUNITY_REVIEWS=true) */}
            {FEATURES.communityReviews && (
              <div className="rounded-lg border border-metal bg-obsidian/70 p-2 text-xs text-zinc-400">
                รีวิวจากผู้ชมจริงสำหรับที่นั่ง {selectedSeat.code} (เร็วๆ นี้)
              </div>
            )}
          </div>

          {/* MOBILE STICKY BOTTOM BAR + CTA TO OPEN 3D POV */}
          <div className="shrink-0 border-t border-metal bg-charcoal px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="tabular rounded-lg border border-gold/50 bg-gold/15 px-2.5 py-0.5 font-mono text-sm font-bold text-gold">
                  {selectedSeat.code}
                </span>
                <div className="text-xs leading-tight">
                  <div className="font-medium text-zinc-100">{zoneLabel}</div>
                  <div className="tabular text-[11px] text-zinc-400">
                    ระยะ {telemetry.distanceM.toFixed(1)} ม. · เงย{" "}
                    {telemetry.verticalAngleDeg.toFixed(1)}° · เสียง{" "}
                    {telemetry.audio.score}%
                  </div>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${ratingStyle.bg} ${ratingStyle.text} ${ratingStyle.ring}`}
              >
                <RatingIcon ratingKey={telemetry.rating.key} className="h-3 w-3" />
                <span>{telemetry.rating.labelTh}</span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => setMobile3DOpen(true)}
              className="btn-gold min-h-[48px] w-full text-sm"
            >
              <IconCube3D className="h-4 w-4" />
              <span>ดูมุมมอง 3D จากที่นั่งนี้ (Preview 3D POV)</span>
            </button>
          </div>
        </section>
      </main>

      {/* ── MOBILE FULL-SCREEN 3D PREVIEW MODAL (< 1024px) ───────────────────── */}
      {isDesktop === false && mobile3DOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`มุมมอง 3D จากที่นั่ง ${selectedSeat.code}`}
          className="fixed inset-0 z-50 flex flex-col bg-obsidian"
        >
          {/* Top Modal Header */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-metal bg-charcoal/95 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
            <button
              type="button"
              onClick={() => setMobile3DOpen(false)}
              className="btn-ghost min-h-[36px] px-2.5 py-1.5 text-xs font-medium"
            >
              <IconArrowLeft className="h-3.5 w-3.5" />
              <span>กลับไปผัง 2D</span>
            </button>

            <div className="flex items-center gap-1.5">
              <span className="tabular rounded-md border border-gold/50 bg-gold/15 px-2 py-0.5 font-mono text-xs font-bold text-gold">
                {selectedSeat.code}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${ratingStyle.bg} ${ratingStyle.text} ${ratingStyle.ring}`}
              >
                <RatingIcon ratingKey={telemetry.rating.key} className="h-3 w-3" />
                <span>{telemetry.rating.labelTh}</span>
              </span>
            </div>

            <button
              type="button"
              aria-expanded={showHud}
              onClick={() => setShowHud((v) => !v)}
              className={`chip ${showHud ? "chip-active" : ""}`}
            >
              {showHud ? (
                <IconEyeOff className="h-3 w-3" />
              ) : (
                <IconEye className="h-3 w-3" />
              )}
              <span>มุมมอง</span>
            </button>
          </div>

          {/* 3D Viewport Area */}
          <div className="relative min-h-0 flex-1">
            <CinemaCanvas
              aud={aud}
              room={room}
              seats={seats}
              speakers={speakers}
              selectedSeat={selectedSeat}
              frontSeat={frontSeat}
              frontRowSeats={frontRowSeats}
              settings={settings}
              resetSignal={resetSignal}
              onGlbStatus={setGlbStatus}
              onHeadTurnChange={setHeadTurned}
            />

            {/* Collapsible Telemetry Overlay */}
            {showHud && (
              <div className="pointer-events-none absolute inset-x-2 top-2 z-10">
                <div className="pointer-events-auto">
                  <TelemetryPanel
                    seat={selectedSeat}
                    aud={aud}
                    telemetry={telemetry}
                    compact
                  />
                </div>
              </div>
            )}

            {/* Floating Row / Seat Switcher + Reset View */}
            <div className="pointer-events-none absolute inset-x-2 bottom-2 z-10 flex items-end justify-between gap-2">
              <div className="pointer-events-auto panel flex items-center gap-1 p-1">
                <button
                  type="button"
                  disabled={!canPrevSeat}
                  onClick={() => moveSeat(-1)}
                  className="btn-ghost min-h-[36px] px-2.5 py-1.5 text-xs"
                  aria-label="ที่นั่งก่อนหน้า"
                >
                  <IconChevronLeft className="h-3.5 w-3.5" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={!canRowUp}
                  onClick={() => moveRow(-1)}
                  className="btn-ghost min-h-[36px] px-2 py-1.5 text-xs"
                  aria-label="แถวใกล้จอ"
                >
                  <IconArrowUp className="h-3 w-3" />
                  <span>ใกล้จอ</span>
                </button>
                <button
                  type="button"
                  disabled={!canRowDown}
                  onClick={() => moveRow(1)}
                  className="btn-ghost min-h-[36px] px-2 py-1.5 text-xs"
                  aria-label="แถวถอยหลัง"
                >
                  <IconArrowDown className="h-3 w-3" />
                  <span>ถอยหลัง</span>
                </button>
                <button
                  type="button"
                  disabled={!canNextSeat}
                  onClick={() => moveSeat(1)}
                  className="btn-ghost min-h-[36px] px-2.5 py-1.5 text-xs"
                  aria-label="ที่นั่งถัดไป"
                >
                  <span>Next</span>
                  <IconChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={triggerResetView}
                className={`pointer-events-auto btn-ghost min-h-[38px] px-2.5 py-1.5 text-xs ${
                  headTurned ? "border-gold bg-gold/10 text-gold" : ""
                }`}
                aria-label="รีเซ็ตมุมมองกลางจอ"
              >
                <IconCrosshair className="h-3.5 w-3.5" />
                <span>รีเซ็ต</span>
              </button>
            </div>
          </div>

          {/* Mobile Bottom Dock: Quick Height & Front-Row + Expandable Drawer */}
          <div className="shrink-0 space-y-2 border-t border-metal bg-charcoal px-3 py-2 pb-[max(0.6rem,env(safe-area-inset-bottom))]">
            {showControlsDrawer && (
              <div className="max-h-60 overflow-y-auto scrollbar-thin">
                <SimulatorControls
                  settings={settings}
                  onChange={patchSettings}
                  onResetView={triggerResetView}
                  headTurned={headTurned}
                  compact
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1">
                {VIEWER_HEIGHT_PRESETS.map((p) => (
                  <button
                    key={p.cm}
                    type="button"
                    onClick={() => patchSettings({ viewerHeightCm: p.cm })}
                    className={`chip tabular px-2 py-1 text-[11px] ${
                      settings.viewerHeightCm === p.cm ? "chip-active" : ""
                    }`}
                  >
                    {p.cm}ซม.
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const order: FrontRowMode[] = ["empty", "average", "tall"];
                    const cur = order.indexOf(settings.frontRowMode);
                    const next = order[(cur + 1) % order.length];
                    patchSettings({
                      frontRowMode: next,
                      frontPersonHeightCm:
                        next === "empty" ? 0 : next === "average" ? 170 : 180,
                    });
                  }}
                  className={`chip tabular px-2 py-1 text-[11px] ${
                    settings.frontRowMode !== "empty" ? "chip-active" : ""
                  }`}
                >
                  แถวหน้า:{" "}
                  {settings.frontRowMode === "empty"
                    ? "ว่าง"
                    : `${settings.frontPersonHeightCm}ซม.`}
                </button>
              </div>

              <button
                type="button"
                aria-expanded={showControlsDrawer}
                onClick={() => setShowControlsDrawer((v) => !v)}
                className="btn-ghost px-2.5 py-1 text-[11px]"
              >
                <IconSliders className="h-3 w-3" />
                <span>{showControlsDrawer ? "ซ่อน" : "ตั้งค่า"}</span>
                <IconChevronDown
                  className={`h-3 w-3 transition-transform duration-150 ${
                    showControlsDrawer ? "rotate-180" : ""
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      )}
      <FeedbackModal
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        auditoriumCode={aud.code}
        seatCode={selectedSeat.code}
      />
    </div>
  );
}
