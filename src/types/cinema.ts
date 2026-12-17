/**
 * DOO RONG (ดูโรง) — Core domain types.
 *
 * WORLD COORDINATE SYSTEM (meters) — shared by the procedural engine AND any
 * Blender .glb drop-in model (see ModelConfig):
 *   - Origin (0,0,0): floor level at the horizontal center of the screen wall.
 *   - +X: to the audience's RIGHT when facing the screen.
 *   - +Y: up.
 *   - +Z: from the screen toward the back wall (audience faces -Z).
 *   - The screen's center line sits on z = 0 (curved screens bow toward +Z at the edges).
 */

export type Vec3 = [number, number, number];

export type ScreenType = "standard" | "giant";

/** Seat zone / tier across the 9 reference auditoriums. */
export type ZoneType = "normal" | "premium" | "honeymoon" | "double_sofa" | "opera";

export type AspectRatio = "2.39" | "1.90" | "1.85";
export type ScreenContentMode = "movie" | "test";
export type SoundSystem = "imax-12ch" | "dolby-7.1" | "kids-7.1";

export interface CinemaChain {
  id: string;
  slug: string;
  displayName: string;
  placeholderNote: string | null;
}

export interface Branch {
  id: string;
  chainId: string;
  slug: string;
  displayName: string;
  locationArea: string | null;
  placeholderNote: string | null;
  isActive: boolean;
}

/** One row in the compact seat layout JSON (stored in auditoriums.seat_layout_json). */
export interface RowLayout {
  /** Row letter, e.g. "A" (closest to the screen). */
  label: string;
  zone: ZoneType;
  /**
   * Seat counts per block from LEFT to RIGHT (audience view). Blocks are separated
   * by aisles (or `blockGapM` when grouping sofas). A 0 keeps the aisle structure
   * but leaves the block empty.
   */
  blocks: number[];
  /** Override seat width (m). Defaults by zone. */
  seatWidthM?: number;
  /** Override row depth / pitch (m). Defaults to auditorium.rowPitchM. */
  pitchM?: number;
  /** Extra horizontal cross-aisle walkway directly in front of this row (m). */
  gapBeforeM?: number;
  /** Extra platform elevation (m) above standard riser step (e.g. elevated VIP rows). */
  extraRiseM?: number;
  /** Per-row horizontal gap between seat blocks (m). Does not alter vertical aisles. */
  blockGapM?: number;
  /** Horizontal row alignment relative to the widest row (default "center"). */
  align?: "center" | "left";
}

export interface ZoneInfo {
  labelTh: string;
  labelEn: string;
  /** Optional reference price (THB). */
  priceThb?: number;
}

export interface SeatLayout {
  /** Width of inner aisles between blocks (m). */
  aisleWidthM: number;
  /** Width of the walkway between the outer blocks and side walls (m). */
  sideAisleWidthM: number;
  /** Height of the screen's bottom edge above the front floor (m). */
  screenBottomM: number;
  /** Number of front rows that sit on the flat floor before risers begin. */
  flatFrontRows?: number;
  /** Extra space behind the last row (m). */
  backSpaceM?: number;
  /** Optional acoustic reference point [x, z]. Defaults to 2/3 room depth on center line. */
  acousticCenter?: [number, number];
  /** Ideal horizontal field-of-view (deg) for this screen format. */
  idealFovDeg?: number;
  /** Hall audio system profile (used for speaker arrays & HUD labels). */
  soundSystem?: SoundSystem;
  /** Brighter ambient lighting + kids play zone in 3D. */
  isKidsCinema?: boolean;
  /** Leather upholstery for Normal seats (e.g. IMAX). */
  leatherNormalSeats?: boolean;
  zones?: Partial<Record<ZoneType, ZoneInfo>>;
  rows: RowLayout[];
}

/** Configuration for a Blender .glb drop-in model. */
export interface ModelConfig {
  /** Uniform scale applied to the glTF scene to convert to meters. */
  scale?: number;
  /** Translation applied after scaling, so the model's origin matches the world origin. */
  offset?: Vec3;
  /** Rotation around Y (radians) applied to the model. */
  rotationY?: number;
  /** Use Draco decoding for compressed meshes. Default true. */
  draco?: boolean;
  /**
   * Optional per-seat anchors: seat code -> floor-level seat center [x,y,z] in WORLD
   * coordinates. When provided they override procedural seat positions so the
   * camera lands exactly in the modelled seat.
   */
  seatAnchors?: Record<string, Vec3>;
}

