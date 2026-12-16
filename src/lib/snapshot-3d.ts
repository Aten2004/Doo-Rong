export interface SnapshotMeta {
  branchName: string;
  audName: string;
  audCode: string;
  seatCode: string;
  zoneLabel: string;
  ratingLabel: string;
  distanceM: number;
  verticalAngleDeg: number;
  audioScore: number;
  aspect: string;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to decode 3D capture image"));
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/**
 * Compose a 1280x820 share-ready 3D seat POV card with metadata footer.
 * Note: strictly renders the procedural 3D viewport (no copyrighted cinema content).
 */
export async function composeSnapshotCard(rawDataUrl: string, meta: SnapshotMeta): Promise<Blob> {
  const img = await loadImage(rawDataUrl);
  const W = 1280;
  const VIEW_H = 700;
  const FOOT_H = 120;
  const H = VIEW_H + FOOT_H;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  // 1) Top 3D POV viewport (center-cropped cover fit)
  ctx.fillStyle = "#07080C";
  ctx.fillRect(0, 0, W, H);

  const srcAspect = img.width / Math.max(1, img.height);
  const dstAspect = W / VIEW_H;
  let sx = 0,
    sy = 0,
    sw = img.width,
    sh = img.height;
  if (srcAspect > dstAspect) {
    sw = img.height * dstAspect;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / dstAspect;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, VIEW_H);

  // Subtle top & bottom gradient scrims for legibility
  const topGrad = ctx.createLinearGradient(0, 0, 0, 96);
  topGrad.addColorStop(0, "rgba(11, 13, 18, 0.72)");
  topGrad.addColorStop(1, "rgba(11, 13, 18, 0)");
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, W, 96);

  // Top-left context pill
  ctx.font = "600 18px Prompt, Inter, sans-serif";
  const topText = `${meta.branchName} · ${meta.audName}`;
  const pillW = Math.min(W - 64, ctx.measureText(topText).width + 36);
  drawRoundedRect(ctx, 28, 24, pillW, 40, 20);
  ctx.fillStyle = "rgba(11, 13, 18, 0.78)";
  ctx.fill();
  ctx.strokeStyle = "rgba(212, 175, 55, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = "#F4F4F5";
  ctx.textBaseline = "middle";
  ctx.fillText(topText, 46, 45, W - 100);

  // 2) Bottom Obsidian Footer Card
  ctx.fillStyle = "#0B0D12";
  ctx.fillRect(0, VIEW_H, W, FOOT_H);
  ctx.fillStyle = "#D4AF37";
  ctx.fillRect(0, VIEW_H, W, 2.5);

  // Gold Seat Badge
  drawRoundedRect(ctx, 32, VIEW_H + 24, 132, 72, 14);
  ctx.fillStyle = "rgba(212, 175, 55, 0.16)";
  ctx.fill();
  ctx.strokeStyle = "rgba(212, 175, 55, 0.7)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#F5D061";
  ctx.font = "700 34px Inter, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(meta.seatCode, 98, VIEW_H + 62);

  // Seat details & telemetry
  ctx.textAlign = "left";
  ctx.fillStyle = "#FAFAFA";
  ctx.font = "600 24px Prompt, Inter, sans-serif";
  ctx.fillText(`${meta.zoneLabel}  ·  ${meta.ratingLabel}`, 186, VIEW_H + 44, 720);

  ctx.fillStyle = "#A1A1AA";
  ctx.font = "400 18px Prompt, Inter, sans-serif";
  ctx.fillText(
    `ระยะห่างจอ ${meta.distanceM.toFixed(1)} ม.  ·  มุมเงย ${meta.verticalAngleDeg.toFixed(1)}°  ·  เสียง ${meta.audioScore}%  ·  สัดส่วนภาพ ${meta.aspect}:1`,
    186,
    VIEW_H + 80,
    760,
  );

  // Bottom-right Brand Watermark
  ctx.textAlign = "right";
  ctx.fillStyle = "#D4AF37";
  ctx.font = "700 24px Prompt, Inter, sans-serif";
  ctx.fillText("ดูโรง (DooRong)", W - 32, VIEW_H + 44);

  ctx.fillStyle = "#71717A";
  ctx.font = "500 16px Inter, sans-serif";
  ctx.fillText("doorong.vercel.app · จำลองมุมมอง 3D", W - 32, VIEW_H + 78);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Failed to encode snapshot PNG"));
      },
      "image/png",
      0.95,
    );
  });
}

export async function shareOrDownloadSnapshot(
  blob: Blob,
  fileName: string,
  shareTitle: string,
): Promise<"shared" | "downloaded" | "cancelled"> {
  const file = new File([blob], fileName, { type: "image/png" });
  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
  };
  if (typeof nav.share === "function" && typeof nav.canShare === "function") {
    try {
      if (nav.canShare({ files: [file] })) {
        await nav.share({
          title: shareTitle,
          text: `${shareTitle} · จำลองมุมมอง 3D จากดูโรง`,
          files: [file],
        });
        return "shared";
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return "cancelled";
      }
      // Fall through to direct download
    }
  }

  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  return "downloaded";
}
