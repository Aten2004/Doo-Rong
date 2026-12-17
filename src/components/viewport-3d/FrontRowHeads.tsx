"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Seat } from "@/types/cinema";
import { HEAD_Z_OFFSET } from "@/lib/acoustics-optics";
import { SEAT_CUSHION_HEIGHT_M } from "@/lib/theater-geometry";

interface Props {
  /** Seats in the row directly in front of the viewer. */
  rowSeats: Seat[];
  /** Seat directly in front (highlighted subtly for orientation). */
  focusSeat: Seat | null;
  heightCm: number;
  /** Only render silhouettes within this lateral range of the viewer (m). */
  viewerX: number;
  /** Simulate distracting smartphone screen light held by the person in front. */
  phoneGlare?: boolean;
}

/**
 * Seated human head-and-shoulder silhouettes for the row in front.
 * Proportions scale with stature: sitting height ≈ 0.52 × stature,
 * seated shoulder height ≈ 0.345 × stature.
 */
export default function FrontRowHeads({
  rowSeats,
  focusSeat,
  heightCm,
  viewerX,
  phoneGlare = false,
}: Props) {
  const s = heightCm / 100;
  const headTop = SEAT_CUSHION_HEIGHT_M + 0.52 * s;
  const shoulderY = SEAT_CUSHION_HEIGHT_M + 0.345 * s;
  const headR = 0.095 * (s / 1.7);

  const visible = useMemo(
    () => rowSeats.filter((seat) => Math.abs(seat.position[0] - viewerX) < 4.5),
    [rowSeats, viewerX],
  );

  return (
    <group>
      {visible.map((seat, i) => (
        <Person
          key={seat.code}
          seat={seat}
          headTop={headTop}
          shoulderY={shoulderY}
          headR={headR}
          variant={hashCode(seat.code)}
          isFocus={focusSeat?.code === seat.code}
          phoneGlare={phoneGlare && focusSeat?.code === seat.code}
          phase={i * 1.7}
        />
      ))}
    </group>
  );
}

function hashCode(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const SKIN = ["#2A211D", "#2E2420", "#241C19"];
const SHIRT = ["#1B1E27", "#231A1F", "#1A2321", "#26232B", "#14161D"];

function Person({
  seat, headTop, shoulderY, headR, variant, isFocus, phoneGlare, phase,
}: {
  seat: Seat;
  headTop: number;
  shoulderY: number;
  headR: number;
  variant: number;
  isFocus: boolean;
  phoneGlare: boolean;
  phase: number;
}) {
  const g = useRef<THREE.Group>(null);
  const phoneMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const [x, y, z] = seat.position;
  const headCY = headTop - headR * 1.2;
  const shirt = SHIRT[variant % SHIRT.length];
  const skin = SKIN[variant % SKIN.length];
  const longHair = variant % 3 === 0;

  // subtle idle head motion (+ phone screen flicker when active)
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    if (g.current) {
      g.current.rotation.y = Math.sin(t * 0.35) * 0.08;
      g.current.rotation.z = Math.sin(t * 0.21) * 0.03;
    }
    if (phoneMatRef.current) {
      phoneMatRef.current.emissiveIntensity = 2.4 + Math.sin(t * 3.1) * 0.35;
    }
  });

  const torsoH = shoulderY - SEAT_CUSHION_HEIGHT_M - 0.12;
  return (
    <group position={[x, y, z + HEAD_Z_OFFSET]}>
      {/* torso */}
      <mesh position={[0, SEAT_CUSHION_HEIGHT_M + 0.06 + torsoH / 2, 0.04]} scale={[1.35, 1, 0.75]}>
        <capsuleGeometry args={[0.13, torsoH, 4, 12]} />
        <meshStandardMaterial color={shirt} roughness={0.95} />
      </mesh>
      {/* shoulders */}
      <mesh position={[0, shoulderY - 0.03, 0.03]} rotation-z={Math.PI / 2} scale={[1, 1, 0.75]}>
        <capsuleGeometry args={[0.075, 0.3, 4, 12]} />
        <meshStandardMaterial color={shirt} roughness={0.95} />
      </mesh>
      {/* neck */}
      <mesh position={[0, shoulderY + 0.05, 0.01]}>
        <cylinderGeometry args={[0.045, 0.05, 0.12, 10]} />
        <meshStandardMaterial color={skin} roughness={0.8} />
      </mesh>
      {/* head */}
      <group ref={g} position={[0, headCY, 0]}>
        <mesh scale={[0.9, 1.18, 1]}>
          <sphereGeometry args={[headR, 20, 16]} />
          <meshStandardMaterial color={skin} roughness={0.75} />
        </mesh>
        {/* hair cap */}
        <mesh position={[0, headR * 0.22, headR * 0.08]} scale={[0.96, longHair ? 1.25 : 1.05, 1.06]}>
          <sphereGeometry args={[headR, 20, 12, 0, Math.PI * 2, 0, longHair ? Math.PI * 0.75 : Math.PI * 0.55]} />
          <meshStandardMaterial color="#0A0A0C" roughness={0.9} />
        </mesh>
        {isFocus && (
          // thin warm rim marks the person directly in front of you
          <mesh scale={[0.93, 1.21, 1.03]}>
            <sphereGeometry args={[headR, 20, 16]} />
            <meshBasicMaterial color="#F59E0B" transparent opacity={0.08} depthWrite={false} side={THREE.BackSide} />
          </mesh>
        )}
      </group>
      {phoneGlare && (
        <group position={[0.04, shoulderY + 0.08, -0.22]} rotation={[-0.22, 0.08, -0.05]}>
          <mesh>
            <boxGeometry args={[0.078, 0.155, 0.009]} />
            <meshStandardMaterial color="#090B10" roughness={0.4} metalness={0.5} />
          </mesh>
          <mesh position={[0, 0, 0.0055]}>
            <planeGeometry args={[0.07, 0.144]} />
            <meshStandardMaterial
              ref={phoneMatRef}
              color="#FFFFFF"
              emissive="#D8F3FF"
              emissiveIntensity={2.5}
              roughness={0.2}
            />
          </mesh>
          <pointLight position={[0, 0.01, 0.08]} color="#BAE6FD" intensity={0.6} distance={2.2} decay={1.8} />
        </group>
      )}
    </group>
  );
}
