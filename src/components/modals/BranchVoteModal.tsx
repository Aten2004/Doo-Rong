"use client";

import { useEffect, useState, type FormEvent } from "react";
import { IconCheck, IconThumbsUp, IconX } from "@/components/ui/Icons";

interface BranchVoteItem {
  key: string;
  label: string;
  area?: string;
  votes: number;
  voted: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function BranchVoteModal({ open, onClose }: Props) {
  const [items, setItems] = useState<BranchVoteItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [customName, setCustomName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [setupRequired, setSetupRequired] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);

    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch("/api/votes/branches", { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as {
          items?: BranchVoteItem[];
          setupRequired?: boolean;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error ?? "โหลดผลโหวตไม่สำเร็จ");
          return;
        }
        setItems(data.items ?? []);
        setSetupRequired(Boolean(data.setupRequired));
      })
      .catch(() => {
        if (!cancelled) setError("เชื่อมต่อไม่สำเร็จ");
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

  const maxVotes = Math.max(1, ...items.map((it) => it.votes));

  const handleToggleVote = async (branchKey: string, branchLabel: string) => {
    if (busyKey) return;
    setBusyKey(branchKey);
    setError(null);
    try {
      const res = await fetch("/api/votes/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchKey, branchLabel }),
      });
      const data = (await res.json()) as {
        items?: BranchVoteItem[];
        setupRequired?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "บันทึกโหวตไม่สำเร็จ");
        return;
      }
      if (data.items) setItems(data.items);
      setSetupRequired(Boolean(data.setupRequired));
    } catch {
      setError("เชื่อมต่อไม่สำเร็จ กรุณาลองใหม่");
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddCustom = async (e: FormEvent) => {
    e.preventDefault();
    const label = customName.trim();
    if (label.length < 2) {
      setError("กรุณาพิมพ์ชื่อสาขาอย่างน้อย 2 ตัวอักษร");
      return;
    }
    await handleToggleVote("", label);
    setCustomName("");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="โหวตสาขาที่อยากให้เพิ่มในดูโรง"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="panel flex max-h-[86dvh] w-full max-w-lg flex-col rounded-t-2xl border-gold/30 bg-charcoal sm:rounded-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-metal px-5 py-3.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gold/40 bg-gold/15 text-gold">
              <IconThumbsUp className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                โหวตสาขาที่อยากให้เพิ่มต่อไป
              </h2>
              <p className="text-[11px] text-zinc-400">
                กดโหวตได้เลยไม่ต้องล็อกอิน (1 อุปกรณ์ / 1 เสียงต่อสาขา)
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

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4 scrollbar-thin">
          {setupRequired && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              ระบบโหวตกำลังรอสร้างตาราง <code className="font-mono">branch_votes</code> ในฐานข้อมูล (เมื่อเพิ่มตารางแล้วจะเริ่มบันทึกคะแนนทันที)
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-crimson/50 bg-crimson/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-2 py-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-12 animate-pulse rounded-xl border border-metal bg-obsidian/60"
                />
              ))}
            </div>
          ) : (
            items.map((item, idx) => {
              const pct = Math.round((item.votes / maxVotes) * 100);
              const isBusy = busyKey === item.key;
              return (
                <div
                  key={item.key}
                  className={`rounded-xl border px-3 py-2.5 transition ${
                    item.voted
                      ? "border-gold/50 bg-gold/10"
                      : "border-metal bg-obsidian/70"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="tabular font-mono text-[10px] text-zinc-500">
                          #{idx + 1}
                        </span>
                        <span className="truncate text-xs font-semibold text-zinc-100">
                          {item.label}
                        </span>
                      </div>
                      {item.area && (
                        <div className="text-[10px] text-zinc-400">{item.area}</div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(busyKey) || setupRequired}
                      onClick={() => void handleToggleVote(item.key, item.label)}
                      className={`chip tabular shrink-0 px-2.5 py-1 text-[11px] ${
                        item.voted
                          ? "chip-active"
                          : "border-metal hover:border-gold/60 hover:text-gold"
                      }`}
                    >
                      {item.voted ? (
                        <IconCheck className="h-3 w-3" />
                      ) : (
                        <IconThumbsUp className="h-3 w-3" />
                      )}
                      <span>{isBusy ? "..." : item.votes.toLocaleString()}</span>
                    </button>
                  </div>

                  {item.votes > 0 && (
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-metal">
                      <div
                        className="h-full bg-gold/80 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Suggest Custom Branch */}
        <form
          onSubmit={(e) => void handleAddCustom(e)}
          className="shrink-0 border-t border-metal bg-obsidian/60 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          <label className="mb-1.5 block text-[11px] font-medium text-zinc-300">
            ไม่มีสาขาที่ต้องการ? เสนอชื่อสาขาเพิ่มได้เลย
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              maxLength={60}
              placeholder="เช่น ฟิวเจอร์พาร์ค รังสิต, โคราช, ชลบุรี..."
              className="min-w-0 flex-1 rounded-lg border border-metal bg-panel px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-gold focus:outline-none"
            />
            <button
              type="submit"
              disabled={Boolean(busyKey) || setupRequired}
              className="btn-gold shrink-0 px-3.5 py-1.5 text-xs"
            >
              เสนอ + โหวต
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
