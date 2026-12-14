/**
 * DOO RONG (ดูโรง) — Reference Multiplex Catalog (9 Auditoriums Only)
 *
 * HOW TO RENAME OR ADD THEATERS LATER:
 *   1. Edit `displayName`, `code`, or `zones` below (and in supabase/seed.sql if using DB).
 *   2. Row order in `seatLayout.rows` is FRONT (closest to screen, top of 2D map)
 *      to BACK (highest riser / VP row, bottom of 2D map).
 *   3. To drop in a Blender .glb model for any theater, set `glbModelUrl` and `modelConfig`.
 *
 * Mirrors supabase/seed.sql & supabase/migrations/002_rangsit_9_theaters.sql.
 */
import type {
  Auditorium,
  CinemaCatalog,
  RowLayout,
  ZoneInfo,
  ZoneType,
} from "@/types/cinema";

export const SEED_IDS = {
  chain: "00000000-0000-4000-8000-000000000001",
  branch: "00000000-0000-4000-8000-000000000101",
  branchSongkhla: "00000000-0000-4000-8000-000000000102",
  t04: "00000000-0000-4000-8000-000000001004",
  t07: "00000000-0000-4000-8000-000000001007",
  t08: "00000000-0000-4000-8000-000000001008",
  t09: "00000000-0000-4000-8000-000000001009",
  t10: "00000000-0000-4000-8000-000000001010",
  t14: "00000000-0000-4000-8000-000000001014",
  t15: "00000000-0000-4000-8000-000000001015",
  imax: "00000000-0000-4000-8000-000000001101",
  gls: "00000000-0000-4000-8000-000000001102",
  sk01: "00000000-0000-4000-8000-000000002001",
  sk02: "00000000-0000-4000-8000-000000002002",
  sk03: "00000000-0000-4000-8000-000000002003",
  sk04: "00000000-0000-4000-8000-000000002004",
  sk05: "00000000-0000-4000-8000-000000002005",
} as const;

const BASE_ZONES: Partial<Record<ZoneType, ZoneInfo>> = {
  normal: { labelTh: "ที่นั่งปกติ", labelEn: "Normal" },
  honeymoon: { labelTh: "ฮันนีมูน", labelEn: "Honeymoon" },
  double_sofa: { labelTh: "ดับเบิลโซฟา (คู่)", labelEn: "Double Sofa" },
  premium: { labelTh: "พรีเมียม", labelEn: "Premium" },
  opera: { labelTh: "โอเปร่าแชร์ (VIP)", labelEn: "Opera Chair" },
};

const zonesWith = (
  overrides: Partial<Record<ZoneType, ZoneInfo>> = {},
): Partial<Record<ZoneType, ZoneInfo>> => ({
  ...BASE_ZONES,
  ...overrides,
});

/** Helper: expands string of row letters (e.g. "ONMLKJIH") into RowLayout entries. */
const rows = (
  labels: string,
  zone: ZoneType,
  blocks: number[],
  extra: Partial<RowLayout> = {},
): RowLayout[] => labels.split("").map((label) => ({ label, zone, blocks, ...extra }));

// ── 1. Theater 04 (Ref: Theater 4) — VP + A–O (16 rows) ────────────────────
const theater04: Auditorium = {
  id: SEED_IDS.t04,
  branchId: SEED_IDS.branch,
  code: "T04",
  displayName: "Theater 04 (Ref: Theater 4)", // TODO: Rename to official theater title
  screenType: "standard",
  screenWidthM: 15.6,
  screenHeightM: 6.5,
  screenCurveRadiusM: null,
  distanceToFirstRowM: 5.8,
  rowPitchM: 1.08,
  riserHeightM: 0.36,
  glbModelUrl: null,
  modelConfig: null,
  seatLayout: {
    aisleWidthM: 1.1,
    sideAisleWidthM: 1.2,
    screenBottomM: 1.05,
    flatFrontRows: 1,
    backSpaceM: 1.8,
    idealFovDeg: 50,
    soundSystem: "dolby-7.1",
    zones: zonesWith(),
    rows: [
      ...rows("ONMLKJIH", "normal", [22]),
      { label: "G", zone: "normal", blocks: [22], gapBeforeM: 1.4 },
      ...rows("FED", "normal", [22]),
      ...rows("CBA", "honeymoon", [22]),
      {
        label: "VP",
        zone: "opera",
        blocks: [2, 2, 2, 2, 2, 2],
        gapBeforeM: 0.85,
        extraRiseM: 0.36,
        pitchM: 1.7,
        seatWidthM: 0.72,
        blockGapM: 0.72,
      },
    ],
  },
};

