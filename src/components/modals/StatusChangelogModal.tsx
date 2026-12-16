"use client";

import { useEffect, useState } from "react";
import { CHANGELOG } from "@/config/changelog";
import { SITE } from "@/config/site";
import { IconActivity, IconSparkles, IconX } from "@/components/ui/Icons";

interface StatusPayload {
  status: "operational" | "degraded";
  version: string;
  revisionNote: string;
  time: string;
  storageMode: "supabase" | "local";
  totalBranches: number;
  totalAuditoriums: number;
  totalVisits: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function StatusChangelogModal({ open, onClose }: Props) {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);

    let cancelled = false;
    setLoading(true);
    const t0 = performance.now();
    fetch("/api/status", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<StatusPayload>) : null))
      .then((data) => {
        if (cancelled) return;
        setLatencyMs(Math.round(performance.now() - t0));
        if (data) setStatus(data);
      })
      .catch(() => {
        if (!cancelled) setLatencyMs(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="สถานะเว็บและบันทึกการอัปเดต"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="panel flex max-h-[88dvh] w-full max-w-2xl flex-col rounded-t-2xl border-gold/30 bg-charcoal sm:rounded-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-metal px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
              <IconActivity className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                สถานะระบบ &amp; อัปเดตล่าสุด ({SITE.nameTh})
              </h2>
              <p className="text-[11px] text-zinc-400">
                เวอร์ชันปัจจุบัน {SITE.version} · {SITE.revisionNote}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-panel hover:text-zinc-100"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 scrollbar-thin">
          {/* 1. Live System Status */}
          <section className="rounded-xl border border-metal bg-obsidian/70 p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full ${
                    loading
                      ? "bg-amber-400"
                      : status?.status === "degraded"
                        ? "bg-rose-400"
                        : "bg-emerald-400"
                  }`}
                />
                <span className="text-xs font-semibold text-zinc-100">
                  {loading
                    ? "กำลังตรวจสอบสถานะระบบ..."
                    : status?.status === "degraded"
                      ? "ระบบบางส่วนตอบสนองช้า"
                      : "ระบบออนไลน์ปกติ (Operational)"}
                </span>
              </div>
              {latencyMs !== null && (
                <span className="tabular rounded-md border border-metal bg-panel px-2 py-0.5 font-mono text-[10px] text-zinc-300">
                  ตอบสนอง {latencyMs} ms
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border border-metal/80 bg-charcoal/70 px-3 py-2">
                <div className="text-[10px] text-zinc-400">ผู้ใช้งานสะสม</div>
                <div className="tabular mt-0.5 font-mono text-sm font-bold text-gold">
                  {status ? `${status.totalVisits.toLocaleString()} ครั้ง` : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-metal/80 bg-charcoal/70 px-3 py-2">
                <div className="text-[10px] text-zinc-400">สาขาในระบบ</div>
                <div className="tabular mt-0.5 font-mono text-sm font-bold text-zinc-100">
                  {status ? `${status.totalBranches} สาขา` : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-metal/80 bg-charcoal/70 px-3 py-2">
                <div className="text-[10px] text-zinc-400">โรงภาพยนตร์รวม</div>
                <div className="tabular mt-0.5 font-mono text-sm font-bold text-zinc-100">
                  {status ? `${status.totalAuditoriums} โรง` : "—"}
                </div>
              </div>
              <div className="rounded-lg border border-metal/80 bg-charcoal/70 px-3 py-2">
                <div className="text-[10px] text-zinc-400">ฐานข้อมูล</div>
                <div className="mt-0.5 font-mono text-xs font-semibold text-emerald-300">
                  {status?.storageMode === "supabase" ? "Live Cloud DB" : "Local Seed"}
                </div>
              </div>
            </div>
          </section>

          {/* 2. Changelog Timeline */}
          <section>
            <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
              <IconSparkles className="h-3.5 w-3.5 text-gold" />
              <span>บันทึกอัปเดตล่าสุด (Changelog)</span>
            </div>

            <div className="space-y-2.5">
              {CHANGELOG.map((entry, idx) => (
                <div
                  key={entry.version}
                  className={`rounded-xl border p-3.5 ${
                    idx === 0
                      ? "border-gold/40 bg-gold/5"
                      : "border-metal bg-obsidian/50"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                          idx === 0
                            ? "border border-gold/50 bg-gold/15 text-gold"
                            : "border border-metal bg-panel text-zinc-300"
                        }`}
                      >
                        {entry.version}
                      </span>
                      <span className="text-xs font-semibold text-zinc-100">
                        {entry.title}
                      </span>
                    </div>
                    <span className="text-[11px] text-zinc-400">{entry.date}</span>
                  </div>

                  <ul className="mt-2 space-y-1 text-[11px] leading-relaxed text-zinc-300">
                    {entry.highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-gold/80" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {/* 3. About Note */}
          <section className="rounded-xl border border-metal/80 bg-obsidian/50 px-3.5 py-2.5 text-[11px] leading-relaxed text-zinc-400">
            <strong className="text-zinc-200">เกี่ยวกับ {SITE.nameTh} ({SITE.brandShort}):</strong>{" "}
            เว็บจำลองมุมมอง 3D ระดับสายตาจริงตามสเกลเมตรและผังที่นั่งอ้างอิง เพื่อช่วยวางแผนเลือกตำแหน่งที่นั่งล่วงหน้าก่อนซื้อตั๋ว (จัดทำขึ้นเพื่อการศึกษาและช่วยตัดสินใจ ไม่ใช่เว็บทางการของเครือโรงภาพยนตร์)
          </section>
        </div>
      </div>
    </div>
  );
}
