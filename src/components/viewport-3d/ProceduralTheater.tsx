"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Auditorium, RoomGeometry, Seat, Speaker, ZoneType } from "@/types/cinema";
import { floorAt, isKidsAuditorium, usesLeatherNormalSeats } from "@/lib/theater-geometry";
import { SEAT_FABRIC_COLOR, SEAT_FABRIC_ROUGHNESS, seatGeometryFor } from "./seat-geometry";
import { createScreenGeometry } from "./ScreenContent";
import { carpetTexture, exitSignTexture, fabricTexture, glowTexture } from "./textures";

interface Props {
  aud: Auditorium;
  room: RoomGeometry;
  seats: Seat[];
  speakers: Speaker[];
}

/**
 * Detailed procedural auditorium: stadium risers + aisle steps, LED step lights,
 * acoustic wall panels, sconces, curtains, masking, stage, exit signs, ceiling
 * speaker arrays, projection booth & beam, and instanced cinema seats.
 */
function ProceduralTheater({ aud, room, seats, speakers }: Props) {
  const isKids = isKidsAuditorium(aud);
  const leatherNormal = usesLeatherNormalSeats(aud);
  return (
    <group>
      <Architecture aud={aud} room={room} isKids={isKids} />
      <AisleSteps aud={aud} room={room} />
      {isKids && <KidsPlayZone room={room} />}
      <SeatField seats={seats} leatherNormal={leatherNormal} />
      <WallPanels room={room} />
      <SpeakerCabinets speakers={speakers} room={room} />
      <ExitSigns room={room} />
      <ProjectorBeam aud={aud} room={room} />
    </group>
  );
}

export default memo(ProceduralTheater);

/* ─────────────────────────────── Architecture ─────────────────────────────── */