// ── 2. Theater 07 (Ref: Theater 7) — A–M (13 rows) ─────────────────────────
const theater07: Auditorium = {
  id: SEED_IDS.t07,
  branchId: SEED_IDS.branch,
  code: "T07",
  displayName: "Theater 07 (Ref: Theater 7)", // TODO: Rename to official theater title
  screenType: "standard",
  screenWidthM: 10.4,
  screenHeightM: 5.6,
  screenCurveRadiusM: null,
  distanceToFirstRowM: 4.8,
  rowPitchM: 1.05,
  riserHeightM: 0.34,
  glbModelUrl: null,
  modelConfig: null,
  seatLayout: {
    aisleWidthM: 1.0,
    sideAisleWidthM: 1.15,
    screenBottomM: 1.7,
    flatFrontRows: 1,
    backSpaceM: 1.6,
    idealFovDeg: 46,
    soundSystem: "dolby-7.1",
    zones: zonesWith(),
    rows: [
      ...rows("MLKJI", "normal", [11]),
      { label: "H", zone: "normal", blocks: [11], gapBeforeM: 1.35 },
      ...rows("GFEDC", "normal", [11]),
      ...rows("BA", "honeymoon", [11]),
    ],
  },
};

// ── 3. Theater 08 (Ref: Theater 8) — A–K (11 rows) ─────────────────────────
const theater08: Auditorium = {
  id: SEED_IDS.t08,
  branchId: SEED_IDS.branch,
  code: "T08",
  displayName: "Theater 08 (Ref: Theater 8)", // TODO: Rename to official theater title
  screenType: "standard",
  screenWidthM: 12.6,
  screenHeightM: 5.3,
  screenCurveRadiusM: null,
  distanceToFirstRowM: 5.1,
  rowPitchM: 1.06,
  riserHeightM: 0.35,
  glbModelUrl: null,
  modelConfig: null,
  seatLayout: {
    aisleWidthM: 1.0,
    sideAisleWidthM: 1.15,
    screenBottomM: 1.0,
    flatFrontRows: 1,
    backSpaceM: 1.6,
    idealFovDeg: 48,
    soundSystem: "dolby-7.1",
    zones: zonesWith(),
    rows: [
      ...rows("KJI", "normal", [16]),
      { label: "H", zone: "normal", blocks: [16], gapBeforeM: 1.35 },
      ...rows("GFEDC", "normal", [16]),
      ...rows("BA", "honeymoon", [16]),
    ],
  },
};

