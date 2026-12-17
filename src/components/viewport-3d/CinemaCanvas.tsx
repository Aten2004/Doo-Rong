"use client";

import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type {
  Auditorium,
  CameraMode,
  RoomGeometry,
  ScreenContentMode,
  Seat,
  SimulatorSettings,
  Speaker,
  Vec3,
} from "@/types/cinema";
import { eyePosition } from "@/lib/acoustics-optics";
import { isKidsAuditorium } from "@/lib/theater-geometry";
import { IconAlertTriangle } from "@/components/ui/Icons";
import FrontRowHeads from "./FrontRowHeads";
import GlbTheaterLoader from "./GlbTheaterLoader";
import ProceduralTheater from "./ProceduralTheater";
import ScreenContent from "./ScreenContent";
import SpeakerOverlay from "./SpeakerOverlay";

interface PerfSnapshot {
  fps: number;
  frameMs: number;
  calls: number;
  tris: number;
  geometries: number;
  textures: number;
}

interface Props {
  aud: Auditorium;
  room: RoomGeometry;
  seats: Seat[];
  speakers: Speaker[];
  selectedSeat: Seat;
  frontSeat: Seat | null;
  frontRowSeats: Seat[];
  settings: SimulatorSettings;
  resetSignal: number;
  showPerf?: boolean;
  onGlbStatus?: (s: "loading" | "ready" | "error") => void;
  onHeadTurnChange?: (turned: boolean) => void;
  captureRef?: MutableRefObject<(() => string | null) | null>;
  className?: string;
}

