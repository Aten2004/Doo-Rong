"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { FeedbackCategory } from "@/types/feedback";
import { IconCheck, IconMessageSquare, IconSend, IconStar, IconX } from "@/components/ui/Icons";

interface Props {
  open: boolean;
  onClose: () => void;
  auditoriumCode: string;
  seatCode: string;
}

const CATEGORIES: { value: FeedbackCategory; label: string }[] = [
  { value: "suggestion", label: "ข้อเสนอแนะ" },
  { value: "bug", label: "แจ้งบั๊ก / ผิดพลาด" },
  { value: "theater_request", label: "ขอเพิ่มโรง/สาขา" },
  { value: "other", label: "อื่นๆ" },
];

export default function FeedbackModal({ open, onClose, auditoriumCode, seatCode }: Props) {
  const [category, setCategory] = useState<FeedbackCategory>("suggestion");
  const [rating, setRating] = useState<number>(0);
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (message.trim().length < 2) {
      setError("กรุณาพิมพ์ข้อความอย่างน้อย 2 ตัวอักษร");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          rating: rating > 0 ? rating : null,
          message: message.trim(),
          contact: contact.trim() || null,
          auditoriumCode,
          seatCode,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "ส่งฟีดแบคไม่สำเร็จ");
      } else {
        setSent(true);
        setMessage("");
        setRating(0);
      }
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่");
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setSent(false);
    setError(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ส่งฟีดแบคให้ผู้พัฒนา ดูโรง"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) resetAndClose();
      }}
    >
      <div className="panel w-full max-w-md border-metal bg-charcoal p-5 text-zinc-100">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-gold/40 bg-gold/15 text-gold">
              <IconMessageSquare className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">ส่งฟีดแบค · ดูโรง</h2>
              <p className="text-[11px] text-zinc-400">
                ตำแหน่งปัจจุบัน: <span className="tabular font-mono text-zinc-300">{auditoriumCode}</span> ·{" "}
                <span className="tabular font-mono text-gold">{seatCode}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="ปิดหน้าต่างฟีดแบค"
            className="btn-ghost h-8 w-8 p-0"
          >
            <IconX className="h-4 w-4" />
          </button>
        </div>

        {sent ? (
          <div className="mt-5 space-y-4 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
              <IconCheck className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="text-sm font-semibold text-zinc-100">ส่งฟีดแบคเรียบร้อยแล้ว</div>
              <p className="text-xs text-zinc-400">
                ขอบคุณมากครับ ข้อความของคุณถูกส่งถึงผู้ดูแลเว็บแล้ว
              </p>
            </div>
            <button type="button" onClick={resetAndClose} className="btn-gold w-full py-2.5 text-xs">
              กลับสู่หน้าจำลองที่นั่ง
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            {/* Category */}
            <div className="space-y-1.5">
              <span className="hud-label">หัวข้อ</span>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setCategory(c.value)}
                    className={`chip ${category === c.value ? "chip-active" : ""}`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional 1-5 rating */}
            <div className="flex items-center justify-between gap-2">
              <span className="hud-label">ความพึงพอใจ (ไม่บังคับ)</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(rating === n ? 0 : n)}
                    aria-label={`ให้คะแนน ${n} ดาว`}
                    className={`rounded-md p-1 transition ${
                      n <= rating ? "text-gold" : "text-zinc-600 hover:text-zinc-400"
                    }`}
                  >
                    <IconStar className="h-4 w-4" />
                  </button>
                ))}
              </div>
            </div>

            {/* Message */}
            <div className="space-y-1">
              <label htmlFor="fb-message" className="hud-label block">
                รายละเอียด / ข้อเสนอแนะ
              </label>
              <textarea
                id="fb-message"
                rows={4}
                required
                maxLength={2000}
                placeholder="เช่น อยากให้เพิ่มโรงสาขา..., ผังที่นั่งแถว..., หรือพบปัญหาตรงไหน..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-lg border border-metal bg-obsidian px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-gold focus:outline-none"
              />
            </div>

            {/* Optional Contact */}
            <div className="space-y-1">
              <label htmlFor="fb-contact" className="hud-label block">
                ช่องทางติดต่อกลับ (ไม่บังคับ)
              </label>
              <input
                id="fb-contact"
                type="text"
                maxLength={200}
                placeholder="อีเมล หรือ Line / IG (ถ้าต้องการให้ตอบกลับ)"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                className="w-full rounded-lg border border-metal bg-obsidian px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-gold focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-lg border border-crimson/50 bg-crimson/10 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button type="button" onClick={resetAndClose} className="btn-ghost px-3 py-2 text-xs">
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-gold px-4 py-2 text-xs"
              >
                <IconSend className="h-3.5 w-3.5" />
                <span>{submitting ? "กำลังส่ง..." : "ส่งฟีดแบค"}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