// ── 4. Theater 09 (Ref: Theater 9 / Kids-style) — A–K (11 rows) ────────────
const theater09: Auditorium = {
  id: SEED_IDS.t09,
  branchId: SEED_IDS.branch,
  code: "T09",
  displayName: "Theater 09 (Ref: Theater 9 / Kids-style)", // TODO: Rename to official theater title
  screenType: "standard",
  screenWidthM: 13.8,
  screenHeightM: 5.8,
  screenCurveRadiusM: null,
  distanceToFirstRowM: 5.8,
  rowPitchM: 1.08,
  riserHeightM: 0.34,
  glbModelUrl: null,
  modelConfig: null,
  seatLayout: {
    aisleWidthM: 1.0,
    sideAisleWidthM: 1.2,
    screenBottomM: 1.0,
    flatFrontRows: 1,
    backSpaceM: 1.6,
    idealFovDeg: 48,
    soundSystem: "kids-7.1",
    isKidsCinema: true,
    zones: zonesWith({
      double_sofa: { labelTh: "โซฟาเบด (เตียงนอนคู่)", labelEn: "Sofa Bed" },
    }),
    rows: [
      ...rows("KJ", "double_sofa", [2, 2, 2, 2, 2, 2], {
        seatWidthM: 0.62,
        blockGapM: 0.44,
        pitchM: 1.85,
        align: "left",
      }),
      {
        label: "I",
        zone: "double_sofa",
        blocks: [2, 2, 2, 2, 2, 2, 2],
        seatWidthM: 0.62,
        blockGapM: 0.44,
        pitchM: 1.85,
        align: "left",
      },
      { label: "H", zone: "normal", blocks: [17], gapBeforeM: 1.4, align: "left" },
      ...rows("GFE", "normal", [17], { align: "left" }),
      { label: "D", zone: "normal", blocks: [19], align: "left" },
      ...rows("CBA", "honeymoon", [19], { align: "left" }),
    ],
  },
};

// ── 5. Theater 14 (Ref: Theater 14) — A–K (11 rows) ────────────────────────
const theater14: Auditorium = {
  id: SEED_IDS.t14,
  branchId: SEED_IDS.branch,
  code: "T14",
  displayName: "Theater 14 (Ref: Theater 14)", // TODO: Rename to official theater title
  screenType: "standard",
  screenWidthM: 12.6,
  screenHeightM: 5.3,
  screenCurveRadiusM: null,
  distanceToFirstRowM: 5.1,
  rowPitchM: 1.06,
  riserHeightM: 0.35,
  glbModelUrl: null,
  modelConfig: null,
  seatLayout: {
    aisleWidthM: 1.0,
    sideAisleWidthM: 1.15,
    screenBottomM: 1.0,
    flatFrontRows: 1,
    backSpaceM: 1.6,
    idealFovDeg: 48,
    soundSystem: "dolby-7.1",
    zones: zonesWith(),
    rows: [
      ...rows("KJI", "normal", [16]),
      { label: "H", zone: "normal", blocks: [16], gapBeforeM: 1.35 },
      ...rows("GFEDC", "normal", [16]),
      ...rows("BA", "honeymoon", [16]),
    ],
  },
};

// ── 6. Theater 15 (Ref: Theater 15) — A–N (14 rows) ────────────────────────
const theater15: Auditorium = {
  id: SEED_IDS.t15,
  branchId: SEED_IDS.branch,
  code: "T15",
  displayName: "Theater 15 (Ref: Theater 15)", // TODO: Rename to official theater title
  screenType: "standard",
  screenWidthM: 15.0,
  screenHeightM: 6.3,
  screenCurveRadiusM: null,
  distanceToFirstRowM: 5.6,
  rowPitchM: 1.08,
  riserHeightM: 0.37,
  glbModelUrl: null,
  modelConfig: null,
  seatLayout: {
    aisleWidthM: 1.1,
    sideAisleWidthM: 1.2,
    screenBottomM: 1.05,
    flatFrontRows: 1,
    backSpaceM: 1.7,
    idealFovDeg: 50,
    soundSystem: "dolby-7.1",
    zones: zonesWith(),
    rows: [
      ...rows("NMLKJI", "normal", [20]),
      { label: "H", zone: "normal", blocks: [20], gapBeforeM: 1.4 },
      ...rows("GFED", "normal", [20]),
      ...rows("CBA", "honeymoon", [20]),
    ],
  },
};

