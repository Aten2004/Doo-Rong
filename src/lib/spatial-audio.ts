import type { Speaker, Vec3 } from "@/types/cinema";

export interface SpatialDemoHandle {
  stop: () => void;
}

interface DemoStep {
  label: string;
  positions: Vec3[];
  notesHz: number[];
  durationMs: number;
}

function closestSpeaker(speakers: Speaker[], channels: Speaker["channel"][], eye: Vec3): Vec3 | null {
  const matches = speakers.filter((s) => channels.includes(s.channel));
  if (matches.length === 0) return null;
  let best = matches[0].position;
  let bestD = Infinity;
  for (const m of matches) {
    const d = Math.hypot(
      m.position[0] - eye[0],
      m.position[1] - eye[1],
      m.position[2] - eye[2],
    );
    if (d < bestD) {
      bestD = d;
      best = m.position;
    }
  }
  return best;
}

function playToneAt(
  ctx: AudioContext,
  pos: Vec3,
  freqs: number[],
  startSec: number,
  durationSec: number,
  gainLevel: number,
) {
  const panner = ctx.createPanner();
  panner.panningModel = "HRTF";
  panner.distanceModel = "inverse";
  panner.refDistance = 2.5;
  panner.maxDistance = 60;
  panner.rolloffFactor = 0.85;

  if ("positionX" in panner && panner.positionX) {
    panner.positionX.setValueAtTime(pos[0], startSec);
    panner.positionY.setValueAtTime(pos[1], startSec);
    panner.positionZ.setValueAtTime(pos[2], startSec);
  } else {
    (panner as PannerNode).setPosition(pos[0], pos[1], pos[2]);
  }

  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, startSec);
  master.gain.exponentialRampToValueAtTime(Math.max(0.005, gainLevel), startSec + 0.08);
  master.gain.setValueAtTime(Math.max(0.005, gainLevel * 0.85), startSec + Math.max(0.1, durationSec - 0.22));
  master.gain.exponentialRampToValueAtTime(0.0001, startSec + durationSec);

  panner.connect(ctx.destination);
  master.connect(panner);

  freqs.forEach((hz, idx) => {
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = idx === 0 ? "triangle" : "sine";
    osc.frequency.setValueAtTime(hz, startSec);
    oscGain.gain.setValueAtTime(1 / freqs.length, startSec);
    osc.connect(oscGain);
    oscGain.connect(master);
    osc.start(startSec);
    osc.stop(startSec + durationSec + 0.03);
  });
}

/**
 * Play a short HRTF 3D spatial audio sweep from the currently selected seat's eye position
 * using the auditorium's real speaker coordinates (no external copyrighted audio needed).
 */
export function playSpatialAudioDemo(opts: {
  eye: Vec3;
  speakers: Speaker[];
  isKids?: boolean;
  onStep?: (label: string | null) => void;
  onEnd?: () => void;
}): SpatialDemoHandle {
  const Ctor =
    typeof window !== "undefined"
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : undefined;

  if (!Ctor) {
    opts.onEnd?.();
    return { stop: () => {} };
  }

  const ctx = new Ctor();
  void ctx.resume();

  // Position listener at the viewer's eye, facing -Z (toward the screen)
  const listener = ctx.listener;
  if ("positionX" in listener && listener.positionX) {
    listener.positionX.value = opts.eye[0];
    listener.positionY.value = opts.eye[1];
    listener.positionZ.value = opts.eye[2];
    listener.forwardX.value = 0;
    listener.forwardY.value = 0;
    listener.forwardZ.value = -1;
    listener.upX.value = 0;
    listener.upY.value = 1;
    listener.upZ.value = 0;
  } else {
    listener.setPosition(opts.eye[0], opts.eye[1], opts.eye[2]);
    listener.setOrientation(0, 0, -1, 0, 1, 0);
  }

  const leftPos = closestSpeaker(opts.speakers, ["L"], opts.eye);
  const centerPos = closestSpeaker(opts.speakers, ["C"], opts.eye);
  const rightPos = closestSpeaker(opts.speakers, ["R"], opts.eye);
  const lsPos = closestSpeaker(opts.speakers, ["Ls"], opts.eye);
  const rsPos = closestSpeaker(opts.speakers, ["Rs"], opts.eye);
  const topPos = closestSpeaker(opts.speakers, ["Top"], opts.eye);

  const steps: DemoStep[] = [];
  if (leftPos) steps.push({ label: "ลำโพงซ้าย (L)", positions: [leftPos], notesHz: [261.63, 392.0], durationMs: 850 });
  if (centerPos) steps.push({ label: "ลำโพงกลางจอ (C)", positions: [centerPos], notesHz: [293.66, 440.0], durationMs: 850 });
  if (rightPos) steps.push({ label: "ลำโพงขวา (R)", positions: [rightPos], notesHz: [329.63, 493.88], durationMs: 850 });

  const surrounds = [lsPos, rsPos].filter((p): p is Vec3 => Boolean(p));
  if (surrounds.length > 0) {
    steps.push({ label: "เซอร์ราวด์รอบตัว (Ls/Rs)", positions: surrounds, notesHz: [349.23, 523.25], durationMs: 950 });
  }
  if (topPos) {
    steps.push({ label: "ลำโพงเพดาน (Height)", positions: [topPos], notesHz: [392.0, 587.33], durationMs: 950 });
  }

  const chordPositions = [leftPos, centerPos, rightPos].filter((p): p is Vec3 => Boolean(p));
  if (chordPositions.length > 0) {
    steps.push({ label: "สมดุลเสียงทั้งโรง", positions: chordPositions, notesHz: [261.63, 329.63, 392.0], durationMs: 1250 });
  }

  const baseGain = opts.isKids ? 0.19 : 0.24; // Kids Cinema runs -20% SPL
  const timers: number[] = [];
  let stopped = false;

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    for (const id of timers) window.clearTimeout(id);
    opts.onStep?.(null);
    void ctx.close().catch(() => {});
  };

  let offsetMs = 40;
  for (const step of steps) {
    const startSec = ctx.currentTime + offsetMs / 1000;
    const durSec = (step.durationMs - 80) / 1000;
    const perSourceGain = baseGain / Math.max(1, step.positions.length * 0.75);

    timers.push(
      window.setTimeout(() => {
        if (!stopped) opts.onStep?.(step.label);
      }, offsetMs),
    );

    for (const pos of step.positions) {
      playToneAt(ctx, pos, step.notesHz, startSec, durSec, perSourceGain);
    }
    offsetMs += step.durationMs;
  }

  timers.push(
    window.setTimeout(() => {
      cleanup();
      opts.onEnd?.();
    }, offsetMs + 120),
  );

  return {
    stop: cleanup,
  };
}
