import type {
  AspectRatio,
  Auditorium,
  RoomGeometry,
  RowGeometry,
  Seat,
  SoundSystem,
  Speaker,
  Vec3,
  ZoneType,
} from "@/types/cinema";

/** Default seat widths (center-to-center, m) by zone. */
export const DEFAULT_SEAT_WIDTH: Record<ZoneType, number> = {
  normal: 0.56,
  premium: 0.58,
  honeymoon: 0.58,
  double_sofa: 0.62,
  opera: 0.74,
};

export const SEAT_CUSHION_HEIGHT_M = 0.45;

function rowWidth(blocks: number[], seatW: number, gapW: number) {
  const seats = blocks.reduce((a, b) => a + b, 0);
  return seats * seatW + Math.max(0, blocks.length - 1) * gapW;
}

/**
 * Derive the full room geometry (row platforms, aisles, room size) from
 * the compact layout. Pure & deterministic so server/client agree.
 */
export function buildRoom(aud: Auditorium): RoomGeometry {
  const L = aud.seatLayout;
  const flat = Math.max(1, L.flatFrontRows ?? 1);
  const rows: RowGeometry[] = [];
  let z = aud.distanceToFirstRowM - aud.rowPitchM * 0.45; // front edge of closest row platform
  let extraRise = 0;
  L.rows.forEach((r, i) => {
    const gapBefore = r.gapBeforeM ?? 0;
    z += gapBefore;
    const depth = r.pitchM ?? aud.rowPitchM;
    const rowExtra =
      r.extraRiseM !== undefined
        ? r.extraRiseM
        : r.label === "VP" && i > 0
          ? aud.riserHeightM * 0.9
          : 0;
    extraRise += rowExtra;
    const floorY = Math.max(0, i - (flat - 1)) * aud.riserHeightM + extraRise;
    rows.push({
      label: r.label,
      index: i,
      zone: r.zone,
      zFront: z,
      zSeat: z + depth * 0.45,
      depthM: depth,
      floorY,
      gapBeforeM: gapBefore,
    });
    z += depth;
  });
  const depthM = z + (L.backSpaceM ?? 1.6);

  // Widest row decides room width
  let maxRow = 0;
  L.rows.forEach((r) => {
    const w = rowWidth(
      r.blocks,
      r.seatWidthM ?? DEFAULT_SEAT_WIDTH[r.zone],
      r.blockGapM ?? L.aisleWidthM,
    );
    maxRow = Math.max(maxRow, w);
  });
  const widthM = Math.max(aud.screenWidthM + 3, maxRow + 2 * L.sideAisleWidthM);

  // Vertical aisles — computed from standard rows (ignoring sofa/opera pair gaps)
  const stdRows = L.rows.filter((r) => r.blockGapM === undefined);
  const pool = stdRows.length ? stdRows : L.rows;
  const ref = [...pool].sort((a, b) => {
    const multiDiff = (b.blocks.length > 1 ? 1 : 0) - (a.blocks.length > 1 ? 1 : 0);
    if (multiDiff !== 0) return multiDiff;
    return (
      rowWidth(b.blocks, b.seatWidthM ?? DEFAULT_SEAT_WIDTH[b.zone], L.aisleWidthM) -
      rowWidth(a.blocks, a.seatWidthM ?? DEFAULT_SEAT_WIDTH[a.zone], L.aisleWidthM)
    );
  })[0];
  const aisles: [number, number][] = [];
  if (ref) {
    const sw = ref.seatWidthM ?? DEFAULT_SEAT_WIDTH[ref.zone];
    let x = -rowWidth(ref.blocks, sw, L.aisleWidthM) / 2;
    aisles.push([-widthM / 2, x]);
    ref.blocks.forEach((n, bi) => {
      x += n * sw;
      if (bi < ref.blocks.length - 1) {
        aisles.push([x, x + L.aisleWidthM]);
        x += L.aisleWidthM;
      }
    });
    aisles.push([x, widthM / 2]);
  }

  const last = rows[rows.length - 1];
  const ceilingM = Math.max(
    L.screenBottomM + aud.screenHeightM + 1.8,
    (last?.floorY ?? 0) + 3.4,
  );

  const screenCenter: Vec3 = [0, L.screenBottomM + aud.screenHeightM / 2, 0];
  const ac = L.acousticCenter ?? [0, depthM * (2 / 3)];
  const acRow = rows.reduce((best, r) =>
    Math.abs(r.zSeat - ac[1]) < Math.abs(best.zSeat - ac[1]) ? r : best,
  rows[0]);
  const acousticCenter: Vec3 = [ac[0], (acRow?.floorY ?? 0) + 1.2, ac[1]];

  return { widthM, depthM, ceilingM, rows, aisles, screenCenter, acousticCenter };
}

/** Floor height at an arbitrary z (follows the stadium risers). */
export function floorAt(room: RoomGeometry, z: number): number {
  let y = 0;
  for (const r of room.rows) if (z >= r.zFront) y = r.floorY;
  return y;
}