// ── 5. Theater 10 (Ref: Theater 10) — A–K (11 rows) ────────────────────────
const theater10: Auditorium = {
  id: SEED_IDS.t10,
  branchId: SEED_IDS.branch,
  code: "T10",
  displayName: "Theater 10 (Ref: Theater 10)", // TODO: Rename to official theater title
  screenType: "standard",
  screenWidthM: 12.6,
  screenHeightM: 5.3,
  screenCurveRadiusM: null,
  distanceToFirstRowM: 5.1,
  rowPitchM: 1.05,
  riserHeightM: 0.35,
  glbModelUrl: null,
  modelConfig: null,
  seatLayout: {
    aisleWidthM: 1.0,
    sideAisleWidthM: 1.15,
    screenBottomM: 1.0,
    flatFrontRows: 1,
    backSpaceM: 1.6,
    idealFovDeg: 47,
    soundSystem: "dolby-7.1",
    zones: zonesWith(),
    rows: [
      ...rows("KJI", "normal", [16]),
      { label: "H", zone: "normal", blocks: [16], gapBeforeM: 1.35 },
      ...rows("GFEDC", "normal", [16]),
      ...rows("BA", "honeymoon", [16]),
    ],
  },
};

// ── 8. IMAX Laser Ref (Ref: IMAX) — VP + A–O (16 rows) ─────────────────────
const theaterImax: Auditorium = {
  id: SEED_IDS.imax,
  branchId: SEED_IDS.branch,
  code: "IMAX",
  displayName: "IMAX Laser Ref (Ref: IMAX)", // TODO: Rename to official theater title
  screenType: "giant",
  screenWidthM: 20.3,
  screenHeightM: 10.7,
  screenCurveRadiusM: 78,
  distanceToFirstRowM: 6.8,
  rowPitchM: 1.08,
  riserHeightM: 0.48,
  glbModelUrl: null, // Drop in Blender .glb e.g. "/models/rangsit-imax.glb"
  modelConfig: null,
  seatLayout: {
    aisleWidthM: 1.5,
    sideAisleWidthM: 1.3,
    screenBottomM: 0.65,
    flatFrontRows: 1,
    backSpaceM: 1.8,
    idealFovDeg: 64,
    acousticCenter: [0, 17.2],
    soundSystem: "imax-12ch",
    leatherNormalSeats: true,
    zones: zonesWith(),
    rows: [
      { label: "O", zone: "normal", blocks: [11, 11] },
      { label: "N", zone: "normal", blocks: [13, 13] },
      { label: "M", zone: "normal", blocks: [15, 15] },
      ...rows("LKJIH", "normal", [16, 16]),
      { label: "G", zone: "normal", blocks: [16, 16], gapBeforeM: 1.45 },
      ...rows("FED", "normal", [16, 16]),
      ...rows("CBA", "premium", [15, 15]),
      {
        label: "VP",
        zone: "opera",
        blocks: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2],
        gapBeforeM: 0.9,
        extraRiseM: 0.42,
        pitchM: 1.75,
        seatWidthM: 0.72,
        blockGapM: 0.56,
      },
    ],
  },
};

// ── 9. GLS Ref (Ref: GLS) — VP + A–O (16 rows) ─────────────────────────────
const theaterGls: Auditorium = {
  id: SEED_IDS.gls,
  branchId: SEED_IDS.branch,
  code: "GLS",
  displayName: "GLS Ref (Ref: GLS)", // TODO: Rename to official theater title
  screenType: "giant",
  screenWidthM: 19.6,
  screenHeightM: 8.2,
  screenCurveRadiusM: 95,
  distanceToFirstRowM: 6.4,
  rowPitchM: 1.1,
  riserHeightM: 0.42,
  glbModelUrl: null,
  modelConfig: null,
  seatLayout: {
    aisleWidthM: 2.4,
    sideAisleWidthM: 1.3,
    screenBottomM: 0.85,
    flatFrontRows: 1,
    backSpaceM: 1.8,
    idealFovDeg: 58,
    acousticCenter: [0, 16.5],
    soundSystem: "dolby-7.1",
    zones: zonesWith(),
    rows: [
      ...rows("ONMLKJIH", "normal", [13, 13]),
      { label: "G", zone: "normal", blocks: [13, 13], gapBeforeM: 1.45 },
      ...rows("FED", "normal", [13, 13]),
      ...rows("CB", "honeymoon", [13, 13]),
      { label: "A", zone: "honeymoon", blocks: [30], seatWidthM: 0.58, pitchM: 1.2 },
      {
        label: "VP",
        zone: "opera",
        blocks: [2, 2, 2, 2, 2, 2, 2, 2, 2],
        gapBeforeM: 0.85,
        extraRiseM: 0.38,
        pitchM: 1.75,
        seatWidthM: 0.74,
        blockGapM: 0.52,
      },
    ],
  },
};

