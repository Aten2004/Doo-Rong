import { useEffect, useState } from "react";
import { IconDownload, IconShare, IconX } from "@/components/ui/Icons";

interface InstallPromptHandle {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface Props {
  installPrompt: InstallPromptHandle | null;
  onInstall: () => Promise<void>;
}

type MobilePlatform = "ios-safari" | "inapp" | "other";

const DISMISS_KEY = "doorong_pwa_dismissed_at";
const DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function detectMobilePlatform(): { standalone: boolean; platform: MobilePlatform } {
  const nav = navigator as Navigator & { standalone?: boolean };
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;

  const ua = navigator.userAgent || "";
  const isInApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|Twitter|TikTok/i.test(ua);
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  if (isInApp) return { standalone, platform: "inapp" };
  if (isIos) return { standalone, platform: "ios-safari" };
  return { standalone, platform: "other" };
}

export default function PwaInstallBanner({ installPrompt, onInstall }: Props) {
  const [mounted, setMounted] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [platform, setPlatform] = useState<MobilePlatform>("other");
  const [showSteps, setShowSteps] = useState(false);

  useEffect(() => {
    setMounted(true);
    const info = detectMobilePlatform();
    setStandalone(info.standalone);
    setPlatform(info.platform);

    try {
      const raw = localStorage.getItem(DISMISS_KEY);
      if (raw && Date.now() - Number(raw) < DISMISS_TTL_MS) {
        setDismissed(true);
      }
    } catch {
      // ignore storage errors in private / in-app webviews
    }
  }, []);

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
  };

  if (!mounted || standalone || dismissed) return null;

  // On standard Android/Desktop browsers without an active installPrompt (e.g. already installed or unsupported), stay hidden
  const hasNativePrompt = installPrompt !== null;
  if (!hasNativePrompt && platform === "other") return null;

  return (
    <div className="shrink-0 border-b border-gold/25 bg-charcoal px-3 py-2 lg:hidden">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/icon-192.png"
            alt="ดูโรง"
            width={34}
            height={34}
            className="h-[34px] w-[34px] shrink-0 rounded-lg border border-metal object-cover"
          />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-xs font-semibold text-zinc-100">
              {platform === "ios-safari" && !hasNativePrompt
                ? "เพิ่ม ดูโรง ไว้หน้าจอโฮม"
                : "ติดตั้งแอป ดูโรง"}
            </div>
            <div className="truncate text-[11px] text-zinc-400">
              {hasNativePrompt
                ? "เปิดไว เต็มจอ เหมือนแอปจริง"
                : platform === "inapp"
                  ? "เปิดใน Safari / Chrome เพื่อติดตั้งลงเครื่อง"
                  : "กดปุ่มแชร์ แล้วเลือก เพิ่มไปยังหน้าจอโฮม"}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {hasNativePrompt ? (
            <button
              type="button"
              onClick={() => void onInstall()}
              className="btn-gold px-3 py-1.5 text-xs"
            >
              <IconDownload className="h-3.5 w-3.5" />
              <span>ติดตั้ง</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowSteps((v) => !v)}
              aria-expanded={showSteps}
              className="chip border-gold/45 text-gold hover:bg-gold/15"
            >
              <span>{platform === "inapp" ? "วิธีเปิด" : "วิธีติดตั้ง"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={dismiss}
            aria-label="ปิดแถบติดตั้งแอป"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-panel hover:text-zinc-200"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>
      </div>

      {showSteps && !hasNativePrompt && (
        <div className="mt-2 rounded-lg border border-metal bg-obsidian/85 px-3 py-2 text-[11px] leading-relaxed text-zinc-300">
          {platform === "ios-safari" ? (
            <div className="flex items-start gap-2">
              <IconShare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
              <span>
                1) แตะปุ่ม <strong>แชร์ (Share)</strong> ที่แถบล่าง Safari → 2) เลื่อนลงแล้วเลือก{" "}
                <strong className="text-gold">เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong>
              </span>
            </div>
          ) : (
            <div>
              แตะเมนู <strong>⋯</strong> (หรือไอคอนมุมบน/ล่างขวา) แล้วเลือก{" "}
              <strong className="text-gold">เปิดในเบราว์เซอร์ (Safari / Chrome)</strong>{" "}
              จากนั้นจะกดติดตั้งลงหน้าจอโฮมได้ทันทีครับ
            </div>
          )}
        </div>
      )}
    </div>
  );
}
