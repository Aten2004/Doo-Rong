"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { SITE } from "@/config/site";
import type { AdminOverview, FeedbackCategory, FeedbackStatus } from "@/types/feedback";
import {
  IconAlertTriangle,
  IconArrowLeft,
  IconBarChart,
  IconCheck,
  IconLock,
  IconLogOut,
  IconMessageSquare,
  IconRefresh,
  IconTrash,
  IconUsers,
} from "@/components/ui/Icons";

interface Props {
  initialAuthed: boolean;
}

const CATEGORY_LABEL: Record<FeedbackCategory, string> = {
  suggestion: "ข้อเสนอแนะ",
  bug: "แจ้งบั๊ก",
  theater_request: "ขอเพิ่มโรง",
  other: "อื่นๆ",
};

const STATUS_STYLE: Record<FeedbackStatus, { label: string; cls: string }> = {
  new: { label: "ใหม่", cls: "border-gold/50 bg-gold/15 text-gold" },
  reviewed: { label: "อ่านแล้ว", cls: "border-sky-500/40 bg-sky-500/15 text-sky-300" },
  resolved: { label: "แก้ไขแล้ว", cls: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300" },
};

function formatDateTimeBkk(iso: string) {
  try {
    return new Intl.DateTimeFormat("th-TH", {
      timeZone: "Asia/Bangkok",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function AdminDashboard({ initialAuthed }: Props) {
  const [authed, setAuthed] = useState(initialAuthed);
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FeedbackStatus | "all">("all");

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/admin/stats", { cache: "no-store" });
      if (res.status === 401) {
        setAuthed(false);
        setData(null);
        return;
      }
      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error ?? "โหลดข้อมูลไม่สำเร็จ");
      }
      const json = (await res.json()) as AdminOverview;
      setData(json);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authed) void fetchStats();
  }, [authed, fetchStats]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setAuthError(json.error ?? "เข้าสู่ระบบไม่สำเร็จ");
        return;
      }
      setPassword("");
      setAuthed(true);
    } catch {
      setAuthError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthed(false);
    setData(null);
  };

  const changeStatus = async (id: string, status: FeedbackStatus) => {
    await fetch("/api/admin/feedback", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    void fetchStats();
  };

  const removeFeedback = async (id: string) => {
    await fetch(`/api/admin/feedback?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    void fetchStats();
  };

  const filteredFeedback = useMemo(() => {
    if (!data) return [];
    if (filter === "all") return data.feedback.items;
    return data.feedback.items.filter((f) => f.status === filter);
  }, [data, filter]);

  if (!authed) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-obsidian px-4 text-zinc-100">
        <div className="panel w-full max-w-sm space-y-4 p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-gold/40 bg-gold/15 text-gold">
              <IconLock className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-base font-bold text-zinc-100">ดูโรง · Admin</h1>
              <p className="text-xs text-zinc-400">ใส่รหัสผ่านเพื่อดูสถิติและฟีดแบค</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label htmlFor="admin-pw" className="hud-label mb-1 block">
                รหัสผ่านผู้ดูแล
              </label>
              <input
                id="admin-pw"
                type="password"
                required
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="กรอกรหัสผ่าน..."
                className="w-full rounded-lg border border-metal bg-obsidian px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-gold focus:outline-none"
              />
            </div>

            {authError && (
              <p className="rounded-lg border border-crimson/50 bg-crimson/10 px-3 py-2 text-xs text-rose-200">
                {authError}
              </p>
            )}

            <button type="submit" disabled={loggingIn} className="btn-gold w-full py-2.5 text-sm">
              {loggingIn ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบผู้ดูแล"}
            </button>
          </form>

          <div className="border-t border-metal pt-3 text-center">
            <Link href="/" className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200">
              <IconArrowLeft className="h-3.5 w-3.5" />
              <span>กลับหน้าจำลองโรงหนัง</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const maxDaily = Math.max(1, ...(data?.stats.dailySeries.map((d) => d.visits) ?? [1]));

  return (
    <div className="min-h-dvh bg-obsidian text-zinc-100">
      {/* Top Bar */}
      <header className="border-b border-metal bg-charcoal/95 px-4 py-3 lg:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-base font-bold text-gold">ดูโรง · Admin</h1>
            <span
              title={`เวอร์ชัน ${SITE.version} · ${SITE.revisionNote}`}
              className="tabular rounded-full border border-metal bg-obsidian px-2 py-0.5 font-mono text-[10px] text-zinc-400"
            >
              {SITE.version}
            </span>
            {data && (
              <span className="rounded-full border border-metal bg-obsidian px-2.5 py-0.5 text-[11px] text-zinc-300">
                {data.storageMode === "supabase" ? "Supabase Live" : "Local Dev Store"}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchStats()}
              disabled={loading}
              className="btn-ghost"
            >
              <IconRefresh className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>รีเฟรช</span>
            </button>
            <Link href="/" className="btn-ghost">
              <IconArrowLeft className="h-3.5 w-3.5" />
              <span>กลับหน้าเว็บ</span>
            </Link>
            <button type="button" onClick={handleLogout} className="btn-ghost text-rose-300 hover:border-crimson/60">
              <IconLogOut className="h-3.5 w-3.5" />
              <span>ออกจากระบบ</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 lg:px-8">
        {/* Config Warnings */}
        {data?.usingDefaultPassword && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              กำลังใช้รหัสผ่านเริ่มต้นของโหมดพัฒนา — กรุณาตั้งค่า{" "}
              <code className="font-mono">ADMIN_PASSWORD</code> ใน{" "}
              <code className="font-mono">.env.local</code> หรือ Vercel Environment Variables ก่อนเปิดใช้งานจริง
            </span>
          </div>
        )}

        {data?.missingServiceKey && (
          <div className="flex items-start gap-2.5 rounded-xl border border-crimson/50 bg-crimson/10 px-4 py-3 text-xs text-rose-200">
            <IconAlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              เชื่อมต่อ Supabase แล้ว แต่ยังไม่ได้ใส่ <code className="font-mono">SUPABASE_SERVICE_ROLE_KEY</code>{" "}
              และรันไฟล์ <code className="font-mono">003_feedback_and_analytics.sql</code> — กรุณาเพิ่ม Key ใน Environment Variables เพื่อให้ Admin อ่านข้อมูลได้
            </span>
          </div>
        )}

        {loadError && (
          <div className="rounded-xl border border-crimson/50 bg-crimson/10 px-4 py-3 text-xs text-rose-200">
            {loadError}
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            title="ผู้เข้าชมทั้งหมด"
            value={data ? data.stats.totalVisits.toLocaleString() : "—"}
            sub="สะสมตั้งแต่เริ่มบันทึก"
            icon={<IconUsers className="h-4 w-4 text-gold" />}
          />
          <KpiCard
            title="เข้าชมวันนี้"
            value={data ? data.stats.todayVisits.toLocaleString() : "—"}
            sub={data ? `ไม่ซ้ำคน ${data.stats.uniqueToday.toLocaleString()} คน` : ""}
            icon={<IconBarChart className="h-4 w-4 text-sky-400" />}
          />
          <KpiCard
            title="7 วันล่าสุด"
            value={data ? data.stats.visits7d.toLocaleString() : "—"}
            sub={data ? `ไม่ซ้ำคน ${data.stats.unique7d.toLocaleString()} คน` : ""}
            icon={<IconBarChart className="h-4 w-4 text-emerald-400" />}
          />
          <KpiCard
            title="ฟีดแบคที่ยังไม่อ่าน"
            value={data ? String(data.feedback.counts.new) : "—"}
            sub={data ? `ทั้งหมด ${data.feedback.counts.all} ข้อความ` : ""}
            icon={<IconMessageSquare className="h-4 w-4 text-rose-400" />}
          />
        </section>

        {/* Chart + Breakdown */}
        <section className="grid gap-4 lg:grid-cols-3">
          {/* 14-day chart */}
          <div className="panel p-4 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">สถิติผู้เข้าชมรายวัน (14 วันล่าสุด)</h2>
                <p className="text-[11px] text-zinc-400">นับ 1 ครั้งต่อ 1 Session ที่เปิดใช้งานเว็บ</p>
              </div>
              <span className="tabular text-xs text-zinc-400">เวลาไทย (UTC+7)</span>
            </div>

            <div className="flex h-44 items-end gap-1.5 border-b border-metal pb-2">
              {(data?.stats.dailySeries ?? []).map((d) => {
                const hPct = Math.round((d.visits / maxDaily) * 100);
                return (
                  <div
                    key={d.date}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1"
                    title={`${d.date}: ${d.visits} ครั้ง (${d.uniqueVisitors} คน)`}
                  >
                    <span className="tabular text-[10px] text-zinc-400 opacity-0 transition group-hover:opacity-100">
                      {d.visits}
                    </span>
                    <div
                      className="w-full rounded-t bg-gradient-to-t from-gold/50 to-gold transition-all"
                      style={{ height: `${Math.max(d.visits > 0 ? 6 : 2, hPct)}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] text-zinc-500">
              {(data?.stats.dailySeries ?? []).map((d, i) => (
                <span key={d.date} className="tabular flex-1 text-center">
                  {i % 2 === 0 ? d.label : ""}
                </span>
              ))}
            </div>
          </div>

          {/* Device & Top Theaters */}
          <div className="panel space-y-4 p-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">อุปกรณ์ที่ใช้งาน</h2>
              <div className="mt-2.5 space-y-2 text-xs">
                {(
                  [
                    ["mobile", "มือถือ (Mobile)"],
                    ["desktop", "คอมพิวเตอร์ (Desktop)"],
                    ["tablet", "แท็บเล็ต (Tablet)"],
                  ] as const
                ).map(([key, label]) => {
                  const val = data?.stats.deviceBreakdown[key] ?? 0;
                  const sum =
                    (data?.stats.deviceBreakdown.mobile ?? 0) +
                    (data?.stats.deviceBreakdown.desktop ?? 0) +
                    (data?.stats.deviceBreakdown.tablet ?? 0);
                  const pct = sum > 0 ? Math.round((val / sum) * 100) : 0;
                  return (
                    <div key={key} className="space-y-1">
                      <div className="flex justify-between text-zinc-300">
                        <span>{label}</span>
                        <span className="tabular font-mono text-zinc-400">
                          {val} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-metal">
                        <div className="h-full bg-gold" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-metal pt-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-zinc-200">
                  โรงที่คนกดสลับดู (14 วันล่าสุด)
                </h3>
                <span className="tabular text-[10px] text-zinc-500">1 ครั้ง/โรง/Session</span>
              </div>
              {data?.stats.theaterClicks.length ? (
                (() => {
                  const totalClicks = data.stats.theaterClicks.reduce((s, a) => s + a.count, 0);
                  return (
                    <div className="mt-2.5 space-y-2 text-xs">
                      {data.stats.theaterClicks.map((a) => {
                        const pct = totalClicks > 0 ? Math.round((a.count / totalClicks) * 100) : 0;
                        return (
                          <div key={a.code} className="space-y-1">
                            <div className="flex justify-between text-zinc-300">
                              <span className="font-mono font-semibold text-gold">{a.code}</span>
                              <span className="tabular font-mono text-zinc-400">
                                {a.count} ครั้ง ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-metal">
                              <div className="h-full bg-gold/80" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()
              ) : (
                <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                  รอข้อมูลจากการกดสลับโรงของผู้ใช้ใหม่ (ข้อมูลก่อนอัปเดตเก็บเฉพาะหน้าแรก)
                </p>
              )}

              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-metal/70 pt-3">
                <div className="rounded-lg border border-metal bg-obsidian/60 px-2.5 py-2">
                  <div className="text-[10px] text-zinc-400">เปิดดู 3D (มือถือ)</div>
                  <div className="tabular mt-0.5 font-mono text-sm font-bold text-zinc-100">
                    {(data?.stats.mobile3dOpens ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border border-metal bg-obsidian/60 px-2.5 py-2">
                  <div className="text-[10px] text-zinc-400">แชร์ลิงก์ที่นั่ง</div>
                  <div className="tabular mt-0.5 font-mono text-sm font-bold text-zinc-100">
                    {(data?.stats.shareClicks ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border border-metal bg-obsidian/60 px-2.5 py-2">
                  <div className="text-[10px] text-zinc-400">ติดตั้งแอป (PWA)</div>
                  <div className="tabular mt-0.5 font-mono text-sm font-bold text-gold">
                    {(data?.stats.pwaInstalls ?? 0).toLocaleString()}
                  </div>
                </div>
                <div className="rounded-lg border border-metal bg-obsidian/60 px-2.5 py-2">
                  <div className="text-[10px] text-zinc-400">เปิดผ่านแอป (PWA)</div>
                  <div className="tabular mt-0.5 font-mono text-sm font-bold text-zinc-100">
                    {(data?.stats.pwaOpens ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feedback Inbox */}
        <section className="panel p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">กล่องข้อความฟีดแบค</h2>
              <p className="text-[11px] text-zinc-400">ความคิดเห็นและแจ้งปัญหาจากผู้ใช้งาน</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["all", "new", "reviewed", "resolved"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setFilter(s)}
                  className={`chip tabular ${filter === s ? "chip-active" : ""}`}
                >
                  <span>
                    {s === "all" ? "ทั้งหมด" : STATUS_STYLE[s].label}
                  </span>
                  <span className="opacity-75">({data?.feedback.counts[s] ?? 0})</span>
                </button>
              ))}
            </div>
          </div>

          {filteredFeedback.length === 0 ? (
            <div className="rounded-lg border border-metal/70 bg-obsidian/60 py-10 text-center text-xs text-zinc-500">
              ยังไม่มีข้อความฟีดแบคในหมวดนี้
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredFeedback.map((item) => {
                const st = STATUS_STYLE[item.status];
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-metal bg-obsidian/70 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${st.cls}`}>
                          {st.label}
                        </span>
                        <span className="rounded bg-panel px-2 py-0.5 text-[11px] text-zinc-300">
                          {CATEGORY_LABEL[item.category]}
                        </span>
                        {item.auditoriumCode && (
                          <span className="tabular font-mono text-[11px] text-gold">
                            {item.auditoriumCode} {item.seatCode ?? ""}
                          </span>
                        )}
                        {item.rating && (
                          <span className="tabular text-[11px] text-amber-300">
                            {item.rating}/5 ดาว
                          </span>
                        )}
                        <span className="tabular text-[11px] text-zinc-500">
                          {formatDateTimeBkk(item.createdAt)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {item.status !== "reviewed" && (
                          <button
                            type="button"
                            onClick={() => void changeStatus(item.id, "reviewed")}
                            className="btn-ghost px-2 py-1 text-[11px]"
                          >
                            อ่านแล้ว
                          </button>
                        )}
                        {item.status !== "resolved" && (
                          <button
                            type="button"
                            onClick={() => void changeStatus(item.id, "resolved")}
                            className="btn-ghost px-2 py-1 text-[11px] text-emerald-300"
                          >
                            <IconCheck className="h-3 w-3" />
                            <span>แก้ไขแล้ว</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void removeFeedback(item.id)}
                          aria-label="ลบฟีดแบค"
                          className="btn-ghost px-2 py-1 text-rose-300 hover:border-crimson/60"
                        >
                          <IconTrash className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-zinc-200">
                      {item.message}
                    </p>
                    {item.contact && (
                      <div className="mt-1.5 text-[11px] text-zinc-400">
                        ติดต่อกลับ: <span className="text-zinc-200">{item.contact}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Visits Table */}
        <section className="panel p-4">
          <h2 className="mb-3 text-sm font-semibold text-zinc-100">ประวัติการเข้าชมล่าสุด (30 รายการ)</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-metal text-[11px] text-zinc-400">
                  <th className="py-2 pr-4 font-medium">เวลา</th>
                  <th className="py-2 pr-4 font-medium">อุปกรณ์</th>
                  <th className="py-2 pr-4 font-medium">โรงที่เปิด</th>
                  <th className="py-2 pr-4 font-medium">ที่มา (Referrer)</th>
                  <th className="py-2 font-medium">Session Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-metal/50">
                {(data?.stats.recentVisits ?? []).map((v) => (
                  <tr key={v.id} className="text-zinc-300">
                    <td className="tabular py-2 pr-4 text-zinc-400">{formatDateTimeBkk(v.createdAt)}</td>
                    <td className="py-2 pr-4 capitalize">{v.deviceType}</td>
                    <td className="tabular py-2 pr-4 font-mono text-gold">{v.auditoriumCode ?? "—"}</td>
                    <td className="max-w-xs truncate py-2 pr-4 text-zinc-400">{v.referrer ?? "เข้าตรง (Direct)"}</td>
                    <td className="py-2 font-mono text-[11px] text-zinc-500">{v.visitorHash ?? "—"}</td>
                  </tr>
                ))}
                {(!data || data.stats.recentVisits.length === 0) && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-zinc-500">
                      ยังไม่มีประวัติการเข้าชม
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

function KpiCard({
  title,
  value,
  sub,
  icon,
}: {
  title: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="panel p-4">
      <div className="flex items-center justify-between">
        <span className="hud-label">{title}</span>
        {icon}
      </div>
      <div className="tabular mt-2 font-mono text-2xl font-bold text-zinc-100">{value}</div>
      {sub && <div className="tabular mt-1 text-[11px] text-zinc-400">{sub}</div>}
    </div>
  );
}
