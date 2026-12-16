"use client";

import { useEffect, useState } from "react";
import { IconThumbsUp } from "@/components/ui/Icons";

interface SeatTagItem {
  key: string;
  label: string;
  count: number;
  voted: boolean;
}

interface Props {
  audKey: string;
  rowLabel: string;
}

const tagCache = new Map<string, { tags: SeatTagItem[]; setupRequired: boolean }>();

export default function RowExperienceTags({ audKey, rowLabel }: Props) {
  const cacheKey = `${audKey}|${rowLabel}`;
  const [tags, setTags] = useState<SeatTagItem[]>(() => tagCache.get(cacheKey)?.tags ?? []);
  const [setupRequired, setSetupRequired] = useState(
    () => tagCache.get(cacheKey)?.setupRequired ?? false,
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    const cached = tagCache.get(cacheKey);
    if (cached) {
      setTags(cached.tags);
      setSetupRequired(cached.setupRequired);
      return;
    }

    let cancelled = false;
    fetch(
      `/api/votes/seat-tags?aud=${encodeURIComponent(audKey)}&row=${encodeURIComponent(rowLabel)}`,
      { cache: "no-store" },
    )
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{ tags?: SeatTagItem[]; setupRequired?: boolean }>)
          : null,
      )
      .then((data) => {
        if (cancelled || !data?.tags) return;
        const entry = { tags: data.tags, setupRequired: Boolean(data.setupRequired) };
        tagCache.set(cacheKey, entry);
        setTags(entry.tags);
        setSetupRequired(entry.setupRequired);
      })
      .catch(() => {
        // fail silently so HUD stays clean
      });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, audKey, rowLabel]);

  if (setupRequired || tags.length === 0) return null;

  const handleToggle = async (tagKey: string) => {
    if (busyKey) return;
    setBusyKey(tagKey);

    // Optimistic toggle
    setTags((prev) =>
      prev.map((t) =>
        t.key === tagKey
          ? {
              ...t,
              voted: !t.voted,
              count: Math.max(0, t.count + (t.voted ? -1 : 1)),
            }
          : t,
      ),
    );

    try {
      const res = await fetch("/api/votes/seat-tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audCode: audKey, rowLabel, tagKey }),
      });
      const data = (await res.json()) as {
        tags?: SeatTagItem[];
        setupRequired?: boolean;
      };
      if (res.ok && data.tags) {
        const entry = { tags: data.tags, setupRequired: Boolean(data.setupRequired) };
        tagCache.set(cacheKey, entry);
        setTags(entry.tags);
        setSetupRequired(entry.setupRequired);
      }
    } catch {
      // keep optimistic UI or ignore transient errors
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-zinc-400">
        <IconThumbsUp className="h-3 w-3 text-gold" />
        <span>รีวิวแถว {rowLabel}:</span>
      </span>
      {tags.map((tag) => (
        <button
          key={tag.key}
          type="button"
          disabled={Boolean(busyKey)}
          onClick={() => void handleToggle(tag.key)}
          className={`tabular inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] transition ${
            tag.voted
              ? "border-gold/60 bg-gold/15 font-semibold text-gold"
              : "border-metal bg-obsidian/70 text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"
          }`}
          title={`กดเพื่อให้คะแนน "${tag.label}" สำหรับแถว ${rowLabel} (ไม่ต้องล็อกอิน)`}
        >
          <span>{tag.label}</span>
          {tag.count > 0 && <span className="font-mono text-[9px] opacity-85">{tag.count}</span>}
        </button>
      ))}
    </div>
  );
}
