/**
 * DOO RONG (ดูโรง) — Companion k6 Load Test Script
 *
 * Install k6: https://grafana.com/docs/k6/latest/set-up/install-k6/
 * Run against local or staging/preview URL:
 *   k6 run -e TARGET_URL=http://localhost:3000 scripts/load-test.k6.js
 *   k6 run -e TARGET_URL=https://your-preview.vercel.app scripts/load-test.k6.js
 */
import http from "k6/http";
import { check, sleep } from "k6";

const TARGET_URL = (__ENV.TARGET_URL || "http://localhost:3000").replace(/\/+$/, "");
const THEATERS = ["T04", "T07", "T08", "T09", "T10", "T14", "T15", "IMAX", "GLS"];

export const options = {
  stages: [
    { duration: "10s", target: 20 },
    { duration: "20s", target: 50 },
    { duration: "10s", target: 0 },
  ],
  thresholds: {
    http_req_failed: ["rate<0.01"],
    http_req_duration: ["p(95)<500"],
  },
};

export default function () {
  const theater = THEATERS[Math.floor(Math.random() * THEATERS.length)];

  // 1. Visit main seat-map + 3D simulator page (served by Vercel ISR / Edge cache)
  const home = http.get(`${TARGET_URL}/?theater=${theater}`);
  check(home, { "home 200": (r) => r.status === 200 });

  // 2. Fetch static brand logo (immutable browser/CDN cache)
  const logo = http.get(`${TARGET_URL}/brand/doo-rong-logo.png`);
  check(logo, { "logo 200": (r) => r.status === 200 });

  // 3. Lightweight liveness probe (zero DB queries)
  const health = http.get(`${TARGET_URL}/api/health`);
  check(health, { "health 200": (r) => r.status === 200 });

  sleep(0.3);
}