export interface Auditorium {
  id: string;
  branchId: string;
  code: string;
  displayName: string;
  screenType: ScreenType;
  screenWidthM: number;
  screenHeightM: number;
  /** Radius of screen curvature (m). null = flat screen. */
  screenCurveRadiusM: number | null;
  distanceToFirstRowM: number;
  rowPitchM: number;
  riserHeightM: number;
  glbModelUrl: string | null;
  modelConfig: ModelConfig | null;
  seatLayout: SeatLayout;
}

export interface BranchWithAuditoriums extends Branch {
  auditoriums: Auditorium[];
}

export interface CinemaCatalog {
  chain: CinemaChain;
  branches: BranchWithAuditoriums[];
  source: "supabase" | "seed";
}

/** A fully-resolved seat with world coordinates (derived from the layout). */
export interface Seat {
  /** e.g. "H12" */
  code: string;
  rowLabel: string;
  rowIndex: number;
  /** 1-based number counted from the LEFT (audience view). */
  number: number;
  /** Index within its row (0-based, left to right). */
  indexInRow: number;
  zone: ZoneType;
  blockIndex: number;
  widthM: number;
  /** For paired sofas (double_sofa / VP opera pairs): 0 = left seat, 1 = right seat. */
  pairSide?: 0 | 1;
  /** Floor-level seat center in world space. */
  position: Vec3;
  /** Depth of the row (m). */
  rowDepthM: number;
}

export interface RowGeometry {
  label: string;
  index: number;
  zone: ZoneType;
  /** Front edge z of the row platform. */
  zFront: number;
  /** z of seat centers. */
  zSeat: number;
  depthM: number;
  floorY: number;
  /** Cross-aisle walkway depth directly in front of this row (m). */
  gapBeforeM: number;
}

/** Derived geometry for the whole room. */
export interface RoomGeometry {
  widthM: number;
  depthM: number;
  ceilingM: number;
  rows: RowGeometry[];
  /** x-ranges [minX, maxX] of aisles (inner + side). */
  aisles: [number, number][];
  screenCenter: Vec3;
  acousticCenter: Vec3;
}

export type FrontRowMode = "empty" | "average" | "tall" | "custom";
export type CameraMode = "pov" | "overview";

export interface SimulatorSettings {
  viewerHeightCm: number;
  frontRowMode: FrontRowMode;
  frontPersonHeightCm: number;
  frontPhoneGlare: boolean;
  houseLightsOn: boolean;
  cameraMode: CameraMode;
  aspect: AspectRatio;
  screenMode: ScreenContentMode;
  showSpeakers: boolean;
  fovDeg: number;
}

/** Camera point-of-view for a seat. */
export interface CameraPOV {
  eye: Vec3;
  target: Vec3;
}

export type SpeakerChannel = "L" | "C" | "R" | "LFE" | "Ls" | "Rs" | "Bs" | "Top";

export interface Speaker {
  id: string;
  channel: SpeakerChannel;
  position: Vec3;
}

export type RatingKey = "golden" | "great" | "good" | "neck" | "offaxis" | "fair";

export interface SeatRating {
  key: RatingKey;
  labelEn: string;
  labelTh: string;
}

export interface AudioBalance {
  /** Left share of L+R power (%). */
  leftPct: number;
  rightPct: number;
  /** Share of total acoustic power by group (%). */
  frontPct: number;
  surroundPct: number;
  heightPct: number;
  /** 0-100 sweet-spot score. */
  score: number;
}

export interface Obstruction {
  /** Fraction of screen height hidden behind the head in front (0-100 %). */
  blockedPct: number;
  /** Classic C-value (m): sightline clearance above the front viewer's eye. */
  cValueM: number;
  /** Clearance over the top of the head in front (m) to the bottom screen edge. */
  headClearanceM: number;
}

export interface Telemetry {
  eye: Vec3;
  distanceM: number;
  /** Vertical angle up to screen center (deg, +up). */
  verticalAngleDeg: number;
  /** Vertical angle up to the TOP of the screen (deg). */
  topAngleDeg: number;
  /** Off-axis angle to screen center (deg, signed: + = screen center is to your left). */
  horizontalAngleDeg: number;
  fovHorizontalDeg: number;
  fovVerticalDeg: number;
  audio: AudioBalance;
  obstruction: Obstruction | null;
  viewScore: number;
  overallScore: number;
  rating: SeatRating;
  warnings: string[];
}
