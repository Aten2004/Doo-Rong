"use client";

import { useEffect } from "react";
import { LATEST_RELEASE } from "@/config/changelog";
import { SITE } from "@/config/site";
import { IconCheck, IconSparkles, IconX } from "@/components/ui/Icons";

interface Props {
  open: boolean;
  onClose: () => void;
  onOpenStatus: () => void;
}

export default function WhatsNewModal({ open, onClose, onOpenStatus }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`มีอะไรใหม่ใน ${SITE.nameTh} ${LATEST_RELEASE.version}`}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="panel w-full max-w-lg rounded-t-2xl border-gold/40 bg-charcoal p-5 sm:rounded-2xl">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-gold/45 bg-gold/15 text-gold">
              <IconSparkles className="h-4 w-4" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-gold/45 bg-gold/15 px-2 py-0.5 font-mono text-[10px] font-bold text-gold">
                  {LATEST_RELEASE.version}
                </span>
                <span className="text-[11px] text-zinc-400">{LATEST_RELEASE.date}</span>
              </div>
              <h2 className="mt-0.5 text-sm font-semibold text-zinc-100 sm:text-base">
                ดูโรงอัปเดตใหม่! มีอะไรเพิ่มบ้าง
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างอัปเดต"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-panel hover:text-zinc-100"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-3 text-xs font-medium text-gold/95">{LATEST_RELEASE.title}</p>

        <ul className="space-y-2 rounded-xl border border-metal bg-obsidian/70 p-3.5 text-xs leading-relaxed text-zinc-200">
          {LATEST_RELEASE.highlights.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <IconCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gold" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenStatus();
            }}
            className="btn-ghost w-full justify-center py-2 text-xs sm:w-auto"
          >
            ดูสถานะเว็บและประวัติทั้งหมด
          </button>
          <button
            type="button"
            onClick={onClose}
            className="btn-gold w-full justify-center px-5 py-2 text-xs sm:w-auto"
          >
            รับทราบ · เริ่มใช้งาน
          </button>
        </div>
      </div>
    </div>
  );
}
