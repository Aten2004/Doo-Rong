"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { RoomGeometry, Speaker, SpeakerChannel, Vec3 } from "@/types/cinema";
import { glowTexture, labelTexture } from "./textures";

const CH_COLOR: Record<SpeakerChannel, string> = {
  L: "#38BDF8",
  R: "#38BDF8",
  C: "#FACC15",
  LFE: "#F97316",
  Ls: "#A78BFA",
  Rs: "#A78BFA",
  Bs: "#E879F9",
  Top: "#34D399",
};

/** Toggleable visualisation of speaker positions + acoustic sweet spot. */
export default function SpeakerOverlay({ speakers, room, eye }: { speakers: Speaker[]; room: RoomGeometry; eye: Vec3 }) {
  const glow = glowTexture();
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!group.current) return;
    const s = 1 + Math.sin(clock.elapsedTime * 4) * 0.12;
    group.current.children.forEach((c) => {
      if (c.userData.pulse) c.scale.setScalar(s * (c.userData.base ?? 1));
    });
  });

  const labeled = useMemo(() => {
    const seen = new Set<string>();
    return speakers.filter((s) => {
      const k = s.channel === "Ls" || s.channel === "Rs" || s.channel === "Top" || s.channel === "Bs" ? `${s.channel}${s.position[0] > 0}` : s.id;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [speakers]);

  const ac = room.acousticCenter;
  const lineGeom = useMemo(() => {
    const arr: number[] = [];
    speakers.forEach((s) => {
      if (s.channel === "LFE") return;
      const p = s.channel === "L" || s.channel === "C" || s.channel === "R" ? [s.position[0], s.position[1], 0.6] : s.position;
      arr.push(eye[0], eye[1] - 0.25, eye[2] - 0.4, p[0], p[1], p[2]);
    });
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(new Float32Array(arr), 3));
    return geom;
  }, [speakers, eye]);

  useEffect(() => () => lineGeom.dispose(), [lineGeom]);

  return (
    <group>
      <group ref={group}>
        {speakers.map((s) => {
          const front = s.channel === "L" || s.channel === "C" || s.channel === "R" || s.channel === "LFE";
          const pos: Vec3 = front ? [s.position[0], s.position[1], 0.6] : s.position;
          const base = front ? 0.35 : 0.2;
          return (
            <group key={s.id} position={pos} userData={{ pulse: true, base: 1 }}>
              <mesh>
                <sphereGeometry args={[base, 16, 12]} />
                <meshBasicMaterial color={CH_COLOR[s.channel]} toneMapped={false} />
              </mesh>
              <sprite scale={[base * 6, base * 6, 1]}>
                <spriteMaterial map={glow} color={CH_COLOR[s.channel]} transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} />
              </sprite>
            </group>
          );
        })}
      </group>
      {labeled.map((s) => {
        const front = s.channel === "L" || s.channel === "C" || s.channel === "R" || s.channel === "LFE";
        const p: Vec3 = front ? [s.position[0], s.position[1] + 0.8, 0.6] : [s.position[0], s.position[1] + 0.55, s.position[2]];
        return (
          <sprite key={`lbl${s.id}`} position={p} scale={[1.0, 0.5, 1]}>
            <spriteMaterial map={labelTexture(s.channel, CH_COLOR[s.channel])} transparent depthTest={false} />
          </sprite>
        );
      })}
      {/* sound rays from your seat */}
      <lineSegments geometry={lineGeom}>
        <lineBasicMaterial color="#FDE68A" transparent opacity={0.12} depthWrite={false} />
      </lineSegments>
      {/* acoustic sweet-spot rings */}
      <group position={[ac[0], ac[1] - 1.18, ac[2]]} rotation-x={-Math.PI / 2}>
        {[1.2, 2.4, 3.6].map((r, i) => (
          <mesh key={r} position={[0, 0, 0.02 + i * 0.001]}>
            <ringGeometry args={[r - 0.05, r, 64]} />
            <meshBasicMaterial color="#D4AF37" transparent opacity={0.55 - i * 0.15} toneMapped={false} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
