"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { AspectRatio, ScreenContentMode } from "@/types/cinema";

/** Plane bent around a vertical axis (arc length preserved), facing +Z. */
export function createScreenGeometry(
  w: number,
  h: number,
  radius: number | null,
  segments = 96,
) {
  const g = new THREE.PlaneGeometry(w, h, radius ? segments : 1, 1);
  if (radius) {
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      const a = x / radius;
      p.setX(i, radius * Math.sin(a));
      p.setZ(i, radius - radius * Math.cos(a));
    }
    p.needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uMode;          // 0 = movie, 1 = test pattern
  uniform float uContentAspect; // 2.39 / 1.90 / 1.85
  uniform float uScreenAspect;  // physical screen W/H
  uniform float uQuality;       // 1.0 = full desktop, 0.0 = lightweight mobile

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0; float a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }

  vec3 movie(vec2 uv, float aspect) {
    float t = uTime;
    vec2 p = vec2(uv.x * aspect, uv.y);
    float pan = t * 0.025;
    // dusk sky
    vec3 sky = mix(vec3(1.0, 0.55, 0.22), vec3(0.10, 0.08, 0.28), smoothstep(0.15, 0.95, uv.y));
    sky = mix(sky, vec3(0.95, 0.35, 0.35), smoothstep(0.55, 0.0, abs(uv.y - 0.38)) * 0.25);
    // sun
    vec2 sp = vec2(aspect * 0.62 + sin(t * 0.03) * 0.05, 0.36 + sin(t * 0.05) * 0.015);
    float d = length(p - sp);
    sky += vec3(1.0, 0.75, 0.4) * (smoothstep(0.075, 0.07, d) * 1.4 + exp(-d * 7.0) * 0.6);
    // clouds
    float c = fbm(vec2(p.x * 2.5 + pan * 3.0, uv.y * 6.0 + t * 0.02));
    sky = mix(sky, vec3(0.55, 0.32, 0.38), smoothstep(0.55, 0.85, c) * smoothstep(0.35, 0.8, uv.y) * 0.7);
    // far mountains
    float m1 = 0.30 + 0.07 * fbm(vec2(p.x * 1.4 + pan, 1.0));
    sky = mix(sky, vec3(0.32, 0.17, 0.30), step(uv.y, m1));
    // near hills
    float m2 = 0.22 + 0.06 * fbm(vec2(p.x * 2.2 + pan * 2.0, 4.0));
    sky = mix(sky, vec3(0.16, 0.08, 0.16), step(uv.y, m2));
    // city skyline with windows
    float bx = floor((p.x + pan * 4.0) * 26.0);
    float bh = 0.08 + hash(vec2(bx, 2.0)) * 0.12;
    if (uv.y < bh) {
      vec3 b = vec3(0.04, 0.03, 0.07);
      vec2 w = fract(vec2((p.x + pan * 4.0) * 26.0 * 4.0, uv.y * 90.0));
      float lit = step(0.55, hash(floor(vec2((p.x + pan * 4.0) * 104.0, uv.y * 90.0))));
      b += vec3(1.0, 0.75, 0.35) * lit * step(0.3, w.x) * step(0.35, w.y) * 0.75;
      sky = b;
    }
    // vignette + grain + subtle flicker
    vec2 q = uv - 0.5;
    sky *= 1.0 - dot(q, q) * 0.9;
    sky += (hash(uv * 900.0 + fract(t)) - 0.5) * 0.04;
    sky *= 0.96 + 0.04 * sin(t * 47.0);
    return sky;
  }

  // Lightweight GPU-friendly movie shader for mobile GPUs (avoids multi-octave FBM noise)
  vec3 movieFast(vec2 uv, float aspect) {
    float t = uTime;
    vec2 p = vec2(uv.x * aspect, uv.y);
    float pan = t * 0.02;
    vec3 sky = mix(vec3(1.0, 0.55, 0.22), vec3(0.10, 0.08, 0.28), smoothstep(0.15, 0.95, uv.y));
    vec2 sp = vec2(aspect * 0.62 + sin(t * 0.03) * 0.04, 0.36 + sin(t * 0.05) * 0.012);
    float d = length(p - sp);
    sky += vec3(1.0, 0.75, 0.4) * (smoothstep(0.075, 0.07, d) * 1.35 + exp(-d * 6.5) * 0.55);
    float m1 = 0.26 + 0.045 * sin((p.x + pan) * 2.4) + 0.02 * cos((p.x + pan) * 5.1);
    sky = mix(sky, vec3(0.26, 0.14, 0.25), step(uv.y, m1));
    float m2 = 0.17 + 0.03 * sin((p.x + pan * 1.8) * 3.7);
    sky = mix(sky, vec3(0.10, 0.06, 0.12), step(uv.y, m2));
    vec2 q = uv - 0.5;
    sky *= 1.0 - dot(q, q) * 0.85;
    return sky;
  }

  vec3 testPattern(vec2 uv, float aspect) {
    vec3 col;
    if (uv.y > 0.33) {
      int i = int(floor(uv.x * 7.0));
      vec3 bars[7];
      bars[0] = vec3(0.75); bars[1] = vec3(0.75, 0.75, 0.0); bars[2] = vec3(0.0, 0.75, 0.75);
      bars[3] = vec3(0.0, 0.75, 0.0); bars[4] = vec3(0.75, 0.0, 0.75); bars[5] = vec3(0.75, 0.0, 0.0);
      bars[6] = vec3(0.0, 0.0, 0.75);
      col = bars[0];
      for (int k = 0; k < 7; k++) if (k == i) col = bars[k];
    } else if (uv.y > 0.25) {
      int i = int(floor(uv.x * 7.0));
      // reverse castellations: blue, black, magenta, black, cyan, black, white
      vec3 rb[7];
      rb[0] = vec3(0.0, 0.0, 0.75); rb[1] = vec3(0.07); rb[2] = vec3(0.75, 0.0, 0.75);
      rb[3] = vec3(0.07); rb[4] = vec3(0.0, 0.75, 0.75); rb[5] = vec3(0.07); rb[6] = vec3(0.75);
      col = rb[0];
      for (int k = 0; k < 7; k++) if (k == i) col = rb[k];
    } else {
      float g = floor(uv.x * 6.0) / 5.0; // grey ramp
      col = vec3(g);
      if (uv.x > 0.5 && uv.x < 0.66) col = vec3(0.0, 0.13, 0.3);
    }
    // grid
    vec2 p = vec2(uv.x * aspect, uv.y) * 12.0;
    vec2 gl = abs(fract(p) - 0.5);
    float line = step(0.48, max(gl.x, gl.y));
    col = mix(col, vec3(1.0), line * 0.35);
    // center circle + crosshair
    vec2 c = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
    float r = length(c);
    col = mix(col, vec3(1.0), smoothstep(0.006, 0.0, abs(r - 0.42)));
    col = mix(col, vec3(1.0), step(abs(c.x), 0.002) * step(r, 0.45) + step(abs(c.y), 0.002) * step(r, 0.45));
    // corner markers
    vec2 e = min(uv, 1.0 - uv);
    col = mix(col, vec3(1.0, 0.85, 0.2), step(min(e.x * aspect, e.y), 0.008));
    return col;
  }

  void main() {
    // Fit content (letterbox / pillarbox) into the physical screen
    vec2 size = uContentAspect >= uScreenAspect
      ? vec2(1.0, uScreenAspect / uContentAspect)
      : vec2(uContentAspect / uScreenAspect, 1.0);
    vec2 cuv = (vUv - 0.5) / size + 0.5;
    if (cuv.x < 0.0 || cuv.x > 1.0 || cuv.y < 0.0 || cuv.y > 1.0) {
      // Unlit screen canvas / masking margin so 2.39:1 vs 1.85:1 edges read clearly
      vec2 border = min(vUv, 1.0 - vUv);
      float rim = step(min(border.x * uScreenAspect, border.y), 0.008);
      gl_FragColor = vec4(vec3(mix(0.028, 0.08, rim)), 1.0);
      return;
    }
    vec3 col = uMode < 0.5
      ? (uQuality < 0.5 ? movieFast(cuv, uContentAspect) : movie(cuv, uContentAspect))
      : testPattern(cuv, uContentAspect);
    gl_FragColor = vec4(col * 1.15, 1.0);
  }
