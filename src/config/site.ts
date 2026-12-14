/**
 * App-level (non-brand) configuration. Cinema chain / branch / theater names are
 * data-driven (Supabase or src/lib/seed-rangsit.ts) — rename them there.
 */
export const SITE = {
  name: "DOO RONG",
  brandShort: "DooRong",
  nameTh: "ดูโรง",
  url: (process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://doorong.vercel.app").replace(/\/+$/, ""),
  tagline: "ลองนั่งก่อนจอง — จำลองมุมมองจากที่นั่งจริงแบบ 3D",
  taglineEn: "Preview your real cinema seat view in 3D before you book.",
  // SemVer (Major.Minor.Patch):
  //   - Major: เปิดตัวเวอร์ชันใหญ่ / เปลี่ยนระบบหลัก
  //   - Minor: เพิ่มฟีเจอร์ใหม่ (เช่น PWA, แชร์ลิงก์, เพิ่มสาขา)
  //   - Patch: แก้บั๊ก / ปรับละเอียด
  version: "v0.4.4",
  revisionNote: "อัปเดต 14/12/2569 (#8)",
} as const;

export const FEATURES = {
  communityReviews: process.env.NEXT_PUBLIC_ENABLE_COMMUNITY_REVIEWS === "true",
} as const;

export const VIEWER_HEIGHT_PRESETS = [
  { cm: 155, th: "เตี้ย", en: "Petite" },
  { cm: 165, th: "มาตรฐาน", en: "Average" },
  { cm: 175, th: "สูง", en: "Tall" },
  { cm: 185, th: "สูงมาก", en: "Very Tall" },
] as const;

export const FRONT_ROW_PRESETS = {
  empty: { cm: 0, th: "แถวหน้าว่าง", en: "Empty Front Row" },
  average: { cm: 170, th: "คนสูงเฉลี่ย 170", en: "Average (170 cm)" },
  tall: { cm: 180, th: "คนสูง 180", en: "Tall (180 cm)" },
  custom: { cm: 175, th: "กำหนดเอง", en: "Custom" },
} as const;
