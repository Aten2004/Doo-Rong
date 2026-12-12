#!/usr/bin/env node
/**
 * DOO RONG (ดูโรง) — Zero-dependency Concurrent Load Tester (Node 18+/22)
 *
 * SAFETY NOTICE:
 *   Run this ONLY against your own local server, Vercel Preview, or staging/production
 *   deployment that you own. Never run high-concurrency loads against third-party sites.
 *   Concurrency is soft-capped at 200 unless `--force` is passed.
 *
 * Usage:
 *   node scripts/load-test.mjs
 *   TARGET_URL=https://your-preview.vercel.app CONCURRENCY=30 DURATION_SEC=20 node scripts/load-test.mjs
 *   node scripts/load-test.mjs --url http://localhost:3000 --concurrency 25 --duration 15 --scenario mixed
 *
 * Scenarios:
 *   mixed  (default) 55% main page (/ + ?theater=...), 25% static CSS/JS/logo assets, 20% /api/health
 *   home             Main page SSR/ISR only
 *   health           /api/health liveness endpoint only (0 DB queries)
 *   static           Static chunks & /brand/doo-rong-logo.png only
 */

import { performance } from "node:perf_hooks";

const THEATER_CODES = ["T04", "T07", "T08", "T09", "T10", "T14", "T15", "IMAX", "GLS"];

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const [k, inlineVal] = a.slice(2).split("=");
    if (inlineVal !== undefined) {
      out[k] = inlineVal;
    } else if (argv[i + 1] && !argv[i + 1].startsWith("--")) {
      out[k] = argv[++i];
    } else {
      out[k] = "true";
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const TARGET_URL = String(args.url ?? process.env.TARGET_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const RAW_CONCURRENCY = Number(args.concurrency ?? process.env.CONCURRENCY ?? 20);
const FORCE = args.force === "true" || process.env.FORCE === "1";
const CONCURRENCY = FORCE ? Math.max(1, RAW_CONCURRENCY) : Math.min(200, Math.max(1, RAW_CONCURRENCY));
const DURATION_SEC = Math.max(1, Number(args.duration ?? process.env.DURATION_SEC ?? 15));
const SCENARIO = String(args.scenario ?? process.env.SCENARIO ?? "mixed").toLowerCase();
const THINK_TIME_MS = Math.max(0, Number(args.think ?? process.env.THINK_TIME_MS ?? 150));
const REQUEST_TIMEOUT_MS = Math.max(1000, Number(args.timeout ?? process.env.TIMEOUT_MS ?? 10000));

if (!FORCE && RAW_CONCURRENCY > 200) {
  console.warn(`[warn] CONCURRENCY=${RAW_CONCURRENCY} capped at 200 for safety (pass --force to override).`);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function summarizeLatencies(samples) {
  if (!samples.length) return { count: 0, min: 0, avg: 0, p50: 0, p95: 0, p99: 0, max: 0 };
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    count: sorted.length,
    min: sorted[0],
    avg: sum / sorted.length,
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    max: sorted[sorted.length - 1],
  };
}

async function discoverStaticAssets(baseUrl) {
  const fallback = ["/brand/doo-rong-logo.png"];
  try {
    const res = await fetch(`${baseUrl}/`, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!res.ok) return fallback;
    const html = await res.text();
    const matches = html.match(/\/_next\/static\/[^"'<> ]+/g) ?? [];
    const unique = Array.from(new Set(matches)).slice(0, 8);
    return unique.length ? [...unique, "/brand/doo-rong-logo.png"] : fallback;
  } catch {
    return fallback;
  }
}

function pickEndpoint(staticPaths) {
  const rand = Math.random();
  const theater = THEATER_CODES[Math.floor(Math.random() * THEATER_CODES.length)];
  const homePath = Math.random() < 0.5 ? "/" : `/?theater=${theater}`;

  if (SCENARIO === "home") return { group: "home", path: homePath };
  if (SCENARIO === "health") return { group: "health", path: "/api/health" };
  if (SCENARIO === "static") {
    const p = staticPaths[Math.floor(Math.random() * staticPaths.length)];
    return { group: "static", path: p };
  }

  // mixed (default)
  if (rand < 0.55) return { group: "home", path: homePath };
  if (rand < 0.80) {
    const p = staticPaths[Math.floor(Math.random() * staticPaths.length)];
    return { group: "static", path: p };
  }
  return { group: "health", path: "/api/health" };
}

async function main() {
  console.log("══════════════════════════════════════════════════════════════");
  console.log(" DOO RONG (ดูโรง) — Load Test Runner");
  console.log(` Target:      ${TARGET_URL}`);
  console.log(` Scenario:    ${SCENARIO} | Concurrency: ${CONCURRENCY} | Duration: ${DURATION_SEC}s`);
  console.log(` Think time:  ${THINK_TIME_MS}ms | Timeout: ${REQUEST_TIMEOUT_MS}ms`);
  console.log("══════════════════════════════════════════════════════════════");

  const staticPaths = await discoverStaticAssets(TARGET_URL);
  console.log(`Discovered ${staticPaths.length} static asset path(s) for simulation.`);

  const deadline = Date.now() + DURATION_SEC * 1000;
  const allLatencies = [];
  const byGroup = new Map();
  const statusCounts = new Map();
  const cacheCounts = new Map();
  let errorCount = 0;

  const ensureGroup = (g) => {
    if (!byGroup.has(g)) byGroup.set(g, { latencies: [], errors: 0 });
    return byGroup.get(g);
  };

  async function worker() {
    while (Date.now() < deadline) {
      const { group, path } = pickEndpoint(staticPaths);
      const bucket = ensureGroup(group);
      const t0 = performance.now();
      try {
        const res = await fetch(`${TARGET_URL}${path}`, {
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          headers: { "user-agent": "doo-rong-loadtest/1.0" },
        });
        // Drain body so sockets are reused cleanly
        await res.arrayBuffer();
        const ms = performance.now() - t0;

        allLatencies.push(ms);
        bucket.latencies.push(ms);

        const code = String(res.status);
        statusCounts.set(code, (statusCounts.get(code) ?? 0) + 1);
        if (res.status >= 400) {
          errorCount++;
          bucket.errors++;
        }

        const cacheHdr = res.headers.get("x-vercel-cache") ?? res.headers.get("x-nextjs-cache");
        if (cacheHdr) {
          cacheCounts.set(cacheHdr, (cacheCounts.get(cacheHdr) ?? 0) + 1);
        }
      } catch (err) {
        const ms = performance.now() - t0;
        allLatencies.push(ms);
        bucket.latencies.push(ms);
        errorCount++;
        bucket.errors++;
        const key = err?.name === "TimeoutError" ? "TIMEOUT" : "NET_ERR";
        statusCounts.set(key, (statusCounts.get(key) ?? 0) + 1);
      }

      if (THINK_TIME_MS > 0 && Date.now() < deadline) {
        await sleep(THINK_TIME_MS);
      }
    }
  }

  const startedAt = performance.now();
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const elapsedSec = (performance.now() - startedAt) / 1000;

  const total = allLatencies.length;
  const rps = total / Math.max(0.001, elapsedSec);
  const errorRate = total ? (errorCount / total) * 100 : 0;
  const overall = summarizeLatencies(allLatencies);

  console.log("\n── Overall Results ──────────────────────────────────────────");
  console.log(`Total Requests : ${total} in ${elapsedSec.toFixed(2)}s (${rps.toFixed(1)} req/s)`);
  console.log(`Errors         : ${errorCount} (${errorRate.toFixed(2)}%)`);
  console.log(
    `Latency (ms)   : min=${overall.min.toFixed(1)} | avg=${overall.avg.toFixed(1)} | p50=${overall.p50.toFixed(1)} | p95=${overall.p95.toFixed(1)} | p99=${overall.p99.toFixed(1)} | max=${overall.max.toFixed(1)}`,
  );

  console.log("\n── By Endpoint Group ────────────────────────────────────────");
  for (const [g, data] of byGroup.entries()) {
    const s = summarizeLatencies(data.latencies);
    console.log(
      `  ${g.padEnd(8)} req=${String(s.count).padEnd(6)} err=${String(data.errors).padEnd(4)} avg=${s.avg.toFixed(1).padStart(6)}ms  p95=${s.p95.toFixed(1).padStart(6)}ms  max=${s.max.toFixed(1).padStart(6)}ms`,
    );
  }

  console.log("\n── HTTP Status Codes ────────────────────────────────────────");
  for (const [k, v] of statusCounts.entries()) {
    console.log(`  ${k}: ${v}`);
  }

  if (cacheCounts.size > 0) {
    console.log("\n── Cache Headers (x-vercel-cache / x-nextjs-cache) ─────────");
    for (const [k, v] of cacheCounts.entries()) {
      console.log(`  ${k}: ${v}`);
    }
  }

  if (errorRate > 2) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Load test failed:", err);
  process.exit(1);
});