`;

interface Props {
  width: number;
  height: number;
  curveRadius: number | null;
  bottomY: number;
  aspect: AspectRatio;
  mode: ScreenContentMode;
  lowPower?: boolean;
}

/** The projected image: curved/flat screen surface with procedural content. */
export default function ScreenContent({
  width,
  height,
  curveRadius,
  bottomY,
  aspect,
  mode,
  lowPower = false,
}: Props) {
  const geom = useMemo(
    () => createScreenGeometry(width, height, curveRadius, lowPower ? 32 : 96),
    [width, height, curveRadius, lowPower],
  );
  const mat = useRef<THREE.ShaderMaterial>(null);
  const initialUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uMode: { value: mode === "test" ? 1 : 0 },
      uContentAspect: { value: parseFloat(aspect) },
      uScreenAspect: { value: width / height },
      uQuality: { value: lowPower ? 0 : 1 },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // THREE.ShaderMaterial clones the uniforms prop on mount, so write directly to mat.current.uniforms
  useEffect(() => {
    const u = mat.current?.uniforms;
    if (!u) return;
    u.uMode.value = mode === "test" ? 1 : 0;
    u.uContentAspect.value = parseFloat(aspect);
    u.uScreenAspect.value = width / height;
    u.uQuality.value = lowPower ? 0 : 1;
  }, [mode, aspect, width, height, lowPower]);

  useEffect(() => () => geom.dispose(), [geom]);

  useFrame((_, dt) => {
    const u = mat.current?.uniforms;
    if (u) u.uTime.value += lowPower ? dt * 0.6 : dt;
  });

  return (
    <mesh geometry={geom} position={[0, bottomY + height / 2, 0]}>
      <shaderMaterial ref={mat} vertexShader={vertex} fragmentShader={fragment} uniforms={initialUniforms} toneMapped={false} />
    </mesh>
  );
}