/** Expand the compact layout into concrete seats with world positions. */
export function buildSeats(aud: Auditorium, room: RoomGeometry = buildRoom(aud)): Seat[] {
  const L = aud.seatLayout;
  const anchors = aud.glbModelUrl ? aud.modelConfig?.seatAnchors : undefined;
  let maxRow = 0;
  L.rows.forEach((r) => {
    const w = rowWidth(
      r.blocks,
      r.seatWidthM ?? DEFAULT_SEAT_WIDTH[r.zone],
      r.blockGapM ?? L.aisleWidthM,
    );
    maxRow = Math.max(maxRow, w);
  });

  const seats: Seat[] = [];
  L.rows.forEach((r, ri) => {
    const geo = room.rows[ri];
    const sw = r.seatWidthM ?? DEFAULT_SEAT_WIDTH[r.zone];
    const gapW = r.blockGapM ?? L.aisleWidthM;
    const rw = rowWidth(r.blocks, sw, gapW);
    let x = r.align === "left" ? -maxRow / 2 : -rw / 2;
    let num = 1;
    let idx = 0;
    r.blocks.forEach((count, bi) => {
      const isPaired = r.zone === "double_sofa" || (r.zone === "opera" && count === 2);
      for (let s = 0; s < count; s++) {
        const code = `${r.label}${num}`;
        const anchor = anchors?.[code];
        seats.push({
          code,
          rowLabel: r.label,
          rowIndex: ri,
          number: num,
          indexInRow: idx,
          zone: r.zone,
          blockIndex: bi,
          widthM: sw,
          pairSide: isPaired ? ((s % 2) as 0 | 1) : undefined,
          position: anchor ?? [x + sw / 2, geo.floorY, geo.zSeat],
          rowDepthM: geo.depthM,
        });
        x += sw;
        num++;
        idx++;
      }
      x += gapW;
    });
  });
  return seats;
}

export function resolveSoundSystem(aud: Auditorium): SoundSystem {
  if (aud.seatLayout.soundSystem) return aud.seatLayout.soundSystem;
  if (aud.code === "IMAX") return "imax-12ch";
  if (aud.code === "T09") return "kids-7.1";
  return "dolby-7.1";
}

export function soundSystemLabel(sys: SoundSystem): { short: string; full: string } {
  switch (sys) {
    case "imax-12ch":
      return { short: "IMAX 12-CH", full: "IMAX 12-CH Sound" };
    case "kids-7.1":
      return { short: "Kids 7.1", full: "Kids 7.1 (เสียง -20%)" };
    default:
      return { short: "Dolby 7.1", full: "Dolby Surround 7.1" };
  }
}

export function resolveScreenFormat(aud: Auditorium): { aspect: AspectRatio; labelTh: string } {
  if (aud.code === "IMAX") return { aspect: "1.90", labelTh: "จอ IMAX 1.90:1" };
  const ratio = aud.screenWidthM / Math.max(0.1, aud.screenHeightM);
  if (ratio <= 2.05) return { aspect: "1.85", labelTh: "จอ Flat 1.85:1" };
  return { aspect: "2.39", labelTh: "จอ Scope 2.39:1" };
}

export function isKidsAuditorium(aud: Auditorium): boolean {
  return Boolean(aud.seatLayout.isKidsCinema || aud.code === "T09");
}

export function usesLeatherNormalSeats(aud: Auditorium): boolean {
  return Boolean(aud.seatLayout.leatherNormalSeats || aud.code === "IMAX");
}

/** Speaker placement used by both the 3D renderer and the acoustic model. */
export function buildSpeakers(aud: Auditorium, room: RoomGeometry): Speaker[] {
  const W = aud.screenWidthM;
  const yScreen = aud.seatLayout.screenBottomM + aud.screenHeightM * 0.55;
  const hasHeightChannels = resolveSoundSystem(aud) === "imax-12ch";
  const sp: Speaker[] = [
    { id: "L", channel: "L", position: [-W * 0.36, yScreen, -0.6] },
    { id: "C", channel: "C", position: [0, yScreen, -0.6] },
    { id: "R", channel: "R", position: [W * 0.36, yScreen, -0.6] },
    { id: "LFE1", channel: "LFE", position: [-W * 0.18, 0.8, -0.8] },
    { id: "LFE2", channel: "LFE", position: [W * 0.18, 0.8, -0.8] },
  ];
  const halfW = room.widthM / 2 - 0.2;
  const zStart = room.depthM * 0.3;
  const zEnd = room.depthM - 1.2;
  const n = Math.max(3, Math.round((zEnd - zStart) / 3));
  for (let i = 0; i < n; i++) {
    const z = zStart + ((zEnd - zStart) * i) / (n - 1);
    const y = floorAt(room, z) + 3.1;
    sp.push({ id: `Ls${i}`, channel: "Ls", position: [-halfW, y, z] });
    sp.push({ id: `Rs${i}`, channel: "Rs", position: [halfW, y, z] });
  }
  const back = room.rows[room.rows.length - 1]?.floorY ?? 0;
  const nb = 4;
  for (let i = 0; i < nb; i++) {
    const x = -room.widthM * 0.3 + (room.widthM * 0.6 * i) / (nb - 1);
    sp.push({ id: `Bs${i}`, channel: "Bs", position: [x, back + 3.0, room.depthM - 0.2] });
  }
  if (hasHeightChannels) {
    const nt = Math.max(4, Math.round(room.depthM / 4));
    for (let i = 0; i < nt; i++) {
      const z = room.depthM * 0.12 + ((room.depthM * 0.82) * i) / (nt - 1);
      for (const side of [-1, 1]) {
        sp.push({
          id: `Top${side}_${i}`,
          channel: "Top",
          position: [side * room.widthM * 0.24, room.ceilingM - 0.25, z],
        });
      }
    }
  }
  return sp;
}
