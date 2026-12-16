/**
 * Pure math for viewing geometry & acoustic balance. No React / Three imports
 * so it can run on the server, in tests, or in a worker.
 *
 * References (simplified):
 *  - SMPTE EG-18 / RP-166: vertical angle to screen center should not exceed ~15°,
 *    angle to top of screen ~35°; horizontal viewing angle ≥ 30° recommended.
 *  - THX: ~36° horizontal FOV for standard formats; giant/IMAX-style screens aim for 60°+.
 *  - C-value: sightline clearance over the eye of the viewer in front (0.06 m acceptable,
 *    0.12 m excellent).
 */
import type {
  Auditorium,
  AudioBalance,
  Obstruction,
  RoomGeometry,
  Seat,
  SeatRating,
  Speaker,
  Telemetry,
  Vec3,
} from "@/types/cinema";
import { SEAT_CUSHION_HEIGHT_M } from "@/lib/theater-geometry";

const RAD = 180 / Math.PI;
export const SMPTE_MAX_VERTICAL_DEG = 15;
export const MAX_OFF_AXIS_DEG = 22;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Seated/reclined eye height above the floor for a given standing height (cm). */
export function seatedEyeHeightM(
  statureCm: number,
  mode: "normal" | "opera" | "double_sofa" | boolean = false,
): number {
  const s = statureCm / 100;
  const resolved =
    typeof mode === "boolean" ? (mode ? "opera" : "normal") : mode;
  if (resolved === "double_sofa") {
    // Lying back propped on a pillow on a cinema daybed
    return 0.36 + 0.28 * s;
  }
  if (resolved === "opera") {
    // Elevated plush VIP cushion with gentle recline (~3 cm lower than upright)
    return SEAT_CUSHION_HEIGHT_M + 0.52 * s - 0.14;
  }
  // Standard sitting height ≈ 52% of stature; eyes ≈ 11 cm below top of head
  return SEAT_CUSHION_HEIGHT_M + 0.52 * s - 0.11;
}

/** Top of head above floor for a seated person. */
export function seatedHeadTopM(statureCm: number): number {
  return SEAT_CUSHION_HEIGHT_M + 0.52 * (statureCm / 100);
}

/** Head is roughly above the back third of the cushion. */
export const HEAD_Z_OFFSET = 0.12;

export function eyePosition(seat: Seat, statureCm: number): Vec3 {
  const mode =
    seat.zone === "double_sofa"
      ? "double_sofa"
      : seat.zone === "opera"
        ? "opera"
        : "normal";
  const zOffset =
    mode === "double_sofa" ? 0.34 : mode === "opera" ? 0.22 : HEAD_Z_OFFSET;
  return [
    seat.position[0],
    seat.position[1] + seatedEyeHeightM(statureCm, mode),
    seat.position[2] + zOffset,
  ];
}

/** Lateral position of the screen surface at x (curved screens bow toward the audience). */
export function screenZAt(aud: Auditorium, x: number): number {
  const R = aud.screenCurveRadiusM;
  if (!R) return 0;
  const a = x / R; // arc length → angle
  return R - R * Math.cos(a);
}
export function screenXAt(aud: Auditorium, arcX: number): number {
  const R = aud.screenCurveRadiusM;
  if (!R) return arcX;
  return R * Math.sin(arcX / R);
}

function angleBetween(o: Vec3, a: Vec3, b: Vec3) {
  const u = [a[0] - o[0], a[1] - o[1], a[2] - o[2]];
  const v = [b[0] - o[0], b[1] - o[1], b[2] - o[2]];
  const d = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const m = Math.hypot(u[0], u[1], u[2]) * Math.hypot(v[0], v[1], v[2]);
  return Math.acos(clamp(d / m, -1, 1)) * RAD;
}

export function computeAudio(
  eye: Vec3,
  speakers: Speaker[],
  room: RoomGeometry,
): AudioBalance {
  // Inverse-square power from each speaker (with 1 m minimum distance)
  let L = 0, R = 0, C = 0, S = 0, H = 0;
  for (const sp of speakers) {
    const p = 1 / Math.max(1, dist(eye, sp.position)) ** 2;
    switch (sp.channel) {
      case "L": L += p; break;
      case "R": R += p; break;
      case "C": C += p; break;
      case "Ls": case "Rs": case "Bs": S += p * 0.5; break; // surrounds run ~ -3 dB
      case "Top": H += p * 0.5; break;
    }
  }
  // Side-surround L/R contribution also affects balance
  let sl = 0, sr = 0;
  for (const sp of speakers) {
    if (sp.channel !== "Ls" && sp.channel !== "Rs") continue;
    const p = 1 / Math.max(1, dist(eye, sp.position)) ** 2;
    if (sp.channel === "Ls") sl += p; else sr += p;
  }
  const lAll = L + sl * 0.5;
  const rAll = R + sr * 0.5;
  const leftPct = (lAll / (lAll + rAll)) * 100;
  const front = L + R + C;
  const total = front + S + H;

  // Positional score: Gaussian around the acoustic reference point
  const ac = room.acousticCenter;
  const sx = room.widthM * 0.2;
  const sz = room.depthM * 0.22;
  const dx = eye[0] - ac[0];
  const dz = eye[2] - ac[2];
  const positional = Math.exp(-(dx * dx) / (2 * sx * sx) - (dz * dz) / (2 * sz * sz));
  const balance = 1 - Math.min(1, Math.abs(leftPct - 50) / 25);
  const score = Math.round(100 * (0.7 * positional + 0.3 * balance));

  return {
    leftPct: Math.round(leftPct),
    rightPct: 100 - Math.round(leftPct),
    frontPct: Math.round((front / total) * 100),
    surroundPct: Math.round((S / total) * 100),
    heightPct: Math.round((H / total) * 100),
    score: clamp(score, 0, 100),
  };
}

