# ดูโรง (DOO RONG) — 2D & 3D Cinema Seat POV Simulator

เว็บแอปจำลองผังที่นั่ง (2D) และมุมมองจากสายตาจริงภายในโรงภาพยนตร์แบบ 3D First-Person POV ออกแบบมาเพื่อช่วยให้ตัดสินใจเลือกที่นั่งก่อนจองตั๋วได้ง่ายขึ้น

🌐 **Live Demo:** https://doorong.vercel.app

---

## ความสามารถหลัก (Features)

- **2D Seat Map + 3D First-Person POV แบบเรียลไทม์**
  - **Desktop (`>= 1024px`):** หน้าจอแยกซ้าย-ขวา (3D POV ด้านซ้าย / ผังที่นั่ง 2D ด้านขวา) คลิกที่นั่งแล้วเลื่อนกล้องไปยังระดับสายตาจริงทันที
  - **Mobile / Tablet (`< 1024px`):** เปิดดูผังที่นั่ง 2D ก่อนแล้วกดเข้าโหมดดูมุมมอง 3D เต็มจอ พร้อมปุ่มสลับซ้าย-ขวา / ใกล้จอ-ถอยหลัง
- **จำลองครบ 9 โรงอ้างอิง (Rangsit Reference Layout)**
  - `IMAX`, `GLS`, `T04`, `T07`, `T08`, `T09` (Kids / Double Sofa), `T10`, `T14`, `T15`
  - แยกสัดส่วนจอ ระยะแถว ความชันพื้น และประเภทเก้าอี้ (`Normal`, `Honeymoon`, `Double Sofa`, `Premium`, `Opera Chair`)
- **ตัวช่วยคำนวณมุมมองและเสียง (Acoustic & Viewing Telemetry)**
  - คำนวณระยะห่างจากจอ (เมตร), มุมเงยคอเทียบเกณฑ์ SMPTE (`<= 15°`), มุมเอียงข้าง และสมดุลระบบเสียง Surround / Atmos (พร้อมโหมด Heatmap คะแนนบนผัง 2D)
  - ปรับความสูงผู้ชม (`155` / `165` / `175` / `185` ซม.) และจำลองศีรษะคนนั่งแถวหน้า (`ว่าง` / `170 ซม.` / `180 ซม.`)
  - สลับสัดส่วนภาพ `2.39:1 Scope` vs `1.85:1 Flat` และ `Test Pattern`
- **แชร์ลิงก์ตรงไปยังโรงและที่นั่ง**
  - รองรับ Deep-Link (`?theater=IMAX&seat=H14` และ `&view=3d`) พร้อมปุ่มแชร์ทั้งบนคอมและมือถือ
- **รองรับติดตั้งเป็น PWA**
  - ติดตั้งลงหน้าจอโฮมบน Android, iOS และ Desktop ได้ มี Smart Install Banner บนมือถือและ Service Worker แคชไฟล์ Static
- **ระบบฟีดแบค + หน้า Admin (`/admin`)**
  - ผู้ใช้ส่งข้อเสนอแนะหรือแจ้งปัญหาได้จากหน้าเว็บ
  - หน้า `/admin` ป้องกันด้วยรหัสผ่าน + Signed `HttpOnly` Cookie แสดงสถิติผู้เข้าชมรายวัน, อันดับโรงที่คนกดสลับดู, ยอดเปิด 3D / แชร์ลิงก์ และกล่องข้อความฟีดแบค
- **รองรับโมเดล 3D จาก Blender (`.glb`)**
  - ปัจจุบันใช้ Procedural 3D Engine และรองรับการใส่ `glb_model_url` + `model_config` ต่อโรงในอนาคตได้ทันทีโดยไม่ต้องแก้ระบบกล้อง

---

## Tech Stack & Architecture

- **Frontend / Framework:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS
- **3D Graphics:** Three.js, React Three Fiber (`@react-three/fiber`), `@react-three/drei`
- **Database:** Supabase (PostgreSQL + RLS) พร้อม Local TypeScript Seed Fallback เมื่อไม่ได้ตั้งค่า Env
- **Caching & Free-Tier Protection:**
  - ข้อมูลผังโรงใช้ Next.js Data Cache / ISR (`revalidate: 3600`)
  - `/api/health` เป็น Lightweight Liveness Check (ไม่ยิง DB โดยไม่จำเป็น) และรองรับ Cron Keep-Alive รายวันผ่าน `vercel.json` (`/api/health?db=1`)

---

## การรันในเครื่อง (Local Development)

```bash
npm install
npm run dev
```

จากนั้นเปิด http://localhost:3000 (หากไม่ได้สร้าง `.env.local` เว็บจะใช้ข้อมูลจำลองในเครื่องให้อัตโนมัติ)

