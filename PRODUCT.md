# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** Everyday Thai moviegoers choosing cinema seats on mobile or desktop right before booking tickets in a cinema booking flow.
- **Job to be done:** Compare candidate seats across auditorium rows and zones, inspect real eye-level sightlines, check front-row head obstruction and SMPTE neck-tilt strain, and verify surround/Atmos balance before paying.

## Product Purpose

DOO RONG (ดูโรง) lets moviegoers preview realistic first-person 3D cinema seat perspectives alongside a familiar 2D booking-style seat map so they can pick the right seat with confidence. The product is planned to scale across multiple cinema chains and branches and support community seat reviews from an early phase.

## Positioning

Combines an interactive Thai booking-style 2D seat map with a physically scaled 3D first-person POV simulator (supporting viewer stature, front-row human occlusion, SMPTE vertical/horizontal viewing angles, surround/Atmos balance, and drop-in Blender `.glb` auditorium models).

## Operating Context

- **Mobile / tablet (`< 1024px`):** Quick seat selection on a full-screen 2D map immediately before opening a full-screen 3D POV preview modal.
- **Desktop (`>= 1024px`):** Side-by-side split-screen comparison (3D POV + live telemetry on the left, 2D seat map on the right).
- **Content & data lifecycle:** Auditorium layouts and seat configurations are cached via Next.js ISR (`revalidate: 3600`) over Supabase PostgreSQL with automatic fallback to local seed data; `seat_reviews` schema exists in `supabase/migrations/001_init.sql` (currently gated by `NEXT_PUBLIC_ENABLE_COMMUNITY_REVIEWS=false`).

## Capabilities and Constraints

- **White-label legal constraint (binding):** Do not hardcode trademarked cinema chain names or official brand logos in the UI; keep chain, branch, and theater names data-driven via Supabase/config placeholders.
- **3D architecture constraint:** Maintain a unified world-coordinate system (`+X` right, `+Y` up, `+Z` toward back wall, screen center at `z = 0`) shared by both the procedural auditorium engine and optional drop-in Blender `.glb` models (`glb_model_url` + `model_config`).
- **Free-tier scalability:** Avoid per-request database bursts on static layout reads; keep `/api/health` functional for daily keep-alive pings.
- **Pending product decision:** Community seat reviews UI (`ENABLE_COMMUNITY_REVIEWS`) and multi-branch/multi-chain selection UX need to be designed and enabled for the early-phase roadmap.

## Brand Commitments

- **Name:** DOO RONG (ดูโรง)
- **Language:** Thai-primary UI with clear English technical/cinema terms where helpful (`TH/EN`).
- **Assets on hand:** Logo mark `public/brand/doo-rong-logo.png`, app icons `src/app/icon.png` and `src/app/apple-icon.png`.

## Evidence on Hand

- **Seed auditorium catalog (`src/lib/seed-rangsit.ts` & `supabase/seed.sql`):** 9 ordered reference auditoriums (`T04`, `T07`, `T08`, `T09`, `T10`, `T14`, `T15`, `IMAX`, `GLS`) covering 5 seat tiers (`normal`, `honeymoon`, `double_sofa`, `premium`, `opera`), horizontal cross-aisles, and vertical center aisles.
- **Optics & acoustics math (`src/lib/acoustics-optics.ts`):** Real-time distance, SMPTE vertical tilt (`15°` threshold), horizontal off-axis angle, C-value / percentage head obstruction, and inverse-square surround/Atmos channel balance.
- **Database schema (`supabase/migrations/001_init.sql`):** `cinema_chains`, `branches`, `auditoriums`, and `seat_reviews` with RLS policies.

## Product Principles

1. **Preview clarity first:** Every control should help a moviegoer quickly answer "Will this seat feel too close, tilted, off-center, or blocked?"
2. **Mobile-first two-step flow:** Keep 2D seat picking effortless on phones while making the 3D POV one tap away.
3. **Truthful geometry & telemetry:** Camera height, screen dimensions, riser heights, and viewing warnings must reflect real physical meters and angles.
4. **White-label & data-driven:** Chains, branches, auditoriums, and `.glb` models must remain swappable via database/seed records without code rewrites.