// ── Branch 2: Songkhla Complex (Ref: Songkhla-01) — 5 Auditoriums × 259 Seats ──
function makeSongkhlaTheater(id: string, num: number, format: "flat" | "scope"): Auditorium {
  const code = `T0${num}`;
  const isFlat = format === "flat";
  return {
    id,
    branchId: SEED_IDS.branchSongkhla,
    code,
    displayName: isFlat
      ? `Theater 0${num} (Ref: Flat Laser)`
      : `Theater 0${num} (Ref: Scope)`,
    screenType: "standard",
    screenWidthM: isFlat ? 12.6 : 14.8,
    screenHeightM: isFlat ? 6.8 : 6.2,
    screenCurveRadiusM: null,
    distanceToFirstRowM: 5.4,
    rowPitchM: 1.08,
    riserHeightM: 0.36,
    glbModelUrl: null,
    modelConfig: null,
    seatLayout: {
      aisleWidthM: 1.1,
      sideAisleWidthM: 1.2,
      screenBottomM: 1.05,
      flatFrontRows: 1,
      backSpaceM: 1.7,
      idealFovDeg: isFlat ? 48 : 50,
      soundSystem: "dolby-7.1",
      zones: zonesWith(),
      rows: [
        ...rows("MLKJI", "normal", [20], { align: "left" }),
        { label: "H", zone: "normal", blocks: [20], gapBeforeM: 1.4, align: "left" },
        ...rows("GFEDC", "normal", [20], { align: "left" }),
        { label: "B", zone: "honeymoon", blocks: [20], align: "left" },
        { label: "A", zone: "honeymoon", blocks: [19], align: "left" },
      ],
    },
  };
}

const songkhlaAuditoriums: Auditorium[] = [
  makeSongkhlaTheater(SEED_IDS.sk01, 1, "flat"),
  makeSongkhlaTheater(SEED_IDS.sk02, 2, "flat"),
  makeSongkhlaTheater(SEED_IDS.sk03, 3, "scope"),
  makeSongkhlaTheater(SEED_IDS.sk04, 4, "scope"),
  makeSongkhlaTheater(SEED_IDS.sk05, 5, "scope"),
];

export const SEED_CATALOG: CinemaCatalog = {
  source: "seed",
  chain: {
    id: SEED_IDS.chain,
    slug: "cineplex-th",
    displayName: "CinePlex TH (Template A)", // TODO: Replace with official brand name in DB/config
    placeholderNote: "White-label placeholder — not affiliated with any cinema brand.",
  },
  branches: [
    {
      id: SEED_IDS.branch,
      chainId: SEED_IDS.chain,
      slug: "rangsit-01",
      displayName: "Rangsit Flagship Complex (Ref: Rangsit-01)", // TODO: Update branch name
      locationArea: "Rangsit, Pathum Thani",
      placeholderNote: "Layout modeled on the 9 reference auditorium layouts.",
      isActive: true,
      auditoriums: [
        theaterImax,
        theaterGls,
        theater04,
        theater07,
        theater08,
        theater09,
        theater10,
        theater14,
        theater15,
      ],
    },
    {
      id: SEED_IDS.branchSongkhla,
      chainId: SEED_IDS.chain,
      slug: "songkhla-01",
      displayName: "Songkhla Complex (Ref: Songkhla-01)", // TODO: Update branch name
      locationArea: "Songkhla",
      placeholderNote:
        "Layout modeled on 5 reference 259-seat auditoriums (T01–T02 Flat, T03–T05 Scope).",
      isActive: true,
      auditoriums: songkhlaAuditoriums,
    },
  ],
};