function Architecture({ aud, room, isKids }: { aud: Auditorium; room: RoomGeometry; isKids: boolean }) {
  const { widthM: W, depthM: D, ceilingM: C } = room;
  const L = aud.seatLayout;

  const carpet = useMemo(() => {
    const t = carpetTexture().clone();
    t.needsUpdate = true;
    t.repeat.set(W / 2, D / 2);
    return t;
  }, [W, D]);

  // All riser platforms merged into one geometry (spanning cross-aisle gaps cleanly)
  const risers = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    room.rows.forEach((r, i) => {
      if (r.floorY <= 0) return;
      const isLast = i === room.rows.length - 1;
      const depth = isLast ? D - r.zFront : room.rows[i + 1].zFront - r.zFront;
      const g = new THREE.BoxGeometry(W, r.floorY, depth);
      g.translate(0, r.floorY / 2, r.zFront + depth / 2);
      parts.push(g.toNonIndexed());
      g.dispose();
    });
    if (!parts.length) return null;
    const m = mergeGeometries(parts)!;
    parts.forEach((p) => p.dispose());
    // planar UVs for the carpet
    const pos = m.attributes.position as THREE.BufferAttribute;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) / 2;
      uv[i * 2 + 1] = (pos.getZ(i) + pos.getY(i)) / 2;
    }
    m.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return m;
  }, [room, W, D]);

  const riserCarpet = useMemo(() => {
    const t = carpetTexture().clone();
    t.needsUpdate = true;
    return t;
  }, []);

  const curtain = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1, 80, 1);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 80) * 0.012);
    g.computeVertexNormals();
    return g;
  }, []);

  const backing = useMemo(
    () => createScreenGeometry(aud.screenWidthM + 0.5, aud.screenHeightM + 0.5, aud.screenCurveRadiusM),
    [aud.screenWidthM, aud.screenHeightM, aud.screenCurveRadiusM],
  );

  useEffect(() => () => carpet.dispose(), [carpet]);
  useEffect(() => () => riserCarpet.dispose(), [riserCarpet]);
  useEffect(() => () => risers?.dispose(), [risers]);
  useEffect(() => () => curtain.dispose(), [curtain]);
  useEffect(() => () => backing.dispose(), [backing]);
  const edgeZ = aud.screenCurveRadiusM
    ? aud.screenCurveRadiusM - aud.screenCurveRadiusM * Math.cos(aud.screenWidthM / 2 / aud.screenCurveRadiusM)
    : 0;
  const curtainW = (W - aud.screenWidthM) / 2 + 0.3;

  const isGiant = aud.screenType === "giant";
  const sconceColor = isGiant ? "#60A5FA" : isKids ? "#FBBF24" : "#FFB45A";
  const sconceWash = isGiant ? "#38BDF8" : isKids ? "#F59E0B" : "#FF9F45";
  const glow = glowTexture();
  const sconceZ = useMemo(() => {
    const zs: number[] = [];
    for (let z = 4; z < D - 1.5; z += 4.2) zs.push(z);
    return zs;
  }, [D]);

  return (
    <group>
      {/* Main floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, D / 2 - 1]} receiveShadow>
        <planeGeometry args={[W, D + 2]} />
        <meshStandardMaterial map={carpet} roughness={1} color="#8a7a88" />
      </mesh>
      {risers && (
        <mesh geometry={risers}>
          <meshStandardMaterial map={riserCarpet} roughness={1} color="#8a7a88" />
        </mesh>
      )}

      {/* Side walls */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * W) / 2, C / 2, D / 2 - 1]} rotation-y={(-s * Math.PI) / 2}>
          <planeGeometry args={[D + 2, C]} />
          <meshStandardMaterial color="#14161E" roughness={0.95} />
        </mesh>
      ))}
      {/* Back wall */}
      <mesh position={[0, C / 2, D]} rotation-y={Math.PI}>
        <planeGeometry args={[W, C]} />
        <meshStandardMaterial color="#111319" roughness={0.95} />
      </mesh>
      {/* Screen wall */}
      <mesh position={[0, C / 2, -1.2]}>
        <planeGeometry args={[W, C]} />
        <meshStandardMaterial color="#07080B" roughness={1} />
      </mesh>
      {/* Ceiling with coffer beams */}
      <mesh position={[0, C, D / 2 - 1]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[W, D + 2]} />
        <meshStandardMaterial color="#0C0E14" roughness={1} />
      </mesh>
      {Array.from({ length: Math.floor(D / 3) }, (_, i) => (
        <mesh key={i} position={[0, C - 0.15, 1.5 + i * 3]}>
          <boxGeometry args={[W, 0.3, 0.25]} />
          <meshStandardMaterial color="#11131A" roughness={1} />
        </mesh>
      ))}

      {/* Stage & screen masking */}
      <mesh position={[0, 0.25, -0.35]}>
        <boxGeometry args={[aud.screenWidthM + 1.5, 0.5, 1.7]} />
        <meshStandardMaterial color="#0D0E12" roughness={0.9} />
      </mesh>
      <mesh geometry={backing} position={[0, L.screenBottomM + aud.screenHeightM / 2, -0.04]}>
        <meshBasicMaterial color="#020203" />
      </mesh>
      {/* Curtains */}
      {[-1, 1].map((s) => (
        <mesh
          key={`c${s}`}
          geometry={curtain}
          position={[s * (aud.screenWidthM / 2 + curtainW / 2 - 0.3), C / 2, edgeZ + 0.05]}
          scale={[curtainW, C, 1]}
        >
          <meshStandardMaterial color="#3A0812" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh geometry={curtain} position={[0, L.screenBottomM + aud.screenHeightM + (C - L.screenBottomM - aud.screenHeightM) / 2 + 0.25, 0.05]} scale={[aud.screenWidthM + 1, C - L.screenBottomM - aud.screenHeightM - 0.2, 1]}>
        <meshStandardMaterial color="#2A060D" roughness={0.9} />
      </mesh>

      {/* Wall sconces + soft wash (cool laser blue for giant IMAX/GLS, warm amber for standard) */}
      {[-1, 1].flatMap((s) =>
        sconceZ.map((z) => {
          const y = floorAt(room, z) + 2.3;
          const x = (s * W) / 2 - s * 0.06;
          return (
            <group key={`sc${s}${z}`} position={[x, y, z]}>
              <mesh>
                <boxGeometry args={[0.1, isGiant ? 0.9 : 0.32, 0.16]} />
                <meshBasicMaterial color={sconceColor} toneMapped={false} />
              </mesh>
              <mesh position={[-s * 0.03, 0.6, 0]} rotation-y={(-s * Math.PI) / 2}>
                <planeGeometry args={[1.6, 2.2]} />
                <meshBasicMaterial map={glow} color={sconceWash} transparent opacity={isGiant ? 0.26 : isKids ? 0.34 : 0.22} depthWrite={false} blending={THREE.AdditiveBlending} />
              </mesh>
            </group>
          );
        }),
      )}
    </group>
  );
}

/* ───────────────────────── Aisle steps & LED nosing ───────────────────────── */

function AisleSteps({ aud, room }: { aud: Auditorium; room: RoomGeometry }) {
  const { steps, leds, rails } = useMemo(() => {
    const stepParts: THREE.BufferGeometry[] = [];
    const ledParts: THREE.BufferGeometry[] = [];
    const railParts: THREE.BufferGeometry[] = [];
    const rh = aud.riserHeightM;
    room.aisles.forEach(([a, b], ai) => {
      const isSide = ai === 0 || ai === room.aisles.length - 1;
      // side walkways: only the 1 m strip next to the seats gets steps
      const x1 = isSide && ai === 0 ? Math.max(a, b - 1.0) : a;
      const x2 = isSide && ai !== 0 ? Math.min(b, a + 1.0) : b;
      const w = x2 - x1;
      const cx = (x1 + x2) / 2;
      room.rows.forEach((r, i) => {
        if (i === 0) return;
        const prev = room.rows[i - 1];
        const rise = r.floorY - prev.floorY;
        if (rise <= 0.01) return;
        // intermediate half-step right before the riser edge
        const span = prev.depthM + r.gapBeforeM;
        const d = Math.min(0.56, span / 2);
        const h = prev.floorY + rise / 2;
        const g = new THREE.BoxGeometry(w, h, d);
        g.translate(cx, h / 2, r.zFront - d / 2);
        stepParts.push(g.toNonIndexed());
        g.dispose();
        // LED nosings
        for (const [y, z] of [
          [h, r.zFront - d],
          [r.floorY, r.zFront],
        ] as const) {
          const l = new THREE.BoxGeometry(w * 0.92, 0.015, 0.025);
          l.translate(cx, y + 0.008, z + 0.015);
          ledParts.push(l.toNonIndexed());
          l.dispose();
        }
      });
      void rh;
    });

    // Cross-aisle safety handrail & LED step strip across seating blocks
    room.rows.forEach((r, i) => {
      if (i === 0 || r.gapBeforeM < 1.0) return;
      const prevY = room.rows[i - 1].floorY;
      const stepLed = new THREE.BoxGeometry(room.widthM * 0.94, 0.014, 0.024);
      stepLed.translate(0, r.floorY + 0.008, r.zFront + 0.015);
      ledParts.push(stepLed.toNonIndexed());
      stepLed.dispose();

      // Low glass/metal guardrail on the lower side of the cross-aisle (leaving aisles open)
      const segments: [number, number][] = [];
      let cur = -room.widthM / 2 + 0.4;
      for (const [ax1, ax2] of room.aisles) {
        if (ax1 - cur > 0.8) segments.push([cur, ax1 - 0.12]);
        cur = Math.max(cur, ax2 + 0.12);
      }
      if (room.widthM / 2 - 0.4 - cur > 0.8) segments.push([cur, room.widthM / 2 - 0.4]);

      const railZ = r.zFront - r.gapBeforeM + 0.14;
      for (const [sx1, sx2] of segments) {
        const sw = sx2 - sx1;
        const scx = (sx1 + sx2) / 2;
        const topBar = new THREE.BoxGeometry(sw, 0.04, 0.04);
        topBar.translate(scx, prevY + 0.72, railZ);
        railParts.push(topBar.toNonIndexed());
        topBar.dispose();
        for (const px of [sx1 + 0.1, sx2 - 0.1]) {
          const post = new THREE.BoxGeometry(0.035, 0.72, 0.035);
          post.translate(px, prevY + 0.36, railZ);
          railParts.push(post.toNonIndexed());
          post.dispose();
        }
      }
    });

    const out = {
      steps: stepParts.length ? mergeGeometries(stepParts)! : null,
      leds: ledParts.length ? mergeGeometries(ledParts)! : null,
      rails: railParts.length ? mergeGeometries(railParts)! : null,
    };
    stepParts.forEach((p) => p.dispose());
    ledParts.forEach((p) => p.dispose());
    railParts.forEach((p) => p.dispose());
    return out;
  }, [aud.riserHeightM, room]);

  useEffect(() => () => steps?.dispose(), [steps]);
  useEffect(() => () => leds?.dispose(), [leds]);
  useEffect(() => () => rails?.dispose(), [rails]);

  return (
    <group>
      {steps && (
        <mesh geometry={steps}>
          <meshStandardMaterial color="#1E171E" roughness={1} />
        </mesh>
      )}
      {rails && (
        <mesh geometry={rails}>
          <meshStandardMaterial color="#252936" roughness={0.45} metalness={0.5} />
        </mesh>
      )}
      {leds && (
        <mesh geometry={leds}>
          <meshBasicMaterial color={aud.screenType === "giant" ? "#38BDF8" : "#FFB547"} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/* ───────────────────────── Kids Cinema Play Zone ──────────────────────────── */

function KidsPlayZone({ room }: { room: RoomGeometry }) {
  const frontZ = room.rows[0]?.zFront ?? 4.6;
  const playZ = Math.max(1.8, frontZ - 1.55);
  const pitW = Math.min(7.2, room.widthM * 0.44);
  const pitX = -pitW * 0.22;
  const slideX = pitX + pitW / 2 + 1.05;

  const balls = useMemo(
    () => [
      { pos: [-0.8, 0.24, -0.35] as const, color: "#F59E0B" },
      { pos: [-0.3, 0.26, 0.22] as const, color: "#38BDF8" },
      { pos: [0.25, 0.24, -0.18] as const, color: "#F43F5E" },
      { pos: [0.75, 0.26, 0.3] as const, color: "#34D399" },
      { pos: [-0.55, 0.25, 0.32] as const, color: "#A78BFA" },
      { pos: [0.45, 0.25, 0.15] as const, color: "#FBBF24" },
    ],
    [],
  );

  return (
    <group position={[0, 0, playZ]}>
      {/* Colorful soft play mat */}
      <mesh position={[0, 0.015, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[pitW + 3.2, 2.2]} />
        <meshStandardMaterial color="#1B2A4A" roughness={0.95} />
      </mesh>
      {/* Ball pit cushioned walls */}
      <group position={[pitX, 0, 0]}>
        <mesh position={[0, 0.16, -0.78]}>
          <boxGeometry args={[pitW, 0.32, 0.14]} />
          <meshStandardMaterial color="#2563EB" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.16, 0.78]}>
          <boxGeometry args={[pitW, 0.32, 0.14]} />
          <meshStandardMaterial color="#2563EB" roughness={0.85} />
        </mesh>
        <mesh position={[-pitW / 2, 0.16, 0]}>
          <boxGeometry args={[0.14, 0.32, 1.7]} />
          <meshStandardMaterial color="#F59E0B" roughness={0.85} />
        </mesh>
        <mesh position={[pitW / 2, 0.16, 0]}>
          <boxGeometry args={[0.14, 0.32, 1.7]} />
          <meshStandardMaterial color="#F59E0B" roughness={0.85} />
        </mesh>
        {/* Ball pit floor + low-poly colorful ball cluster */}
        <mesh position={[0, 0.08, 0]}>
          <boxGeometry args={[pitW - 0.16, 0.14, 1.44]} />
          <meshStandardMaterial color="#1D4ED8" roughness={0.9} />
        </mesh>
        {balls.map((b, idx) => (
          <mesh key={idx} position={[b.pos[0] * (pitW / 4.2), b.pos[1], b.pos[2]]}>
            <sphereGeometry args={[0.13, 10, 8]} />
            <meshStandardMaterial color={b.color} roughness={0.55} />
          </mesh>
        ))}
      </group>
      {/* Compact kid-height indoor slide (stays < 0.95 m so screen sightlines remain clear) */}
      <group position={[slideX, 0, 0]}>
        <mesh position={[0, 0.38, 0.35]}>
          <boxGeometry args={[0.85, 0.76, 0.65]} />
          <meshStandardMaterial color="#DC2626" roughness={0.7} />
        </mesh>
        <mesh position={[0, 0.42, -0.38]} rotation-x={0.52}>
          <boxGeometry args={[0.72, 0.08, 1.15]} />
          <meshStandardMaterial color="#FBBF24" roughness={0.45} />
        </mesh>
      </group>
    </group>
  );
}

/* ─────────────────────────────── Seat field ─────────────────────────────── */

function SeatField({ seats, leatherNormal }: { seats: Seat[]; leatherNormal: boolean }) {
  const groups = useMemo(() => {
    const m = new Map<
      string,
      { zone: ZoneType; width: number; paired: boolean; pos: [number, number, number][] }
    >();
    for (const s of seats) {
      if (s.pairSide === 1) continue;
      const paired = s.pairSide === 0;
      const key = `${s.zone}-${s.widthM}-${paired ? "pair" : "single"}`;
      if (!m.has(key)) m.set(key, { zone: s.zone, width: s.widthM, paired, pos: [] });
      const x = paired ? s.position[0] + s.widthM / 2 : s.position[0];
      m.get(key)!.pos.push([x, s.position[1], s.position[2]]);
    }
    return Array.from(m.entries());
  }, [seats]);

  return (
    <group>
      {groups.map(([key, g]) => (
        <SeatInstances
          key={key}
          zone={g.zone}
          width={g.width}
          paired={g.paired}
          positions={g.pos}
          leatherNormal={leatherNormal}
        />
      ))}
    </group>
  );
}

function SeatInstances({
  zone,
  width,
  paired,
  positions,
  leatherNormal,
}: {
  zone: ZoneType;
  width: number;
  paired: boolean;
  positions: [number, number, number][];
  leatherNormal: boolean;
}) {
  const geo = useMemo(() => seatGeometryFor(zone, width, paired), [zone, width, paired]);
  const fabricRef = useRef<THREE.InstancedMesh>(null);
  const frameRef = useRef<THREE.InstancedMesh>(null);
  const isLeather = zone === "opera" || zone === "premium" || (zone === "normal" && leatherNormal);
  const roughness = zone === "normal" && leatherNormal ? 0.45 : SEAT_FABRIC_ROUGHNESS[zone];

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    positions.forEach((p, i) => {
      m.makeTranslation(p[0], p[1], p[2]);
      fabricRef.current?.setMatrixAt(i, m);
      frameRef.current?.setMatrixAt(i, m);
    });
    if (fabricRef.current) fabricRef.current.instanceMatrix.needsUpdate = true;
    if (frameRef.current) frameRef.current.instanceMatrix.needsUpdate = true;
  }, [positions]);

  useLayoutEffect(
    () => () => {
      geo.fabric.dispose();
      geo.frame.dispose();
    },
    [geo],
  );

  return (
    <>
      <instancedMesh ref={fabricRef} args={[geo.fabric, undefined, positions.length]} frustumCulled={false}>
        <meshStandardMaterial
          color={SEAT_FABRIC_COLOR[zone]}
          roughness={roughness}
          metalness={isLeather ? 0.08 : 0}
        />
      </instancedMesh>
      <instancedMesh ref={frameRef} args={[geo.frame, undefined, positions.length]} frustumCulled={false}>
        <meshStandardMaterial color="#17181E" roughness={0.6} metalness={0.15} />
      </instancedMesh>
    </>
  );
}

/* ──────────────────────────── Acoustic panels ─────────────────────────────── */

function WallPanels({ room }: { room: RoomGeometry }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const tex = useMemo(() => {
    const t = fabricTexture().clone();
    t.needsUpdate = true;
    t.repeat.set(2, 1.4);
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  const panels = useMemo(() => {
    const out: { x: number; y: number; z: number; s: number; c: number }[] = [];
    for (const s of [-1, 1]) {
      for (let z = 1.6; z < room.depthM - 1.2; z += 2.1) {
        const base = floorAt(room, z) + 0.9;
        let k = 0;
        for (let y = base + 0.7; y < room.ceilingM - 1.1; y += 1.45) {
          if (y > floorAt(room, z) + 1.9 && y < floorAt(room, z) + 2.8 && Math.round(z / 2.1) % 2 === 0) {
            k++;
            continue; // leave space around sconces
          }
          out.push({ x: (s * room.widthM) / 2 - s * 0.04, y, z, s, c: (k + Math.round(z)) % 3 });
          k++;
        }
      }
    }
    return out;
  }, [room]);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const colors = [new THREE.Color("#262A3C"), new THREE.Color("#1D2030"), new THREE.Color("#2E2236")];
    panels.forEach((p, i) => {
      m.makeTranslation(p.x, p.y, p.z);
      ref.current!.setMatrixAt(i, m);
      ref.current!.setColorAt(i, colors[p.c]);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true;
  }, [panels]);

  return (
    <instancedMesh key={panels.length} ref={ref} args={[undefined, undefined, panels.length]} frustumCulled={false}>
      <boxGeometry args={[0.07, 1.32, 1.95]} />
      <meshStandardMaterial map={tex} roughness={1} />
    </instancedMesh>
  );
}

/* ─────────────────────────── Speaker cabinets ─────────────────────────────── */

function SpeakerCabinets({ speakers, room }: { speakers: Speaker[]; room: RoomGeometry }) {
  const cabinets = useMemo(() => {
    const obj = new THREE.Object3D();
    const lookAt = new THREE.Vector3();
    return speakers
      .filter(
        (sp) =>
          sp.channel !== "L" &&
          sp.channel !== "C" &&
          sp.channel !== "R" &&
          sp.channel !== "LFE",
      )
      .map((sp) => {
        const [x, y, z] = sp.position;
        const top = sp.channel === "Top";
        let q: THREE.Quaternion | undefined;
        if (!top) {
          obj.position.set(x, y, z);
          lookAt.set(0, floorAt(room, z) + 1.2, z * 0.85);
          obj.lookAt(lookAt);
          q = obj.quaternion.clone();
        }
        return { id: sp.id, pos: sp.position, top, quaternion: q };
      });
  }, [speakers, room]);

  return (
    <group>
      {cabinets.map((c) => (
        <mesh
          key={c.id}
          position={c.pos}
          quaternion={c.quaternion}
          rotation-x={c.top ? Math.PI / 2 : undefined}
        >
          <boxGeometry args={c.top ? [0.45, 0.45, 0.2] : [0.38, 0.55, 0.3]} />
          <meshStandardMaterial color="#0E0F13" roughness={0.7} metalness={0.2} />
        </mesh>
      ))}
    </group>
  );
}

/* ─────────────────────────────── Exit signs ───────────────────────────────── */

function ExitSigns({ room }: { room: RoomGeometry }) {
  const tex = exitSignTexture();
  const spots = useMemo(() => {
    const out: { pos: [number, number, number]; rotY: number }[] = [];
    for (const s of [-1, 1]) {
      out.push({ pos: [(s * room.widthM) / 2 - s * 0.05, 2.6, 1.6], rotY: (-s * Math.PI) / 2 });
      const zb = room.depthM - 1.0;
      out.push({ pos: [(s * room.widthM) / 2 - s * 0.05, floorAt(room, zb) + 2.5, zb], rotY: (-s * Math.PI) / 2 });
    }
    return out;
  }, [room]);

  return (
    <group>
      {spots.map((sp, i) => (
        <mesh key={i} position={sp.pos} rotation-y={sp.rotY}>
          <planeGeometry args={[0.6, 0.225]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/* ─────────────────────── Projection booth & light beam ───────────────────── */

function ProjectorBeam({ aud, room }: { aud: Auditorium; room: RoomGeometry }) {
  const beam = useMemo(() => {
    const lastFloor = room.rows[room.rows.length - 1]?.floorY ?? 0;
    const lens = new THREE.Vector3(0, Math.min(room.ceilingM - 0.8, lastFloor + 3.4), room.depthM - 0.05);
    const target = new THREE.Vector3(...room.screenCenter);
    const len = lens.distanceTo(target);
    const mid = lens.clone().add(target).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      target.clone().sub(lens).normalize(),
    );
    const r = Math.hypot(aud.screenWidthM, aud.screenHeightM) / 2 / Math.SQRT2;
    return { lens, len, mid, q, r };
  }, [aud.screenWidthM, aud.screenHeightM, room]);

  return (
    <group>
      <mesh position={[beam.lens.x, beam.lens.y, beam.lens.z]}>
        <planeGeometry args={[1.2, 0.5]} />
        <meshBasicMaterial color="#9DB4FF" toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={beam.mid} quaternion={beam.q} scale={[aud.screenWidthM / aud.screenHeightM, 1, 1]}>
        <cylinderGeometry args={[beam.r * 0.98, 0.12, beam.len, 4, 1, true]} />
        <meshBasicMaterial color="#AFC4FF" transparent opacity={0.025} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}
