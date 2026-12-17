"use client";

import type { AspectRatio, FrontRowMode, ScreenContentMode, SimulatorSettings } from "@/types/cinema";
import { FRONT_ROW_PRESETS, VIEWER_HEIGHT_PRESETS } from "@/config/site";
import { seatedEyeHeightM } from "@/lib/acoustics-optics";
import { IconCompass, IconCrosshair, IconSmartphone, IconSpeaker, IconSun, IconVolume2 } from "@/components/ui/Icons";

interface Props {
  settings: SimulatorSettings;
  onChange: (patch: Partial<SimulatorSettings>) => void;
  onResetView: () => void;
  headTurned?: boolean;
  soundLabel?: string;
  audioDemoStep?: string | null;
  onToggleAudioDemo?: () => void;
  compact?: boolean;
  className?: string;
}

export default function SimulatorControls({
  settings,
  onChange,
  onResetView,
  headTurned,
  soundLabel = "ลำโพง 3D",
  audioDemoStep,
  onToggleAudioDemo,
  compact,
  className,
}: Props) {
  const eyeCm = Math.round(seatedEyeHeightM(settings.viewerHeightCm) * 100);

  const setFrontMode = (mode: FrontRowMode) => {
    const presetCm = FRONT_ROW_PRESETS[mode].cm;
    onChange({
      frontRowMode: mode,
      frontPersonHeightCm:
        mode === "empty"
          ? 0
          : mode === "custom"
            ? settings.frontPersonHeightCm || presetCm
            : presetCm,
      ...(mode === "empty" ? { frontPhoneGlare: false } : {}),
    });
  };

  const togglePhoneGlare = () => {
    if (settings.frontPhoneGlare) {
      onChange({ frontPhoneGlare: false });
    } else if (settings.frontRowMode === "empty") {
      onChange({
        frontRowMode: "average",
        frontPersonHeightCm: FRONT_ROW_PRESETS.average.cm,
        frontPhoneGlare: true,
      });
    } else {
      onChange({ frontPhoneGlare: true });
    }
  };

  return (
    <div className={`panel ${compact ? "p-2.5" : "p-3"} space-y-2.5 ${className ?? ""}`}>
      {/* Viewer Height */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="hud-label">ส่วนสูงผู้ชม (Viewer Height)</span>
          <span className="tabular font-mono text-xs text-gold">
            {settings.viewerHeightCm} ซม.{" "}
            <span className="text-[10px] text-zinc-400">(ระดับตา {eyeCm} ซม.)</span>
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {VIEWER_HEIGHT_PRESETS.map((p) => {
            const active = settings.viewerHeightCm === p.cm;
            return (
              <button
                key={p.cm}
                type="button"
                onClick={() => onChange({ viewerHeightCm: p.cm })}
                className={`chip tabular ${active ? "chip-active" : ""}`}
              >
                <span>{p.cm}</span>
                <span className="text-[10px] opacity-80">{p.th}</span>
              </button>
            );
          })}
          <input
            type="range"
            min={140}
            max={205}
            step={1}
            aria-label="กำหนดส่วนสูงผู้ชม"
            value={settings.viewerHeightCm}
            onChange={(e) => onChange({ viewerHeightCm: Number(e.target.value) })}
            className="ml-auto min-w-[100px] flex-1"
          />
        </div>
      </div>

      {/* Front-Row Obstruction */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="hud-label">คนนั่งแถวหน้า (Front-Row Obstruction)</span>
          <span className="tabular font-mono text-xs text-zinc-200">
            {settings.frontRowMode === "empty" ? "ว่าง" : `${settings.frontPersonHeightCm} ซม.`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(["empty", "average", "tall", "custom"] as FrontRowMode[]).map((mode) => {
            const p = FRONT_ROW_PRESETS[mode];
            const active = settings.frontRowMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setFrontMode(mode)}
                className={`chip tabular ${active ? "chip-active" : ""}`}
              >
                {p.th}
              </button>
            );
          })}
          {settings.frontRowMode === "custom" && (
            <input
              type="range"
              min={145}
              max={205}
              step={1}
              aria-label="ความสูงคนนั่งแถวหน้า"
              value={settings.frontPersonHeightCm || 175}
              onChange={(e) => onChange({ frontPersonHeightCm: Number(e.target.value) })}
              className="ml-auto min-w-[90px] flex-1"
            />
          )}
          <button
            type="button"
            aria-pressed={settings.frontPhoneGlare}
            onClick={togglePhoneGlare}
            className={`chip ${settings.frontPhoneGlare ? "border-sky-400/70 bg-sky-500/15 text-sky-200" : ""}`}
            title="จำลองแสงจอมือถือจากคนนั่งแถวหน้า"
          >
            <IconSmartphone className="h-3.5 w-3.5" />
            <span>คนหน้าเล่นมือถือ</span>
          </button>
        </div>
      </div>

      {/* Screen Aspect, Calibration, Speakers, Reset View */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-metal/80 pt-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(["2.39", "1.90", "1.85"] as AspectRatio[]).map((aspect) => (
            <button
              key={aspect}
              type="button"
              onClick={() => onChange({ aspect })}
              className={`chip tabular ${settings.aspect === aspect ? "chip-active" : ""}`}
            >
              {aspect === "2.39"
                ? "2.39:1 Scope"
                : aspect === "1.90"
                  ? "1.90:1 IMAX"
                  : "1.85:1 Flat"}
            </button>
          ))}
          {(
            [
              ["movie", "ภาพยนตร์"],
              ["test", "Test Pattern"],
            ] as [ScreenContentMode, string][]
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => onChange({ screenMode: mode })}
              className={`chip ${settings.screenMode === mode ? "chip-active" : ""}`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChange({ showSpeakers: !settings.showSpeakers })}
            className={`chip ${settings.showSpeakers ? "chip-active" : ""}`}
          >
            <IconSpeaker className="h-3.5 w-3.5" />
            <span>{soundLabel}</span>
          </button>
          <button
            type="button"
            aria-pressed={settings.houseLightsOn}
            onClick={() => onChange({ houseLightsOn: !settings.houseLightsOn })}
            className={`chip ${settings.houseLightsOn ? "chip-active" : ""}`}
            title="เปิด/ปิดไฟส่องสว่างในโรง (จำลองช่วงก่อนฉาย)"
          >
            <IconSun className="h-3.5 w-3.5" />
            <span>{settings.houseLightsOn ? "ไฟโรง: เปิด" : "ไฟโรง: ปิด"}</span>
          </button>
          <button
            type="button"
            aria-pressed={settings.cameraMode === "overview"}
            onClick={() =>
              onChange({
                cameraMode: settings.cameraMode === "overview" ? "pov" : "overview",
              })
            }
            className={`chip ${settings.cameraMode === "overview" ? "chip-active" : ""}`}
            title="สลับมุมคนนั่ง (POV) กับมุมกว้างเห็นโครงสร้างทั้งโรง"
          >
            <IconCompass className="h-3.5 w-3.5" />
            <span>{settings.cameraMode === "overview" ? "มุมกว้างทั้งโรง" : "มุมคนนั่ง (POV)"}</span>
          </button>
          {onToggleAudioDemo && (
            <button
              type="button"
              aria-pressed={Boolean(audioDemoStep)}
              onClick={onToggleAudioDemo}
              className={`chip ${audioDemoStep ? "border-emerald-400/70 bg-emerald-500/15 text-emerald-200" : ""}`}
              title="จำลองสมดุลเสียง 3D จากพิกัดลำโพงจริงของโรงนี้ (แนะนำใส่หูฟัง)"
            >
              <IconVolume2 className="h-3.5 w-3.5" />
              <span>{audioDemoStep ? `กำลังเล่น: ${audioDemoStep}` : "ลองฟังเสียง 3D"}</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onResetView}
          className={`btn-ghost text-xs ${
            headTurned ? "border-gold/70 bg-gold/10 text-gold" : ""
          }`}
        >
          <IconCrosshair className="h-3.5 w-3.5" />
          <span>รีเซ็ตมุมมองกลางจอ</span>
        </button>
      </div>
    </div>
  );
}