const MAX_YAW_RAD = (75 * Math.PI) / 180;
const MAX_PITCH_RAD = (45 * Math.PI) / 180;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export default function CinemaCanvas({
  aud,
  room,
  seats,
  speakers,
  selectedSeat,
  frontSeat,
  frontRowSeats,
  settings,
  resetSignal,
  showPerf = false,
  onGlbStatus,
  onHeadTurnChange,
  captureRef,
  className,
}: Props) {
  const headTargetRef = useRef({ yaw: 0, pitch: 0 });
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);
  const turnedRef = useRef(false);
  const [hasDragged, setHasDragged] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const [perfStats, setPerfStats] = useState<PerfSnapshot | null>(null);
  const [webglSupported] = useState(() => {
    if (typeof document === "undefined") return true;
    try {
      const c = document.createElement("canvas");
      return Boolean(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch {
      return false;
    }
  });

  const eye = useMemo(
    () => eyePosition(selectedSeat, settings.viewerHeightCm),
    [selectedSeat, settings.viewerHeightCm],
  );

  const reportTurned = (yaw: number, pitch: number) => {
    const isTurned = Math.abs(yaw) > 0.04 || Math.abs(pitch) > 0.04;
    if (isTurned !== turnedRef.current) {
      turnedRef.current = isTurned;
      onHeadTurnChange?.(isTurned);
    }
  };

  // Reset head look-around when seat, auditorium, camera mode, or explicit reset changes
  useEffect(() => {
    headTargetRef.current.yaw = 0;
    headTargetRef.current.pitch = 0;
    reportTurned(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetSignal, selectedSeat.code, aud.id, settings.cameraMode]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    d.x = e.clientX;
    d.y = e.clientY;
    const sens = 0.0036;
    if (!hasDragged && (Math.abs(dx) > 2 || Math.abs(dy) > 2)) setHasDragged(true);
    headTargetRef.current.yaw = clamp(headTargetRef.current.yaw + dx * sens, -MAX_YAW_RAD, MAX_YAW_RAD);
    headTargetRef.current.pitch = clamp(headTargetRef.current.pitch + dy * sens, -MAX_PITCH_RAD, MAX_PITCH_RAD);
    reportTurned(headTargetRef.current.yaw, headTargetRef.current.pitch);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.id === e.pointerId) {
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const procedural = <ProceduralTheater aud={aud} room={room} seats={seats} speakers={speakers} />;

  if (!webglSupported || contextLost) {
    return (
      <div className={`flex h-full w-full flex-col items-center justify-center bg-obsidian p-6 text-center ${className ?? ""}`}>
        <div className="panel max-w-sm space-y-3 p-5">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-crimson/50 bg-crimson/10 text-rose-300">
            <IconAlertTriangle className="h-5 w-5" />
          </div>
          <div className="text-sm font-semibold text-zinc-100">
            {contextLost ? "การแสดงผล 3D ถูกตัดการเชื่อมต่อชั่วคราว" : "เบราว์เซอร์นี้ไม่รองรับ WebGL 3D"}
          </div>
          <p className="text-xs leading-relaxed text-zinc-400">
            {contextLost
              ? "GPU รีเซ็ตการเชื่อมต่อชั่วคราว กดปุ่มด้านล่างเพื่อโหลดมุมมอง 3D ใหม่ หรือใช้งานผังที่นั่ง 2D ต่อได้ตามปกติ"
              : "กรุณาเปิด Hardware Acceleration ในการตั้งค่าเบราว์เซอร์ หรือใช้งานผังที่นั่ง 2D และค่ามุมมองด้านข้างแทน"}
          </p>
          {contextLost && (
            <button
              type="button"
              onClick={() => {
                setContextLost(false);
                setCanvasKey((k) => k + 1);
              }}
              className="btn-gold w-full py-2 text-xs"
            >
              โหลดมุมมอง 3D ใหม่อีกครั้ง
            </button>
          )}
        </div>
      </div>
    );
  }

  const isKids = isKidsAuditorium(aud);

  return (
    <div
      className={`relative h-full w-full touch-none select-none cursor-grab active:cursor-grabbing ${className ?? ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <Canvas
        key={canvasKey}
        dpr={[1, 1.75]}
        camera={{ fov: settings.fovDeg, near: 0.08, far: 120 }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
        onCreated={({ gl }) => {
          const dom = gl.domElement;
          dom.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            setContextLost(true);
          });
          dom.addEventListener("webglcontextrestored", () => {
            setContextLost(false);
          });
        }}
      >
        <color attach="background" args={["#07080C"]} />
        <fog attach="fog" args={["#07080C", 28, 70]} />

        <CameraRig
          targetEye={eye}
          screenCenter={room.screenCenter}
          room={room}
          cameraMode={settings.cameraMode}
          fovDeg={settings.fovDeg}
          isLying={selectedSeat.zone === "double_sofa"}
          headTargetRef={headTargetRef}
        />

        <SnapshotBridge captureRef={captureRef} />
        {showPerf && <PerfMonitor onUpdate={setPerfStats} />}

        {/* Ambient & screen-spill theater lighting (pre-show house lights vs screening dark) */}
        <ambientLight
          intensity={settings.houseLightsOn ? 0.78 : isKids ? 0.28 : 0.16}
          color={settings.houseLightsOn ? "#ffe9c8" : isKids ? "#cfd8ec" : "#a9b8d8"}
        />
        <hemisphereLight
          args={[
            settings.houseLightsOn ? "#ffebd2" : isKids ? "#3e4869" : "#2d3550",
            settings.houseLightsOn ? "#3a2b20" : isKids ? "#231920" : "#171014",
            settings.houseLightsOn ? 1.05 : isKids ? 0.54 : 0.38,
          ]}
        />
        <ScreenSpillLight screenCenter={room.screenCenter} roomDepth={room.depthM} mode={settings.screenMode} />
        <directionalLight
          position={[0, room.ceilingM, room.depthM]}
          intensity={settings.houseLightsOn ? 0.95 : isKids ? 0.32 : 0.22}
          color="#ffcf96"
        />

        {/* Auditorium geometry: procedural or drop-in Blender .glb */}
        {aud.glbModelUrl ? (
          <GlbTheaterLoader
            url={aud.glbModelUrl}
            config={aud.modelConfig}
            fallback={procedural}
            onStatus={onGlbStatus}
          />
        ) : (
          procedural
        )}

        <ScreenContent
          width={aud.screenWidthM}
          height={aud.screenHeightM}
          curveRadius={aud.screenCurveRadiusM}
          bottomY={aud.seatLayout.screenBottomM}
          aspect={settings.aspect}
          mode={settings.screenMode}
        />

        {settings.cameraMode === "overview" && (
          <SelectedSeatBeacon position={selectedSeat.position} />
        )}

        {settings.frontRowMode !== "empty" &&
          settings.frontPersonHeightCm > 0 &&
          frontRowSeats.length > 0 && (
            <FrontRowHeads
              rowSeats={frontRowSeats}
              focusSeat={frontSeat}
              heightCm={settings.frontPersonHeightCm}
              viewerX={selectedSeat.position[0]}
              phoneGlare={settings.frontPhoneGlare}
            />
          )}

        {settings.showSpeakers && <SpeakerOverlay speakers={speakers} room={room} eye={eye} />}
      </Canvas>

      {/* Subtle cinema peripheral vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, transparent 58%, rgba(7,8,12,0.55) 100%)",
        }}
      />

      {/* Optional WebGL Performance HUD (?perf=1) */}
      {showPerf && perfStats && (
        <div className="pointer-events-none absolute left-3 top-12 z-20 rounded-lg border border-emerald-500/40 bg-obsidian/85 px-2.5 py-1 font-mono text-[10px] text-emerald-300 backdrop-blur">
          <span className="font-bold">{perfStats.fps} FPS</span>
          <span className="text-zinc-500"> · </span>
          <span>{perfStats.frameMs}ms</span>
          <span className="text-zinc-500"> · </span>
          <span>{perfStats.calls} calls</span>
          <span className="text-zinc-500"> · </span>
          <span>{Math.round(perfStats.tris / 1000)}k tris</span>
        </div>
      )}

      {/* Gentle drag hint that fades away after first look-around */}
      <div
        className={`pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 rounded-full border border-metal/80 bg-charcoal/85 px-3 py-1 text-[11px] text-zinc-300 shadow-hud backdrop-blur transition-opacity duration-300 ${
          hasDragged ? "opacity-0" : "opacity-90"
        }`}
      >
        {settings.cameraMode === "overview"
          ? "ลากเพื่อหมุนดูโครงสร้างทั้งโรง"
          : "ลากเพื่อหันศีรษะซ้าย-ขวา / เงย-ก้ม"}
      </div>
    </div>
  );
}

/* ─────────────────────────────── Camera Rig ──────────────────────────────── */

function CameraRig({
  targetEye,
  screenCenter,
  room,
  cameraMode,
  fovDeg,
  isLying,
  headTargetRef,
}: {
  targetEye: Vec3;
  screenCenter: Vec3;
  room: RoomGeometry;
  cameraMode: CameraMode;
  fovDeg: number;
  isLying: boolean;
  headTargetRef: MutableRefObject<{ yaw: number; pitch: number }>;
}) {
  const { camera, size } = useThree();
  const initialized = useRef(false);
  const baseAngles = useRef({ yaw: 0, pitch: 0 });
  const headCurrent = useRef({ yaw: 0, pitch: 0 });

  const desiredTarget = useMemo(() => {
    if (cameraMode === "overview") {
      const pos: Vec3 = [
        room.widthM * 0.34,
        Math.max(room.ceilingM * 0.84, 5.6),
        room.depthM * 0.92,
      ];
      const look: Vec3 = [0, room.screenCenter[1] * 0.65, room.depthM * 0.25];
      const dx = look[0] - pos[0];
      const dy = look[1] - pos[1];
      const dz = look[2] - pos[2];
      return {
        pos,
        yaw: Math.atan2(-dx, -dz),
        pitch: Math.atan2(dy, Math.hypot(dx, dz)),
      };
    }

    const dx = screenCenter[0] - targetEye[0];
    const dy = screenCenter[1] - targetEye[1];
    const dz = screenCenter[2] - targetEye[2];
    const horiz = Math.hypot(dx, dz);
    // Natural human gaze faces mostly forward near center seats and turns gently on wings,
    // avoiding exaggerated keystone perspective tilt when sitting just off-center.
    const rawYaw = Math.atan2(-dx, -dz);
    const yawFactor = Math.min(0.88, 0.35 + Math.abs(rawYaw) * 1.1);
    const rawPitch = Math.atan2(dy, horiz);
    return {
      pos: targetEye,
      yaw: rawYaw * yawFactor,
      pitch: rawPitch * (isLying ? 0.88 : 0.72),
    };
  }, [cameraMode, room, targetEye, screenCenter, isLying]);

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const aspect = size.height > 0 ? size.width / size.height : 1.6;
    const baseFov = cameraMode === "overview" ? Math.max(fovDeg, 58) : fovDeg;
    // Keep natural 52° vertical FOV on landscape; widen smoothly on portrait mobile so screen edges stay visible.
    const effectiveFov =
      aspect < 1 ? clamp(baseFov / Math.max(0.68, aspect), baseFov, 78) : baseFov;
    if (cam.isPerspectiveCamera && Math.abs(cam.fov - effectiveFov) > 0.05) {
      cam.fov = effectiveFov;
      cam.updateProjectionMatrix();
    }
  }, [camera, cameraMode, fovDeg, size.width, size.height]);

  useFrame((_, dt) => {
    if (!initialized.current) {
      camera.position.set(desiredTarget.pos[0], desiredTarget.pos[1], desiredTarget.pos[2]);
      baseAngles.current.yaw = desiredTarget.yaw;
      baseAngles.current.pitch = desiredTarget.pitch;
      headCurrent.current.yaw = headTargetRef.current.yaw;
      headCurrent.current.pitch = headTargetRef.current.pitch;
      initialized.current = true;
    } else {
      const k = 1 - Math.exp(-7.5 * Math.min(dt, 0.1));
      const hk = 1 - Math.exp(-14 * Math.min(dt, 0.1));
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, desiredTarget.pos[0], k);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, desiredTarget.pos[1], k);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, desiredTarget.pos[2], k);
      baseAngles.current.yaw = THREE.MathUtils.lerp(baseAngles.current.yaw, desiredTarget.yaw, k);
      baseAngles.current.pitch = THREE.MathUtils.lerp(baseAngles.current.pitch, desiredTarget.pitch, k);
      headCurrent.current.yaw = THREE.MathUtils.lerp(headCurrent.current.yaw, headTargetRef.current.yaw, hk);
      headCurrent.current.pitch = THREE.MathUtils.lerp(headCurrent.current.pitch, headTargetRef.current.pitch, hk);
    }

    camera.rotation.order = "YXZ";
    camera.rotation.y = baseAngles.current.yaw + headCurrent.current.yaw;
    camera.rotation.x = baseAngles.current.pitch + headCurrent.current.pitch;
    camera.rotation.z = 0;
  });

  return null;
}

/* ────────────────────── Selected Seat Beacon (Overview) ───────────────────── */

function SelectedSeatBeacon({ position }: { position: Vec3 }) {
  const markerRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!markerRef.current) return;
    markerRef.current.position.y = 1.25 + Math.sin(clock.elapsedTime * 3.2) * 0.1;
    markerRef.current.rotation.y = clock.elapsedTime * 1.4;
  });

  return (
    <group position={position}>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.32, 0.44, 32]} />
        <meshBasicMaterial color="#F59E0B" transparent opacity={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={markerRef} position={[0, 1.25, 0]} rotation={[Math.PI, 0, 0]}>
        <coneGeometry args={[0.16, 0.34, 4]} />
        <meshStandardMaterial color="#FBBF24" emissive="#F59E0B" emissiveIntensity={1.6} roughness={0.25} />
      </mesh>
    </group>
  );
}

/* ──────────────────────────── Perf Monitor (?perf=1) ──────────────────────── */

function PerfMonitor({ onUpdate }: { onUpdate: (snap: PerfSnapshot) => void }) {
  const { gl } = useThree();
  const acc = useRef({ frames: 0, dt: 0 });

  useFrame((_, dt) => {
    acc.current.frames += 1;
    acc.current.dt += dt;
    if (acc.current.dt >= 0.5) {
      const avgDt = acc.current.dt / acc.current.frames;
      onUpdate({
        fps: Math.round(1 / Math.max(0.001, avgDt)),
        frameMs: Math.round(avgDt * 1000),
        calls: gl.info.render.calls,
        tris: gl.info.render.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
      });
      acc.current.frames = 0;
      acc.current.dt = 0;
    }
  });

  return null;
}

/* ──────────────────────────── Screen Spill Light ─────────────────────────── */

function ScreenSpillLight({
  screenCenter,
  roomDepth,
  mode,
}: {
  screenCenter: Vec3;
  roomDepth: number;
  mode: ScreenContentMode;
}) {
  const lightRef = useRef<THREE.PointLight>(null);

  useFrame(({ clock }) => {
    if (!lightRef.current) return;
    if (mode === "test") {
      lightRef.current.intensity = 2.6;
    } else {
      const t = clock.elapsedTime;
      lightRef.current.intensity = 2.3 + Math.sin(t * 1.4) * 0.2 + Math.sin(t * 3.7) * 0.08;
    }
  });

  return (
    <pointLight
      ref={lightRef}
      position={[0, screenCenter[1], 1.6]}
      color={mode === "test" ? "#dce6f8" : "#c4b8e8"}
      intensity={2.4}
      distance={roomDepth * 1.45}
      decay={1.5}
    />
  );
}

/* ──────────────────────────── Snapshot Bridge ────────────────────────────── */

function SnapshotBridge({
  captureRef,
}: {
  captureRef?: MutableRefObject<(() => string | null) | null>;
}) {
  const { gl, scene, camera } = useThree();

  useEffect(() => {
    if (!captureRef) return;
    captureRef.current = () => {
      try {
        gl.render(scene, camera);
        return gl.domElement.toDataURL("image/png");
      } catch {
        return null;
      }
    };
    return () => {
      captureRef.current = null;
    };
  }, [captureRef, gl, scene, camera]);

  return null;
}