---

## Environment Variables

สร้างไฟล์ `.env.local` (สำหรับรันในเครื่อง) หรือตั้งค่าใน **Vercel → Project Settings → Environment Variables** (สำหรับ Production):

| ตัวแปร | จำเป็น? | คำอธิบาย |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Production | Project URL ของโปรเจกต์ Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Production | Publishable / `anon` key สำหรับอ่านผังโรงและส่งฟีดแบค |
| `SUPABASE_SERVICE_ROLE_KEY` | Production (`/admin`) | Secret / `service_role` key (ใช้ฝั่งเซิร์ฟเวอร์เท่านั้น ห้ามเปิดเผย) |
| `ADMIN_PASSWORD` | Production (`/admin`) | รหัสผ่านเข้าหน้า `/admin` (ในเครื่องถ้าไม่ตั้งจะมีค่าเริ่มต้นเฉพาะโหมด dev) |
| `ADMIN_SESSION_SECRET` | Optional | คีย์สุ่มสำหรับเซ็น Cookie ของ `/admin` |
| `RESEND_API_KEY` | Optional | API Key ของ Resend สำหรับส่งอีเมลแจ้งเตือนเมื่อมีฟีดแบค |
| `FEEDBACK_NOTIFY_EMAIL` | Optional | อีเมลปลายทางรับแจ้งเตือนฟีดแบค |
| `HEALTH_CHECK_KEY` | Optional | คีย์ป้องกัน `/api/health?db=1` |
| `NEXT_PUBLIC_ENABLE_COMMUNITY_REVIEWS` | Optional | ตั้ง `true` เพื่อเปิดช่องรีวิวในอนาคต (ค่าเริ่มต้น `false`) |

---

## คำสั่งที่ใช้บ่อย (Scripts)

| คำสั่ง | หน้าที่ |
| --- | --- |
| `npm run dev` | รัน Development Server |
| `npm run build` | Build สำหรับ Production |
| `npm run start` | รัน Production Server |
| `npm run typecheck` | ตรวจสอบ TypeScript (`tsc --noEmit`) |
| `npm run lint` | ตรวจสอบ Lint ของ Next.js |
| `npm run loadtest` | รันสคริปต์ทดสอบโหลด (`scripts/load-test.mjs`) |

---

## โครงสร้างโปรเจกต์ (Project Structure)

```text
src/
├── app/
│   ├── page.tsx                  # หน้าหลัก (Server Component โหลดข้อมูลโรงแบบ ISR)
│   ├── layout.tsx                # โครงหลัก, ฟอนต์ Prompt/Inter, Metadata & PWA Registrar
│   ├── manifest.ts               # Web App Manifest สำหรับติดตั้ง PWA
│   ├── admin/page.tsx            # หน้า Admin Dashboard (/admin)
│   └── api/
│       ├── health/route.ts       # Health check & rate-limited Supabase keep-alive
│       ├── track/route.ts        # บันทึกสถิติเข้าชมและการกดสลับโรง
│       ├── feedback/route.ts     # รับข้อความฟีดแบคจากผู้ใช้
│       └── admin/*               # API สำหรับล็อกอิน, ดูสถิติ และจัดการฟีดแบค
├── components/
│   ├── layout/ResponsiveShell.tsx # จัดการ Split-Screen (Desktop) / 2-Step (Mobile) + Deep-Link
│   ├── seat-map/                 # ผังที่นั่ง 2D และ Legend
│   ├── viewport-3d/              # R3F Canvas, Procedural Theater, จอหนัง, หัวคนแถวหน้า, ลำโพง
│   ├── hud/                      # Telemetry Panel และตัวควบคุมความสูง/แถวหน้า
│   ├── feedback/                 # Modal ส่งฟีดแบค
│   ├── admin/                    # Dashboard สถิติและกล่องฟีดแบค
│   └── pwa/                      # ตัวลงทะเบียน Service Worker และ Mobile Install Banner
├── lib/                          # Math (Optics/Acoustics), Supabase Client, Seed, Auth
├── config/site.ts                # ค่าตั้งชื่อเว็บและลิงก์ส่วนกลาง
└── types/                        # TypeScript interfaces
```

---

## หมายเหตุ (Disclaimer)

โปรเจกต์นี้ใช้ชื่อโรงและสาขาในรูปแบบ **White-Label / Reference Layout** เพื่อการศึกษาและการจำลองมุมมองเบื้องต้น ขนาดจอและระยะแถวของโรงปกติเป็นค่าประมาณการจากสัดส่วนผังที่นั่ง ไม่ใช่ข้อมูลสเปกอย่างเป็นทางการจากผู้ให้บริการโรงภาพยนตร์
