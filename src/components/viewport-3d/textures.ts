import * as THREE from "three";

/** Small procedural canvas textures (client-only). Cached per key. */
const cache = new Map<string, THREE.Texture>();

function canvasTexture(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

/** Dark cinema carpet with a subtle geometric pattern. */
export function carpetTexture() {
  const t = canvasTexture("carpet", 256, 256, (c) => {
    c.fillStyle = "#1a1219";
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = 20 + Math.random() * 22;
      c.fillStyle = `rgb(${v + 8},${v - 4},${v + 4})`;
      c.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
    }
    c.strokeStyle = "rgba(160,40,70,0.18)";
    c.lineWidth = 2;
    for (let x = 0; x <= 256; x += 64) {
      for (let y = 0; y <= 256; y += 64) {
        c.beginPath();
        c.moveTo(x, y + 32);
        c.lineTo(x + 32, y);
        c.lineTo(x + 64, y + 32);
        c.lineTo(x + 32, y + 64);
        c.closePath();
        c.stroke();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Fabric weave for acoustic wall panels. */
export function fabricTexture() {
  const t = canvasTexture("fabric", 128, 128, (c) => {
    c.fillStyle = "#808080";
    c.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 2) {
      c.fillStyle = `rgba(0,0,0,${0.08 + Math.random() * 0.06})`;
      c.fillRect(0, y, 128, 1);
    }
    for (let x = 0; x < 128; x += 2) {
      c.fillStyle = `rgba(255,255,255,${0.03 + Math.random() * 0.04})`;
      c.fillRect(x, 0, 1, 128);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Soft radial glow sprite (for sconce wash / speaker markers). */
export function glowTexture() {
  return canvasTexture("glow", 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}

/** Illuminated EXIT sign (bilingual). */
export function exitSignTexture() {
  return canvasTexture("exit", 256, 96, (c) => {
    c.fillStyle = "#047857";
    c.fillRect(0, 0, 256, 96);
    c.strokeStyle = "#A7F3D0";
    c.lineWidth = 4;
    c.strokeRect(4, 4, 248, 88);
    c.fillStyle = "#ECFDF5";
    c.font = "bold 44px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("EXIT", 100, 40);
    c.font = "bold 22px sans-serif";
    c.fillText("ทางออก", 100, 74);
    // running man arrow
    c.beginPath();
    c.moveTo(196, 30);
    c.lineTo(236, 48);
    c.lineTo(196, 66);
    c.closePath();
    c.fill();
  });
}

/** Floating label texture (speaker channel names). */
export function labelTexture(text: string, color = "#ffffff") {
  return canvasTexture(`label-${text}-${color}`, 128, 64, (c) => {
    c.fillStyle = "rgba(11,13,18,0.75)";
    c.beginPath();
    c.roundRect(4, 8, 120, 48, 12);
    c.fill();
    c.fillStyle = color;
    c.font = "bold 30px sans-serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, 64, 33);
  });
}
