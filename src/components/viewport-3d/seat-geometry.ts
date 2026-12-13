import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ZoneType } from "@/types/cinema";

/**
 * Procedural cinema seat geometry. Local origin = floor-level seat center,
 * seat faces -Z (toward the screen). Each builder returns two merged geometries:
 * `fabric` (upholstery) and `frame` (plastic / armrests / base), so each tier can be
 * drawn with just two InstancedMesh draw calls.
 */
export interface SeatGeometrySet {
  fabric: THREE.BufferGeometry;
  frame: THREE.BufferGeometry;
}

function box(w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) {
  const g = new THREE.BoxGeometry(w, h, d, 1, 1, 1);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  return g;
}
function cyl(rt: number, rb: number, h: number, x: number, y: number, z: number) {
  const g = new THREE.CylinderGeometry(rt, rb, h, 14, 1, true);
  g.translate(x, y, z);
  return g;
}
/** Panel hinged at its bottom edge, reclined back by `angle` rad. */
function reclined(
  w: number,
  h: number,
  d: number,
  hingeY: number,
  hingeZ: number,
  angle: number,
  lift = 0,
) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2 + lift, 0);
  g.rotateX(angle);
  g.translate(0, hingeY, hingeZ);
  return g;
}
function merge(parts: THREE.BufferGeometry[]) {
  const nonIndexed = parts.map((p) => (p.index ? p.toNonIndexed() : p));
  const m = mergeGeometries(nonIndexed, false)!;
  m.computeVertexNormals();
  parts.forEach((p) => p.dispose());
  return m;
}

/** Standard stadium seat (`normal`). */
export function standardSeat(w: number): SeatGeometrySet {
  const cw = w * 0.8;
  const recline = 0.2;
  const fabric = merge([
    box(cw, 0.12, 0.48, 0, 0.44, -0.04),
    box(cw * 0.96, 0.05, 0.1, 0, 0.47, -0.26),
    reclined(cw, 0.62, 0.11, 0.5, 0.2, recline),
    reclined(cw * 0.78, 0.18, 0.13, 0.5, 0.21, recline, 0.6),
  ]);
  const frame: THREE.BufferGeometry[] = [
    reclined(cw + 0.02, 0.82, 0.03, 0.4, 0.27, recline),
    box(w * 0.66, 0.3, 0.32, 0, 0.22, 0.04),
    box(w * 0.5, 0.06, 0.4, 0, 0.03, 0.06),
  ];
  for (const s of [-1, 1]) {
    const x = (s * w) / 2;
    frame.push(
      box(0.065, 0.05, 0.52, x, 0.66, -0.02),
      box(0.05, 0.62, 0.09, x, 0.32, 0.14),
      cyl(0.045, 0.038, 0.07, x, 0.69, -0.27),
    );
  }
  return { fabric, frame: merge(frame) };
}

/** Honeymoon single plush seat (purple fabric, taller contoured back, wider padded arms). */
export function honeymoonSeat(w: number): SeatGeometrySet {
  const cw = w * 0.82;
  const recline = 0.24;
  const fabric = merge([
    box(cw, 0.15, 0.52, 0, 0.44, -0.04),
    box(cw * 0.96, 0.06, 0.12, 0, 0.47, -0.27),
    reclined(cw, 0.68, 0.13, 0.5, 0.21, recline),
    reclined(cw * 0.84, 0.2, 0.15, 0.5, 0.22, recline, 0.66),
  ]);
  const frame: THREE.BufferGeometry[] = [
    reclined(cw + 0.03, 0.88, 0.03, 0.4, 0.29, recline),
    box(w * 0.72, 0.31, 0.38, 0, 0.21, 0.04),
    box(w * 0.56, 0.06, 0.44, 0, 0.03, 0.06),
  ];
  for (const s of [-1, 1]) {
    const x = (s * w) / 2;
    frame.push(
      box(0.09, 0.07, 0.56, x, 0.66, -0.02),
      box(0.06, 0.62, 0.11, x, 0.32, 0.14),
      cyl(0.046, 0.04, 0.07, x, 0.7, -0.28),
    );
  }
  return { fabric, frame: merge(frame) };
}

/** Premium IMAX leather-look seat (cobalt blue, winged headrest, thick cushion). */
export function premiumSeat(w: number): SeatGeometrySet {
  const cw = w * 0.82;
  const recline = 0.25;
  const fabric = merge([
    box(cw, 0.16, 0.52, 0, 0.45, -0.04),
    box(cw * 0.94, 0.07, 0.12, 0, 0.49, -0.27),
    reclined(cw, 0.7, 0.14, 0.5, 0.21, recline),
    reclined(cw * 0.88, 0.22, 0.16, 0.5, 0.22, recline, 0.68),
    // side headrest bolsters
    reclined(0.07, 0.22, 0.18, 0.5, 0.2, recline, 0.68).translate(-cw * 0.42, 0, -0.04),
    reclined(0.07, 0.22, 0.18, 0.5, 0.2, recline, 0.68).translate(cw * 0.42, 0, -0.04),
  ]);
  const frame: THREE.BufferGeometry[] = [
    reclined(cw + 0.04, 0.9, 0.035, 0.4, 0.29, recline),
    box(w * 0.72, 0.3, 0.36, 0, 0.21, 0.04),
    box(w * 0.58, 0.06, 0.46, 0, 0.03, 0.06),
  ];
  for (const s of [-1, 1]) {
    const x = (s * w) / 2;
    frame.push(
      box(0.085, 0.065, 0.56, x, 0.67, -0.02),
      box(0.06, 0.64, 0.12, x, 0.33, 0.14),
      cyl(0.046, 0.04, 0.07, x, 0.71, -0.28),
    );
  }
  return { fabric, frame: merge(frame) };
}