/**
 * Sightline obstruction caused by a seated person directly in front.
 * Assumes that person sits in the same seat column.
 */
export function computeObstruction(
  aud: Auditorium,
  eye: Vec3,
  frontSeat: Seat,
  frontPersonCm: number,
): Obstruction {
  const screenBottom = aud.seatLayout.screenBottomM;
  const H = aud.screenHeightM;
  const zHead = frontSeat.position[2] + HEAD_Z_OFFSET;
  const headTop = frontSeat.position[1] + seatedHeadTopM(frontPersonCm);
  const frontEye = frontSeat.position[1] + seatedEyeHeightM(frontPersonCm);
  const zScreen = screenZAt(aud, eye[0]);

  // Fraction of the way from eye to screen at which the head sits
  const t = (eye[2] - zHead) / (eye[2] - zScreen);
  const lineYAt = (ys: number) => eye[1] + t * (ys - eye[1]);

  // Lowest visible screen point over the head
  const lowestVisible = eye[1] + (headTop - eye[1]) / t;
  const blocked = clamp((lowestVisible - screenBottom) / H, 0, 1);
  const cValue = lineYAt(screenBottom) - frontEye;
  return {
    blockedPct: Math.round(blocked * 100),
    cValueM: Math.round(cValue * 100) / 100,
    headClearanceM: Math.round((lineYAt(screenBottom) - headTop) * 100) / 100,
  };
}

export function rateSeat(
  t: Omit<Telemetry, "rating" | "warnings" | "overallScore">,
  effectiveNeckDeg = t.verticalAngleDeg,
): SeatRating {
  if (effectiveNeckDeg > SMPTE_MAX_VERTICAL_DEG)
    return { key: "neck", labelEn: "Front / Upward", labelTh: "พอใช้ · ใกล้จอ" };
  if (Math.abs(t.horizontalAngleDeg) > MAX_OFF_AXIS_DEG)
    return { key: "offaxis", labelEn: "Side Angle", labelTh: "พอใช้ · มุมข้าง" };
  if (t.viewScore >= 80 && t.audio.score >= 78)
    return { key: "golden", labelEn: "Sweet Spot", labelTh: "มุมสมดุลที่สุด" };
  if (t.viewScore >= 68)
    return { key: "great", labelEn: "Great View", labelTh: "วิวดีมาก" };
  if (t.viewScore >= 50) return { key: "good", labelEn: "Good View", labelTh: "ใช้ได้ดี" };
  return { key: "fair", labelEn: "Fair View", labelTh: "พอใช้" };
}

export type SeatStyleFilter = "all" | "immersive" | "balanced" | "relaxed";

export function matchesSeatStyle(
  _seat: Seat,
  tel: Telemetry,
  style: SeatStyleFilter,
  aud: Auditorium,
): boolean {
  if (style === "all") return true;
  const ideal = aud.seatLayout.idealFovDeg ?? (aud.screenType === "giant" ? 62 : 42);
  if (style === "immersive") {
    return (
      Math.abs(tel.horizontalAngleDeg) <= 18 &&
      tel.fovHorizontalDeg >= ideal * 0.94 &&
      tel.verticalAngleDeg <= 24
    );
  }
  if (style === "balanced") {
    return tel.rating.key === "golden" || (tel.rating.key === "great" && tel.audio.score >= 70);
  }
  return (
    tel.verticalAngleDeg <= 10.5 &&
    Math.abs(tel.horizontalAngleDeg) <= 18 &&
    tel.fovHorizontalDeg <= ideal * 1.05
  );
}

export interface TelemetryInput {
  aud: Auditorium;
  room: RoomGeometry;
  speakers: Speaker[];
  seat: Seat;
  viewerHeightCm: number;
  frontSeat?: Seat | null;
  frontPersonCm?: number | null;
}

