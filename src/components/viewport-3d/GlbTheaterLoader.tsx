"use client";

import { Component, Suspense, useEffect, useMemo, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { ModelConfig } from "@/types/cinema";

/**
 * Drop-in loader for Blender-exported .glb auditorium models.
 *
 * Blender export checklist (so coordinates line up with the procedural engine):
 *  - Units: meters, +Y up (glTF default), audience facing -Z.
 *  - Origin at floor level, horizontal center of the screen wall.
 *  - Enable "Compression (Draco)" for smaller files; decoder loads from gstatic CDN.
 *  - If the model differs, tune `model_config_json.scale / offset / rotationY`.
 *  - Put precise seat positions in `model_config_json.seatAnchors` (seat code → [x,y,z]).
 */
interface Props {
  url: string;
  config: ModelConfig | null;
  /** Rendered while loading AND if loading fails (procedural theater). */
  fallback: ReactNode;
  onStatus?: (status: "loading" | "ready" | "error") => void;
}

export default function GlbTheaterLoader({ url, config, fallback, onStatus }: Props) {
  return (
    <GlbErrorBoundary fallback={fallback} onError={() => onStatus?.("error")} resetKey={url}>
      <Suspense fallback={<LoadingFallback onStatus={onStatus}>{fallback}</LoadingFallback>}>
        <GlbModel url={url} config={config} onReady={() => onStatus?.("ready")} />
      </Suspense>
    </GlbErrorBoundary>
  );
}

function LoadingFallback({ children, onStatus }: { children: ReactNode; onStatus?: Props["onStatus"] }) {
  useEffect(() => onStatus?.("loading"), [onStatus]);
  return <>{children}</>;
}

function GlbModel({ url, config, onReady }: { url: string; config: ModelConfig | null; onReady: () => void }) {
  const gltf = useGLTF(url, config?.draco !== false);
  const scene = useMemo(() => {
    const s = gltf.scene.clone(true);
    s.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = false;
        m.receiveShadow = true;
      }
    });
    return s;
  }, [gltf.scene]);
  useEffect(() => onReady(), [onReady, scene]);

  const scale = config?.scale ?? 1;
  return (
    <primitive
      object={scene}
      scale={[scale, scale, scale]}
      position={config?.offset ?? [0, 0, 0]}
      rotation={[0, config?.rotationY ?? 0, 0]}
    />
  );
}

class GlbErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode; onError: () => void; resetKey: string },
  { failed: boolean; key: string }
> {
  state = { failed: false, key: this.props.resetKey };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  static getDerivedStateFromProps(p: { resetKey: string }, s: { failed: boolean; key: string }) {
    return p.resetKey !== s.key ? { failed: false, key: p.resetKey } : null;
  }
  componentDidCatch(err: unknown) {
    console.warn("[doo-rong] GLB failed to load — falling back to procedural theater.", err);
    this.props.onError();
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