/** Double Sofa Bed (Theater 09 Kids-style daybed), origin at pair center (width = 2 * w). */
export function doubleSofaPair(w: number): SeatGeometrySet {
  const recline = 0.5;
  const cw = w * 0.9;
  const fabric = merge([
    // deep twin mattress bed surface extending toward the screen (-Z)
    box(cw, 0.2, 1.28, -w / 2, 0.34, -0.08),
    box(cw, 0.2, 1.28, w / 2, 0.34, -0.08),
    // rounded front mattress bolster
    box(w * 1.88, 0.14, 0.18, 0, 0.37, -0.68),
    // padded headboard backrest
    reclined(w * 1.88, 0.58, 0.16, 0.42, 0.52, recline),
    // thick angled head pillows resting on headboard
    reclined(cw * 0.84, 0.28, 0.17, 0.46, 0.42, recline + 0.14).translate(-w / 2, 0, 0),
    reclined(cw * 0.84, 0.28, 0.17, 0.46, 0.42, recline + 0.14).translate(w / 2, 0, 0),
    // cozy side pillows & center throw cushion
    box(0.22, 0.16, 0.42, -w * 0.7, 0.5, 0.24),
    box(0.22, 0.16, 0.42, w * 0.7, 0.5, 0.24),
  ]);
  const frame: THREE.BufferGeometry[] = [
    // solid upholstered bed platform base
    box(w * 2.04, 0.24, 1.38, 0, 0.12, -0.05),
    reclined(w * 1.94, 0.74, 0.04, 0.34, 0.62, recline),
  ];
  for (const s of [-1, 1]) {
    frame.push(
      box(0.15, 0.24, 1.26, s * (w - 0.03), 0.44, -0.04),
      cyl(0.05, 0.045, 0.07, s * (w - 0.03), 0.57, -0.52),
    );
  }
  return { fabric, frame: merge(frame) };
}

/** Opera Chair twin VIP recliner loveseat (`VP` rows), origin at pair center. */
export function operaPair(w: number): SeatGeometrySet {
  const recline = 0.38;
  const cw = w * 0.74;
  const fabric = merge([
    box(cw, 0.18, 0.6, -w / 2, 0.43, -0.02),
    box(cw, 0.18, 0.6, w / 2, 0.43, -0.02),
    reclined(cw, 0.76, 0.18, 0.5, 0.28, recline).translate(-w / 2, 0, 0),
    reclined(cw, 0.76, 0.18, 0.5, 0.28, recline).translate(w / 2, 0, 0),
    reclined(cw * 0.84, 0.22, 0.18, 0.5, 0.3, recline, 0.72).translate(-w / 2, 0, 0),
    reclined(cw * 0.84, 0.22, 0.18, 0.5, 0.3, recline, 0.72).translate(w / 2, 0, 0),
    // dual extended leg rests
    box(cw * 0.9, 0.1, 0.4, -w / 2, 0.35, -0.5, -0.72),
    box(cw * 0.9, 0.1, 0.4, w / 2, 0.35, -0.5, -0.72),
  ]);
  const frame: THREE.BufferGeometry[] = [
    box(w * 2.02, 0.28, 0.68, 0, 0.15, 0.02),
    // center armrest console + small snack tray
    box(0.22, 0.34, 0.76, 0, 0.5, -0.02),
    box(0.26, 0.03, 0.3, 0, 0.68, -0.24),
  ];
  for (const s of [-1, 1]) {
    const x = s * (w - 0.04);
    frame.push(
      box(0.15, 0.32, 0.78, x, 0.5, 0.02),
      cyl(0.05, 0.045, 0.08, x, 0.67, -0.3),
    );
  }
  return { fabric, frame: merge(frame) };
}

/** Single Opera / VIP recliner (used in continuous row A of GLS). */
export function operaRecliner(w: number): SeatGeometrySet {
  const recline = 0.36;
  const cw = w * 0.76;
  const fabric = merge([
    box(cw, 0.18, 0.58, 0, 0.43, -0.02),
    reclined(cw, 0.76, 0.18, 0.5, 0.28, recline),
    reclined(cw * 0.84, 0.22, 0.18, 0.5, 0.3, recline, 0.72),
    box(cw * 0.9, 0.1, 0.38, 0, 0.35, -0.48, -0.72),
  ]);
  const frame: THREE.BufferGeometry[] = [box(w * 0.84, 0.28, 0.6, 0, 0.15, 0.02)];
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.05);
    frame.push(
      box(0.12, 0.3, 0.74, x, 0.5, 0.02),
      cyl(0.045, 0.04, 0.08, x, 0.66, -0.3),
    );
  }
  return { fabric, frame: merge(frame) };
}

export function seatGeometryFor(zone: ZoneType, w: number, paired: boolean): SeatGeometrySet {
  switch (zone) {
    case "honeymoon":
      return honeymoonSeat(w);
    case "premium":
      return premiumSeat(w);
    case "double_sofa":
      return doubleSofaPair(w);
    case "opera":
      return paired ? operaPair(w) : operaRecliner(w);
    default:
      return standardSeat(w);
  }
}

export const SEAT_FABRIC_COLOR: Record<ZoneType, string> = {
  normal: "#8B1526",
  honeymoon: "#5B2188",
  double_sofa: "#243075",
  premium: "#1E3F8A",
  opera: "#991B2E",
};

export const SEAT_FABRIC_ROUGHNESS: Record<ZoneType, number> = {
  normal: 0.94,
  honeymoon: 0.9,
  double_sofa: 0.9,
  premium: 0.48,
  opera: 0.42,
};