export function computeTelemetry(i: TelemetryInput): Telemetry {
  const { aud, room, speakers, seat } = i;
  const eye = eyePosition(seat, i.viewerHeightCm);
  const sb = aud.seatLayout.screenBottomM;
  const W = aud.screenWidthM;
  const H = aud.screenHeightM;
  const center = room.screenCenter;

  const horizDist = Math.hypot(eye[0] - center[0], eye[2] - center[2]);
  const distanceM = dist(eye, center);
  const verticalAngleDeg = Math.atan2(center[1] - eye[1], horizDist) * RAD;
  const topAngleDeg = Math.atan2(sb + H - eye[1], eye[2] - center[2]) * RAD;
  const horizontalAngleDeg = Math.atan2(eye[0] - center[0], eye[2] - center[2]) * RAD;

  const xl = screenXAt(aud, -W / 2), xr = screenXAt(aud, W / 2);
  const zl = screenZAt(aud, -W / 2);
  const fovHorizontalDeg = angleBetween(eye, [xl, eye[1], zl], [xr, eye[1], zl]);
  const fovVerticalDeg = angleBetween(eye, [eye[0], sb, 0], [eye[0], sb + H, 0]);

  const audio = computeAudio(eye, speakers, room);
  const obstruction =
    i.frontSeat && i.frontPersonCm
      ? computeObstruction(aud, eye, i.frontSeat, i.frontPersonCm)
      : null;

  // View score: FOV close to ideal, penalise neck tilt (accounting for recline/daybed pillow relief) & off-axis angle
  const neckReliefDeg =
    seat.zone === "double_sofa" ? 14 : seat.zone === "opera" ? 5 : 0;
  const effectiveNeckDeg = Math.max(0, verticalAngleDeg - neckReliefDeg);
  const ideal = aud.seatLayout.idealFovDeg ?? (aud.screenType === "giant" ? 62 : 42);
  const fovDiff = (fovHorizontalDeg - ideal) / (ideal * 0.45);
  let viewScore = 100 * Math.exp(-0.5 * fovDiff * fovDiff);
  viewScore -= Math.max(0, effectiveNeckDeg - 10) * 3.5;
  viewScore -= Math.max(0, Math.abs(horizontalAngleDeg) - 8) * 2.2;
  if (obstruction) viewScore -= obstruction.blockedPct * 0.6;
  viewScore = clamp(Math.round(viewScore), 0, 100);

  const base = {
    eye,
    distanceM: Math.round(distanceM * 10) / 10,
    verticalAngleDeg: Math.round(verticalAngleDeg * 10) / 10,
    topAngleDeg: Math.round(topAngleDeg * 10) / 10,
    horizontalAngleDeg: Math.round(horizontalAngleDeg * 10) / 10,
    fovHorizontalDeg: Math.round(fovHorizontalDeg),
    fovVerticalDeg: Math.round(fovVerticalDeg),
    audio,
    obstruction,
    viewScore,
  };

  const warnings: string[] = [];
  if (effectiveNeckDeg > SMPTE_MAX_VERTICAL_DEG)
    warnings.push(`มุมเงย ${verticalAngleDeg.toFixed(1)}° (ใกล้จอ · เหมาะกับคนชอบภาพเต็มตา)`);
  if (topAngleDeg > 35 && seat.zone !== "double_sofa")
    warnings.push(`ขอบบนจอสูง ${topAngleDeg.toFixed(0)}° (อาจต้องเงยหน้าเล็กน้อย)`);
  if (Math.abs(horizontalAngleDeg) > MAX_OFF_AXIS_DEG)
    warnings.push(`มุมด้านข้าง ${Math.abs(horizontalAngleDeg).toFixed(1)}° (มองเฉียงเข้ากลางจอ)`);
  if (fovHorizontalDeg < 30) warnings.push(`มองไกลสบายตา (FOV ${fovHorizontalDeg.toFixed(0)}°)`);
  if (obstruction && obstruction.blockedPct > 0)
    warnings.push(`ศีรษะแถวหน้าบังจอ ${obstruction.blockedPct}%`);

  const overallScore = Math.round(viewScore * 0.65 + audio.score * 0.35);
  return { ...base, overallScore, rating: rateSeat(base, effectiveNeckDeg), warnings };
}

/** Scoring every seat (empty front row) — used for heatmaps & "best seat". */
export function scoreAllSeats(
  aud: Auditorium,
  room: RoomGeometry,
  speakers: Speaker[],
  seats: Seat[],
  viewerHeightCm = 165,
): Map<string, Telemetry> {
  const m = new Map<string, Telemetry>();
  for (const s of seats) {
    m.set(s.code, computeTelemetry({ aud, room, speakers, seat: s, viewerHeightCm }));
  }
  return m;
}

/** Seat directly in front (nearest x in the previous row). */
export function findFrontSeat(seats: Seat[], seat: Seat): Seat | null {
  if (seat.rowIndex === 0) return null;
  let best: Seat | null = null;
  for (const s of seats) {
    if (s.rowIndex !== seat.rowIndex - 1) continue;
    if (!best || Math.abs(s.position[0] - seat.position[0]) < Math.abs(best.position[0] - seat.position[0]))
      best = s;
  }
  if (best && Math.abs(best.position[0] - seat.position[0]) > 0.45) return null; // aisle in front
  return best;
}
