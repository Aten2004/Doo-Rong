"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AspectRatio,
  Auditorium,
  CinemaCatalog,
  FrontRowMode,
  Seat,
  SimulatorSettings,
} from "@/types/cinema";
import { LATEST_RELEASE } from "@/config/changelog";
import { FEATURES, SITE, VIEWER_HEIGHT_PRESETS } from "@/config/site";
import {
  computeTelemetry,
  findFrontSeat,
  matchesSeatStyle,
  scoreAllSeats,
  type SeatStyleFilter,
} from "@/lib/acoustics-optics";
import { composeSnapshotCard, shareOrDownloadSnapshot } from "@/lib/snapshot-3d";
import { playSpatialAudioDemo, type SpatialDemoHandle } from "@/lib/spatial-audio";
import {
  buildRoom,
  buildSeats,
  buildSpeakers,
  isKidsAuditorium,
  resolveScreenFormat,
  resolveSoundSystem,
  soundSystemLabel,
} from "@/lib/theater-geometry";
import { RATING_STYLE } from "@/lib/theme";
import SeatLegend from "@/components/seat-map/SeatLegend";
import SeatMap2D from "@/components/seat-map/SeatMap2D";
import RowExperienceTags from "@/components/hud/RowExperienceTags";
import SeatCompareBar from "@/components/hud/SeatCompareBar";
import SimulatorControls from "@/components/hud/SimulatorControls";
import TelemetryPanel from "@/components/hud/TelemetryPanel";
import FeedbackModal from "@/components/feedback/FeedbackModal";
import BranchVoteModal from "@/components/modals/BranchVoteModal";
import WhatsNewModal from "@/components/modals/WhatsNewModal";
import PwaInstallBanner from "@/components/pwa/PwaInstallBanner";
import {
  IconArrowDown,
  IconArrowLeft,
  IconArrowUp,
  IconCamera,
  IconCheck,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconCompare,
  IconCompass,
  IconCrosshair,
  IconCube3D,
  IconDownload,
  IconEye,
  IconEyeOff,
  IconFilter,
  IconFlame,
  IconMessageSquare,
  IconShare,
  IconSliders,
  IconSmartphone,
  IconSpeaker,
  IconStar,
  IconSun,
  IconThumbsUp,
  IconVolume2,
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

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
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
  frontPhoneGlare: false,
  houseLightsOn: false,
  cameraMode: "pov",
  aspect: "2.39",
  screenMode: "movie",
  showSpeakers: false,
  fovDeg: 52,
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

function markSessionKeyOnce(storageKey: string): boolean {
  try {
    if (sessionStorage.getItem(storageKey)) return false;
    sessionStorage.setItem(storageKey, "1");
    return true;
  } catch {
    return false;
  }
}

function sendTrackEvent(
  eventPath: string,
  auditoriumCode: string | null,
  includeReferrer = false,
): void {
  const w = window.innerWidth;
  const deviceType = w < 768 ? "mobile" : w < 1024 ? "tablet" : "desktop";
  const payload = JSON.stringify({
    path: eventPath,
    auditoriumCode,
    deviceType,
    referrer: includeReferrer ? document.referrer || null : null,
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
}

function analyticsAudCode(branchSlug: string, audCode: string): string {
  if (branchSlug === "rangsit-01") return audCode;
  if (branchSlug === "songkhla-01") return `SK:${audCode}`;
  const prefix = branchSlug.replace(/[^a-z0-9]/gi, "").slice(0, 4).toUpperCase();
  return prefix ? `${prefix}:${audCode}` : audCode;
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

  const [settings, setSettings] = useState<SimulatorSettings>(() => ({
    ...DEFAULT_SETTINGS,
    aspect: resolveScreenFormat(branch.auditoriums[0]).aspect,
  }));
  const [heatmap, setHeatmap] = useState(false);
  const [seatStyle, setSeatStyle] = useState<SeatStyleFilter>("all");
  const [compareCode, setCompareCode] = useState<string | null>(null);
  const [mobile3DOpen, setMobile3DOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [branchVoteOpen, setBranchVoteOpen] = useState(false);
  const [showHud, setShowHud] = useState(true);
  const [showPerf, setShowPerf] = useState(false);
  const [audioDemoStep, setAudioDemoStep] = useState<string | null>(null);
  const [showControlsDrawer, setShowControlsDrawer] = useState(false);
  const [headTurned, setHeadTurned] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);
  const [glbStatus, setGlbStatus] = useState<"loading" | "ready" | "error" | null>(null);
  const [shareFeedback, setShareFeedback] = useState<"idle" | "copied" | "shared">("idle");
  const [snapshotFeedback, setSnapshotFeedback] = useState<"idle" | "busy" | "saved" | "shared">("idle");
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const theaterBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const desktopCaptureRef = useRef<(() => string | null) | null>(null);
  const mobileCaptureRef = useRef<(() => string | null) | null>(null);
  const audioDemoRef = useRef<SpatialDemoHandle | null>(null);
  const shareTimerRef = useRef<number | null>(null);
  const snapshotTimerRef = useRef<number | null>(null);
  const urlReadyRef = useRef(false);
  const pendingDeepLinkRef = useRef<{ branch?: string; theater?: string; seat?: string } | null>(null);

  // Derived room, seats, speakers (cached per Auditorium instance)
  const { room, seats, speakers } = useMemo(() => getDerivedTheater(aud), [aud]);
  const screenFormat = useMemo(() => resolveScreenFormat(aud), [aud]);
  const soundInfo = useMemo(() => soundSystemLabel(resolveSoundSystem(aud)), [aud]);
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

  // When switching auditorium within the active branch, jump to its Golden Sweet Spot
  const switchAuditorium = useCallback(
    (nextAudId: string) => {
      if (nextAudId === aud.id) return;
      setAudId(nextAudId);
      setGlbStatus(null);
      setSeatStyle("all");
      setCompareCode(null);
      const nextAud = branch.auditoriums.find((a) => a.id === nextAudId);
      if (nextAud) {
        if (markSessionKeyOnce(`doorong_th_${branch.slug}_${nextAud.id}`)) {
          sendTrackEvent("/event/theater", analyticsAudCode(branch.slug, nextAud.code));
        }
        setSettings((prev) => ({
          ...prev,
          aspect: resolveScreenFormat(nextAud).aspect,
        }));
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
    [aud.id, branch.slug, branch.auditoriums, settings.viewerHeightCm],
  );

  // Switch branch safely (avoids stale branch closure) and select its first auditorium's best seat
  const switchBranch = useCallback(
    (nextBranchIdx: number) => {
      const nextBranch = catalog.branches[nextBranchIdx];
      if (!nextBranch) return;
      setBranchIdx(nextBranchIdx);
      const firstAud = nextBranch.auditoriums[0];
      if (!firstAud) return;
      setAudId(firstAud.id);
      setGlbStatus(null);
      setSeatStyle("all");
      setCompareCode(null);
      if (markSessionKeyOnce(`doorong_th_${nextBranch.slug}_${firstAud.id}`)) {
        sendTrackEvent("/event/theater", analyticsAudCode(nextBranch.slug, firstAud.code));
      }
      setSettings((prev) => ({
        ...prev,
        aspect: resolveScreenFormat(firstAud).aspect,
      }));
      const { room: nr, seats: ns, speakers: nsp } = getDerivedTheater(firstAud);
      const sc = scoreAllSeats(firstAud, nr, nsp, ns, settings.viewerHeightCm);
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
    },
    [catalog.branches, settings.viewerHeightCm],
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

  const highlightedCodes = useMemo(() => {
    if (seatStyle === "all") return null;
    const matched = new Set<string>();
    for (const s of seats) {
      const tel = allScores.get(s.code);
      if (tel && matchesSeatStyle(s, tel, seatStyle, aud)) {
        matched.add(s.code);
      }
    }
    return matched;
  }, [seatStyle, seats, allScores, aud]);

  const compareSeat = useMemo(
    () => (compareCode ? seats.find((s) => s.code === compareCode) ?? null : null),
    [compareCode, seats],
  );

  const compareTelemetry = useMemo(
    () => (compareSeat ? allScores.get(compareSeat.code) ?? null : null),
    [compareSeat, allScores],
  );

  const toggleCompareMode = useCallback(() => {
    setCompareCode((prev) => (prev ? null : selectedSeat.code));
  }, [selectedSeat.code]);

  const swapCompareSeats = useCallback(() => {
    if (!compareSeat || compareSeat.code === selectedSeat.code) return;
    setCompareCode(selectedSeat.code);
    setSelectedCode(compareSeat.code);
  }, [compareSeat, selectedSeat.code]);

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

  // Hydrate deep-link (?branch=...&theater=...&seat=...&view=3d) and record 1 visit ping per session
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reqBranch = (params.get("branch") ?? params.get("b"))?.trim().toLowerCase();
    const reqTheater = (params.get("theater") ?? params.get("t"))?.trim().toUpperCase();
    const reqSeat = (params.get("seat") ?? params.get("s"))?.trim().toUpperCase();
    const reqView = params.get("view")?.trim().toLowerCase();
    if (params.get("perf") === "1") {
      setShowPerf(true);
    }

    let initialBranchSlug = branch.slug;
    let initialAudCode = aud.code;
    let targetAud: Auditorium | undefined;
    let targetBranchIdx = 0;

    if (reqBranch) {
      const bIdx = catalog.branches.findIndex((b) => b.slug.toLowerCase() === reqBranch);
      if (bIdx >= 0) {
        targetBranchIdx = bIdx;
        const b = catalog.branches[bIdx];
        targetAud = reqTheater
          ? b.auditoriums.find((a) => a.code.toUpperCase() === reqTheater) ?? b.auditoriums[0]
          : b.auditoriums[0];
      }
    }

    if (!targetAud && reqTheater) {
      for (let bIdx = 0; bIdx < catalog.branches.length; bIdx++) {
        const match = catalog.branches[bIdx].auditoriums.find(
          (a) => a.code.toUpperCase() === reqTheater,
        );
        if (match) {
          targetBranchIdx = bIdx;
          targetAud = match;
          break;
        }
      }
    }

    if (targetAud) {
      const resolvedBranch = catalog.branches[targetBranchIdx];
      initialBranchSlug = resolvedBranch.slug;
      initialAudCode = targetAud.code;
      const { room: tr, seats: ts, speakers: tsp } = getDerivedTheater(targetAud);
      const matchedSeat = reqSeat
        ? ts.find((s) => s.code.toUpperCase() === reqSeat)
        : undefined;
      let resolvedSeat = matchedSeat;
      if (!resolvedSeat) {
        const sc = scoreAllSeats(targetAud, tr, tsp, ts, settings.viewerHeightCm);
        let best = ts[0];
        let max = -1;
        for (const s of ts) {
          const val = sc.get(s.code)?.overallScore ?? 0;
          if (val > max) {
            max = val;
            best = s;
          }
        }
        resolvedSeat = best;
      }

      pendingDeepLinkRef.current = {
        branch: resolvedBranch.slug,
        theater: targetAud.code,
        seat: resolvedSeat.code,
      };
      setBranchIdx(targetBranchIdx);
      setAudId(targetAud.id);
      setSelectedCode(resolvedSeat.code);
      setSettings((prev) => ({
        ...prev,
        aspect: resolveScreenFormat(targetAud).aspect,
      }));
    } else if (reqSeat) {
      const matchedSeat = seats.find((s) => s.code.toUpperCase() === reqSeat);
      if (matchedSeat) {
        pendingDeepLinkRef.current = { seat: matchedSeat.code };
        setSelectedCode(matchedSeat.code);
      }
    }

    if (reqView === "3d" && window.innerWidth < 1024) {
      setMobile3DOpen(true);
    }

    urlReadyRef.current = true;

    if (markSessionKeyOnce("doorong_visited")) {
      sendTrackEvent("/", analyticsAudCode(initialBranchSlug, initialAudCode), true);
    }

    const nav = navigator as Navigator & { standalone?: boolean };
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
    if (isStandalone && markSessionKeyOnce("doorong_pwa_open")) {
      sendTrackEvent("/event/pwa-open", null);
    }

    try {
      const seen = localStorage.getItem("doorong_seen_version");
      const hadPriorUse = Boolean(localStorage.getItem("doorong_pwa_dismissed_at"));
      if ((seen && seen !== LATEST_RELEASE.version) || (!seen && hadPriorUse)) {
        setWhatsNewOpen(true);
      } else if (!seen) {
        localStorage.setItem("doorong_seen_version", LATEST_RELEASE.version);
      }
    } catch {
      // ignore storage errors in private / in-app browsers
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep shareable ?branch=...&theater=...&seat=... URL in sync
  useEffect(() => {
    if (!urlReadyRef.current) return;
    const pending = pendingDeepLinkRef.current;
    if (pending) {
      const branchReady = !pending.branch || pending.branch === branch.slug;
      const theaterReady = !pending.theater || pending.theater === aud.code;
      const seatReady = !pending.seat || pending.seat === selectedSeat.code;
      if (!branchReady || !theaterReady || !seatReady) return;
      pendingDeepLinkRef.current = null;
    }
    try {
      const branchPart =
        catalog.branches.length > 1 ? `branch=${encodeURIComponent(branch.slug)}&` : "";
      const nextQuery = `?${branchPart}theater=${encodeURIComponent(aud.code)}&seat=${encodeURIComponent(selectedSeat.code)}`;
      if (window.location.search !== nextQuery) {
        window.history.replaceState(null, "", nextQuery);
      }
    } catch {
      // ignore history errors in sandboxed webviews
    }
  }, [catalog.branches.length, branch.slug, aud.code, selectedSeat.code]);

  useEffect(() => {
    return () => {
      if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
      if (snapshotTimerRef.current) window.clearTimeout(snapshotTimerRef.current);
      audioDemoRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    audioDemoRef.current?.stop();
    audioDemoRef.current = null;
    setAudioDemoStep(null);
  }, [aud.id, selectedSeat.code]);

  const toggleAudioDemo = useCallback(() => {
    if (audioDemoRef.current) {
      audioDemoRef.current.stop();
      audioDemoRef.current = null;
      setAudioDemoStep(null);
      return;
    }
    audioDemoRef.current = playSpatialAudioDemo({
      eye: telemetry.eye,
      speakers,
      isKids: isKidsAuditorium(aud),
      onStep: (label) => setAudioDemoStep(label),
      onEnd: () => {
        audioDemoRef.current = null;
        setAudioDemoStep(null);
      },
    });
  }, [telemetry.eye, speakers, aud]);

  const openMobile3D = useCallback(() => {
    setMobile3DOpen(true);
    if (markSessionKeyOnce(`doorong_3d_${branch.slug}_${aud.id}`)) {
      sendTrackEvent("/event/3d", analyticsAudCode(branch.slug, aud.code));
    }
  }, [branch.slug, aud.id, aud.code]);

  const handleShareSeat = useCallback(async () => {
    const branchPart =
      catalog.branches.length > 1 ? `branch=${encodeURIComponent(branch.slug)}&` : "";
    const url = `${window.location.origin}/?${branchPart}theater=${encodeURIComponent(aud.code)}&seat=${encodeURIComponent(selectedSeat.code)}`;
    const branchTitle =
      catalog.branches.length > 1
        ? `${branch.displayName.replace(/\s*\(Ref:[^)]*\)/i, "")} `
        : "";
    const label = `${SITE.nameTh} — ${branchTitle}${aud.code} ที่นั่ง ${selectedSeat.code}`;
    let mode: "shared" | "copied" = "copied";

    if (window.innerWidth < 1024 && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: label,
          text: `ดูมุมมอง 3D จากที่นั่ง ${selectedSeat.code} (${branchTitle}${aud.code}) บน${SITE.nameTh}`,
          url,
        });
        mode = "shared";
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }

    if (mode === "copied") {
      let copiedOk = false;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(url);
          copiedOk = true;
        } catch {
          copiedOk = false;
        }
      }
      if (!copiedOk) {
        try {
          const ta = document.createElement("textarea");
          ta.value = url;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          document.body.removeChild(ta);
        } catch {
          // ignore fallback copy failure
        }
      }
    }

    setShareFeedback(mode);
    if (shareTimerRef.current) window.clearTimeout(shareTimerRef.current);
    shareTimerRef.current = window.setTimeout(() => setShareFeedback("idle"), 2200);

    if (markSessionKeyOnce(`doorong_sh_${branch.slug}_${aud.id}_${selectedSeat.code}`)) {
      sendTrackEvent("/event/share", analyticsAudCode(branch.slug, aud.code));
    }
  }, [catalog.branches.length, branch.slug, branch.displayName, aud.id, aud.code, selectedSeat.code]);

  const markVersionSeen = useCallback(() => {
    try {
      localStorage.setItem("doorong_seen_version", LATEST_RELEASE.version);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleCaptureSnapshot = useCallback(async () => {
    if (snapshotFeedback === "busy") return;
    const captureFn =
      (mobile3DOpen ? mobileCaptureRef.current : desktopCaptureRef.current) ??
      desktopCaptureRef.current ??
      mobileCaptureRef.current;
    const raw = captureFn?.();
    if (!raw) return;

    setSnapshotFeedback("busy");
    try {
      const zoneLabelTh = aud.seatLayout.zones?.[selectedSeat.zone]?.labelTh ?? selectedSeat.zone;
      const blob = await composeSnapshotCard(raw, {
        branchName: branch.displayName.replace(/\s*\(Ref:[^)]*\)/i, "").trim(),
        audName: aud.displayName.replace(/\s*\(Ref:[^)]*\)/i, "").trim(),
        audCode: aud.code,
        seatCode: selectedSeat.code,
        zoneLabel: zoneLabelTh,
        ratingLabel: telemetry.rating.labelTh,
        distanceM: telemetry.distanceM,
        verticalAngleDeg: telemetry.verticalAngleDeg,
        audioScore: telemetry.audio.score,
        aspect: settings.aspect,
      });

      const fileName = `doorong-${aud.code}-${selectedSeat.code}.png`;
      const outcome = await shareOrDownloadSnapshot(
        blob,
        fileName,
        `ดูโรง ${aud.code} ที่นั่ง ${selectedSeat.code}`,
      );
      if (outcome === "cancelled") {
        setSnapshotFeedback("idle");
        return;
      }

      setSnapshotFeedback(outcome === "shared" ? "shared" : "saved");
      if (snapshotTimerRef.current) window.clearTimeout(snapshotTimerRef.current);
      snapshotTimerRef.current = window.setTimeout(() => setSnapshotFeedback("idle"), 2400);

      if (markSessionKeyOnce(`doorong_snap_${branch.slug}_${aud.id}_${selectedSeat.code}`)) {
        sendTrackEvent("/event/snapshot", analyticsAudCode(branch.slug, aud.code));
      }
    } catch {
      setSnapshotFeedback("idle");
    }
  }, [
    snapshotFeedback,
    mobile3DOpen,
    aud,
    branch.displayName,
    branch.slug,
    selectedSeat,
    telemetry,
    settings.aspect,
  ]);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      if (markSessionKeyOnce("doorong_pwa_installed")) {
        sendTrackEvent("/event/pwa-install", null);
      }
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const handleInstallPwa = useCallback(async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      if (outcome === "accepted") setInstallPrompt(null);
    } catch {
      // ignore prompt errors
    }
  }, [installPrompt]);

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
      <PwaInstallBanner installPrompt={installPrompt} onInstall={handleInstallPwa} />
      {/* ── Top App Bar + 9-Theater Scrollable Strip ───────────────────────── */}
      <header className="flex shrink-0 flex-col border-b border-metal bg-charcoal/95">
        <div className="px-3 py-2 lg:px-5">
          {/* Row 1: Brand + Version & Quick Actions */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-base font-bold tracking-wide text-gold">
                {SITE.nameTh}
              </span>
              <span
                title={`เวอร์ชัน ${SITE.version} · ${SITE.revisionNote}`}
                className="tabular rounded-full border border-metal bg-obsidian/80 px-2 py-0.5 font-mono text-[10px] font-medium text-zinc-400"
              >
                {SITE.version}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCode(bestSeat.code)}
                className={`chip tabular px-2 py-1 text-[11px] sm:px-2.5 sm:text-xs ${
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
                className={`chip px-2 py-1 text-[11px] sm:px-2.5 sm:text-xs ${
                  heatmap ? "chip-active" : ""
                }`}
                title="สลับแผนที่ความร้อนคะแนนมุมมองและเสียง"
              >
                <IconFlame className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Heatmap คะแนน</span>
                <span className="sm:hidden">คะแนน</span>
              </button>

              <button
                type="button"
                onClick={() => setFeedbackOpen(true)}
                className="chip px-2 py-1 text-[11px] sm:px-2.5 sm:text-xs"
                title="ส่งข้อเสนอแนะหรือแจ้งปัญหาให้ผู้พัฒนา"
              >
                <IconMessageSquare className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">ฟีดแบค</span>
              </button>

              {installPrompt && (
                <button
                  type="button"
                  onClick={() => void handleInstallPwa()}
                  className="chip border-gold/45 px-2 py-1 text-[11px] text-gold hover:bg-gold/15 sm:px-2.5 sm:text-xs"
                  title="ติดตั้ง ดูโรง เป็นแอปบนอุปกรณ์ของคุณ"
                >
                  <IconDownload className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">ติดตั้งแอป</span>
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Chain / Branch Selector & Vote Branch */}
          <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-zinc-400">
            <span className="hidden shrink-0 sm:inline">{catalog.chain.displayName} ·</span>
            {catalog.branches.length > 1 ? (
              <select
                aria-label="เลือกสาขา"
                value={branchIdx}
                onChange={(e) => switchBranch(Number(e.target.value))}
                className="min-w-0 flex-1 truncate rounded-md border border-gold/40 bg-panel px-2 py-1 text-[11px] font-medium text-zinc-100 focus:border-gold focus:outline-none sm:flex-none sm:py-0.5"
              >
                {catalog.branches.map((b, i) => (
                  <option key={b.id} value={i}>
                    {b.displayName}
                  </option>
                ))}
              </select>
            ) : (
              <span className="min-w-0 flex-1 truncate">{branch.displayName}</span>
            )}
            <button
              type="button"
              onClick={() => setBranchVoteOpen(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-metal bg-panel/70 px-2 py-1 text-[10px] font-medium text-zinc-300 transition hover:border-gold/55 hover:text-gold sm:py-0.5"
              title="โหวตสาขาที่อยากให้เพิ่มต่อไป (ไม่ต้องล็อกอิน)"
            >
              <IconThumbsUp className="h-2.5 w-2.5" />
              <span>โหวตสาขา</span>
            </button>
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
                  : isKidsAuditorium(a)
                    ? "โรง 09 · Kids"
                    : /flat/i.test(a.displayName)
                      ? `${a.displayName.replace(/\s*\([^)]*\)/g, "").replace(/^Theater\s*/i, "โรง ")} · Flat`
                      : /scope/i.test(a.displayName)
                        ? `${a.displayName.replace(/\s*\([^)]*\)/g, "").replace(/^Theater\s*/i, "โรง ")} · Scope`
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
              showPerf={showPerf}
              onGlbStatus={setGlbStatus}
              onHeadTurnChange={setHeadTurned}
              captureRef={desktopCaptureRef}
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
                  footerSlot={
                    <RowExperienceTags
                      audKey={analyticsAudCode(branch.slug, aud.code)}
                      rowLabel={selectedSeat.rowLabel}
                    />
                  }
                />
              </div>
            )}

            {audioDemoStep && (
              <div className="pointer-events-none flex justify-center">
                <div className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-emerald-500/45 bg-charcoal/90 px-3 py-1 text-[11px] text-emerald-200 backdrop-blur">
                  <IconVolume2 className="h-3.5 w-3.5 text-emerald-300" />
                  <span>ทดสอบเสียง 3D: <strong>{audioDemoStep}</strong> (แนะนำใส่หูฟัง)</span>
                </div>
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
                  soundLabel={`ลำโพง ${soundInfo.short}`}
                  audioDemoStep={audioDemoStep}
                  onToggleAudioDemo={toggleAudioDemo}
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
                      onClick={() => {
                        const order: AspectRatio[] = ["2.39", "1.90", "1.85"];
                        const next = order[(order.indexOf(settings.aspect) + 1) % order.length];
                        patchSettings({ aspect: next });
                      }}
                      className="chip tabular px-2 py-0.5 text-[11px]"
                      title="สลับอัตราส่วนภาพ 2.39:1 / 1.90:1 / 1.85:1"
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
                      title={`แสดงตำแหน่ง${soundInfo.full}`}
                    >
                      <IconSpeaker className="h-3 w-3" />
                      <span>{soundInfo.short}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={settings.houseLightsOn}
                      onClick={() =>
                        patchSettings({ houseLightsOn: !settings.houseLightsOn })
                      }
                      className={`chip px-2 py-0.5 text-[11px] ${
                        settings.houseLightsOn ? "chip-active" : ""
                      }`}
                      title="เปิด/ปิดไฟโรง (ก่อนฉาย vs ระหว่างฉาย)"
                    >
                      <IconSun className="h-3 w-3" />
                      <span className="hidden 2xl:inline">ไฟโรง</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={settings.cameraMode === "overview"}
                      onClick={() =>
                        patchSettings({
                          cameraMode:
                            settings.cameraMode === "overview" ? "pov" : "overview",
                        })
                      }
                      className={`chip px-2 py-0.5 text-[11px] ${
                        settings.cameraMode === "overview" ? "chip-active" : ""
                      }`}
                      title="สลับมุมมองคนนั่ง (POV) ↔ มุมกว้างทั้งโรง"
                    >
                      <IconCompass className="h-3 w-3" />
                      <span>{settings.cameraMode === "overview" ? "ทั้งโรง" : "POV"}</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={Boolean(audioDemoStep)}
                      onClick={toggleAudioDemo}
                      className={`chip px-2 py-0.5 text-[11px] ${
                        audioDemoStep
                          ? "border-emerald-400/70 bg-emerald-500/15 text-emerald-200"
                          : ""
                      }`}
                      title="ทดลองฟังสมดุลเสียง 3D จากพิกัดลำโพงจริง"
                    >
                      <IconVolume2 className="h-3 w-3" />
                      <span className="hidden 2xl:inline">ฟังเสียง</span>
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
                  disabled={snapshotFeedback === "busy"}
                  onClick={() => void handleCaptureSnapshot()}
                  className={`btn-ghost py-1 text-xs ${
                    snapshotFeedback === "saved" || snapshotFeedback === "shared"
                      ? "border-gold bg-gold/15 text-gold"
                      : ""
                  }`}
                  title="บันทึกการ์ดภาพมุมมอง 3D ส่งให้เพื่อน (ไม่มีภาพหนังที่มีลิขสิทธิ์)"
                >
                  <IconCamera className="h-3.5 w-3.5" />
                  <span className="hidden xl:inline">
                    {snapshotFeedback === "busy"
                      ? "กำลังสร้าง..."
                      : snapshotFeedback === "saved"
                        ? "บันทึกแล้ว"
                        : snapshotFeedback === "shared"
                          ? "แชร์แล้ว"
                          : "ภาพ 3D"}
                  </span>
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
              <span className="hidden rounded border border-metal bg-obsidian px-1.5 py-0.5 text-[10px] font-medium text-zinc-200 sm:inline">
                {screenFormat.labelTh}
              </span>
              <span>
                จอ {aud.screenWidthM}×{aud.screenHeightM} ม.
              </span>
              <span className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">
                ยกพื้น {Math.round(aud.riserHeightM * 100)} ซม./แถว
              </span>
              <span>·</span>
              <span>{seats.length} ที่นั่ง</span>
            </div>
          </div>

          {/* Style Filter & Compare 2 Seats Bar */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-metal/80 bg-obsidian/55 px-3 py-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-0.5 hidden items-center gap-1 text-[10px] font-medium text-zinc-400 sm:inline-flex">
                <IconFilter className="h-3 w-3" />
                <span>สไตล์:</span>
              </span>
              {(
                [
                  ["all", "ทั้งหมด"],
                  ["immersive", "สายเต็มตา"],
                  ["balanced", "สายสมดุล"],
                  ["relaxed", "สายสบายตา"],
                ] as [SeatStyleFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={seatStyle === key}
                  onClick={() => setSeatStyle(key)}
                  className={`chip px-2 py-0.5 text-[10px] ${
                    seatStyle === key ? "chip-active" : ""
                  }`}
                >
                  <span>{label}</span>
                  {key !== "all" && seatStyle === key && highlightedCodes && (
                    <span className="tabular font-mono text-[9px] opacity-85">
                      ({highlightedCodes.size})
                    </span>
                  )}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-pressed={Boolean(compareSeat)}
              onClick={toggleCompareMode}
              className={`chip px-2 py-0.5 text-[10px] ${
                compareSeat ? "border-sky-400/70 bg-sky-500/15 text-sky-200" : ""
              }`}
              title="เปรียบเทียบ 2 ที่นั่งบนผังเดียวกัน"
            >
              <IconCompare className="h-3 w-3" />
              <span>{compareSeat ? `เทียบ: ${compareSeat.code}` : "เทียบ 2 ที่นั่ง"}</span>
            </button>
          </div>

          {compareSeat && compareTelemetry && (
            <SeatCompareBar
              seatA={compareSeat}
              telA={compareTelemetry}
              seatB={selectedSeat}
              telB={telemetry}
              onSwap={swapCompareSeats}
              onClose={() => setCompareCode(null)}
            />
          )}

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
              highlightedCodes={highlightedCodes}
              compareCode={compareSeat?.code ?? null}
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
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleShareSeat()}
                  className={`btn-ghost px-2.5 py-1 text-[11px] ${
                    shareFeedback !== "idle" ? "border-gold bg-gold/15 text-gold" : ""
                  }`}
                  title={`คัดลอกลิงก์ที่นั่ง ${selectedSeat.code} (${aud.code})`}
                >
                  {shareFeedback !== "idle" ? (
                    <>
                      <IconCheck className="h-3.5 w-3.5" />
                      <span>คัดลอกแล้ว</span>
                    </>
                  ) : (
                    <>
                      <IconShare className="h-3.5 w-3.5" />
                      <span>แชร์</span>
                    </>
                  )}
                </button>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ring-1 ${ratingStyle.bg} ${ratingStyle.text} ${ratingStyle.ring}`}
                >
                  <RatingIcon ratingKey={telemetry.rating.key} className="h-3 w-3" />
                  <span>{telemetry.rating.labelTh}</span>
                </span>
              </div>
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

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={openMobile3D}
                className="btn-gold min-h-[48px] flex-1 text-sm"
              >
                <IconCube3D className="h-4 w-4" />
                <span>
                  {compareSeat && compareSeat.code !== selectedSeat.code
                    ? `ดู 3D เทียบ ${compareSeat.code} / ${selectedSeat.code}`
                    : "ดูมุมมอง 3D จากที่นั่งนี้"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleShareSeat()}
                className={`btn-ghost min-h-[48px] shrink-0 px-3 text-xs ${
                  shareFeedback !== "idle" ? "border-gold bg-gold/15 text-gold" : ""
                }`}
                aria-label={`แชร์ลิงก์ที่นั่ง ${selectedSeat.code}`}
              >
                {shareFeedback !== "idle" ? (
                  <>
                    <IconCheck className="h-4 w-4" />
                    <span>คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <IconShare className="h-4 w-4" />
                    <span>แชร์</span>
                  </>
                )}
              </button>
            </div>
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

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={snapshotFeedback === "busy"}
                onClick={() => void handleCaptureSnapshot()}
                className={`chip ${
                  snapshotFeedback === "saved" || snapshotFeedback === "shared"
                    ? "chip-active"
                    : ""
                }`}
                aria-label="บันทึกภาพมุมมอง 3D"
                title="บันทึกภาพมุมมอง 3D ส่งให้เพื่อน"
              >
                <IconCamera className="h-3 w-3" />
                <span>
                  {snapshotFeedback === "busy"
                    ? "..."
                    : snapshotFeedback === "saved"
                      ? "บันทึกแล้ว"
                      : snapshotFeedback === "shared"
                        ? "แชร์แล้ว"
                        : "ภาพ 3D"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleShareSeat()}
                className={`chip ${shareFeedback !== "idle" ? "chip-active" : ""}`}
                aria-label={`แชร์ลิงก์ที่นั่ง ${selectedSeat.code}`}
              >
                {shareFeedback !== "idle" ? (
                  <>
                    <IconCheck className="h-3 w-3" />
                    <span>คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <IconShare className="h-3 w-3" />
                    <span>แชร์</span>
                  </>
                )}
              </button>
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
              showPerf={showPerf}
              onGlbStatus={setGlbStatus}
              onHeadTurnChange={setHeadTurned}
              captureRef={mobileCaptureRef}
            />

            {audioDemoStep && (
              <div className="pointer-events-none absolute inset-x-2 bottom-14 z-20 flex justify-center">
                <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-500/45 bg-charcoal/90 px-3 py-1 text-[11px] text-emerald-200 backdrop-blur">
                  <IconVolume2 className="h-3.5 w-3.5 text-emerald-300" />
                  <span>เสียง 3D: <strong>{audioDemoStep}</strong></span>
                </div>
              </div>
            )}

            {/* Collapsible Telemetry + 2-Seat Compare Overlay */}
            {showHud ? (
              <div className="pointer-events-none absolute inset-x-2 top-2 z-10">
                <div className="pointer-events-auto max-h-[58dvh] space-y-1.5 overflow-y-auto scrollbar-thin">
                  <TelemetryPanel
                    seat={selectedSeat}
                    aud={aud}
                    telemetry={telemetry}
                    compact
                    footerSlot={
                      <RowExperienceTags
                        audKey={analyticsAudCode(branch.slug, aud.code)}
                        rowLabel={selectedSeat.rowLabel}
                      />
                    }
                  />
                  {compareSeat && compareTelemetry ? (
                    <SeatCompareBar
                      seatA={compareSeat}
                      telA={compareTelemetry}
                      seatB={selectedSeat}
                      telB={telemetry}
                      onSwap={swapCompareSeats}
                      onClose={() => setCompareCode(null)}
                      className="panel rounded-xl border border-metal"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={toggleCompareMode}
                      className="panel flex w-full items-center justify-between gap-2 px-3 py-1.5 text-[11px] text-zinc-300 hover:border-sky-400/60 hover:text-sky-200"
                    >
                      <span className="flex items-center gap-1.5">
                        <IconCompare className="h-3.5 w-3.5 text-sky-400" />
                        <span>ล็อกที่นั่ง {selectedSeat.code} (A) เพื่อเทียบกับที่นั่งอื่น</span>
                      </span>
                      <span className="font-medium text-sky-300">เทียบ</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              compareSeat &&
              compareSeat.code !== selectedSeat.code && (
                <div className="pointer-events-none absolute inset-x-2 top-2 z-10 flex justify-center">
                  <button
                    type="button"
                    onClick={swapCompareSeats}
                    className="pointer-events-auto panel inline-flex items-center gap-1.5 rounded-full border border-sky-400/50 bg-charcoal/90 px-3 py-1 text-[11px] font-medium text-zinc-100"
                    title="แตะเพื่อสลับดูมุมมอง 3D ระหว่าง A และ B"
                  >
                    <IconCompare className="h-3.5 w-3.5 text-sky-300" />
                    <span className="tabular font-mono">
                      <span className="text-sky-300">A {compareSeat.code}</span>
                      {" ↔ "}
                      <span className="text-gold">B {selectedSeat.code}</span>
                    </span>
                    <span className="text-[10px] text-zinc-400">สลับ</span>
                  </button>
                </div>
              )
            )}

            {/* Floating Row / Seat Switcher + Reset View */}
            <div className="pointer-events-none absolute inset-x-2 bottom-2 z-10 flex items-end justify-between gap-2">
              <div className="pointer-events-auto panel flex items-center gap-1 p-1">
                <button
                  type="button"
                  disabled={!canPrevSeat}
                  onClick={() => moveSeat(-1)}
                  className="btn-ghost min-h-[36px] px-2.5 py-1.5 text-xs"
                  aria-label="ที่นั่งซ้าย"
                >
                  <IconChevronLeft className="h-3.5 w-3.5" />
                  <span>ซ้าย</span>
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
                  aria-label="ที่นั่งขวา"
                >
                  <span>ขวา</span>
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
                  soundLabel={`ลำโพง ${soundInfo.short}`}
                  audioDemoStep={audioDemoStep}
                  onToggleAudioDemo={toggleAudioDemo}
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
                      ...(next === "empty" ? { frontPhoneGlare: false } : {}),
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
                <button
                  type="button"
                  aria-pressed={settings.cameraMode === "overview"}
                  onClick={() =>
                    patchSettings({
                      cameraMode: settings.cameraMode === "overview" ? "pov" : "overview",
                    })
                  }
                  className={`chip px-2 py-1 text-[11px] ${
                    settings.cameraMode === "overview" ? "chip-active" : ""
                  }`}
                  title="สลับมุมคนนั่งกับมุมกว้างทั้งโรง"
                >
                  <IconCompass className="h-3 w-3" />
                  <span>{settings.cameraMode === "overview" ? "ทั้งโรง" : "POV"}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={settings.houseLightsOn}
                  onClick={() => patchSettings({ houseLightsOn: !settings.houseLightsOn })}
                  className={`chip px-2 py-1 text-[11px] ${
                    settings.houseLightsOn ? "chip-active" : ""
                  }`}
                  title="เปิด/ปิดไฟโรง"
                >
                  <IconSun className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-pressed={settings.frontPhoneGlare}
                  onClick={() => {
                    if (settings.frontPhoneGlare) {
                      patchSettings({ frontPhoneGlare: false });
                    } else if (settings.frontRowMode === "empty") {
                      patchSettings({
                        frontRowMode: "average",
                        frontPersonHeightCm: 170,
                        frontPhoneGlare: true,
                      });
                    } else {
                      patchSettings({ frontPhoneGlare: true });
                    }
                  }}
                  className={`chip px-2 py-1 text-[11px] ${
                    settings.frontPhoneGlare
                      ? "border-sky-400/70 bg-sky-500/15 text-sky-200"
                      : ""
                  }`}
                  title="จำลองแสงมือถือแถวหน้า"
                >
                  <IconSmartphone className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  aria-pressed={Boolean(audioDemoStep)}
                  onClick={toggleAudioDemo}
                  className={`chip px-2 py-1 text-[11px] ${
                    audioDemoStep
                      ? "border-emerald-400/70 bg-emerald-500/15 text-emerald-200"
                      : ""
                  }`}
                  title="ลองฟังเสียง 3D"
                >
                  <IconVolume2 className="h-3 w-3" />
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
        auditoriumCode={analyticsAudCode(branch.slug, aud.code)}
        seatCode={selectedSeat.code}
      />
      <WhatsNewModal
        open={whatsNewOpen}
        onClose={() => {
          setWhatsNewOpen(false);
          markVersionSeen();
        }}
      />
      <BranchVoteModal
        open={branchVoteOpen}
        onClose={() => setBranchVoteOpen(false)}
      />
    </div>
  );
}
