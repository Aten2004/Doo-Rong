import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "doorong_admin_session";
const SESSION_TTL_SEC = 60 * 60 * 24 * 7; // 7 days
const DEV_FALLBACK_PASSWORD = "doorong-admin";

// Simple per-instance brute-force throttle (10 failed attempts / 15 min per IP)
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;
const failedByIp = new Map<string, { count: number; resetAt: number }>();

export function getAdminPasswordConfig(): {
  password: string | null;
  usingDefaultPassword: boolean;
} {
  const configured = process.env.ADMIN_PASSWORD?.trim();
  if (configured) return { password: configured, usingDefaultPassword: false };
  if (process.env.NODE_ENV !== "production") {
    return { password: DEV_FALLBACK_PASSWORD, usingDefaultPassword: true };
  }
  return { password: null, usingDefaultPassword: false };
}

function getSigningSecret(): string {
  const explicit = process.env.ADMIN_SESSION_SECRET?.trim();
  if (explicit) return explicit;
  const { password } = getAdminPasswordConfig();
  return password ? `doorong-session::${password}` : "doorong-unconfigured-secret";
}

function safeEqualText(a: string, b: string): boolean {
  const ba = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export function signAdminToken(): string {
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SEC;
  const payload = Buffer.from(JSON.stringify({ role: "admin", exp }), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSigningSecret()).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyAdminToken(token: string | undefined | null): boolean {
  if (!token) return false;
  const { password } = getAdminPasswordConfig();
  if (!password) return false;

  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", getSigningSecret()).update(payload).digest("base64url");
  if (!safeEqualText(sig, expected)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === "admin" && typeof parsed.exp === "number" && parsed.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const jar = await cookies();
  return verifyAdminToken(jar.get(ADMIN_COOKIE_NAME)?.value);
}

export function checkLoginThrottle(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = failedByIp.get(ip);
  if (!entry || now > entry.resetAt) return { allowed: true };
  if (entry.count >= MAX_FAILED_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true };
}

export function recordLoginAttempt(ip: string, ok: boolean): void {
  if (ok) {
    failedByIp.delete(ip);
    return;
  }
  const now = Date.now();
  const entry = failedByIp.get(ip);
  if (!entry || now > entry.resetAt) {
    failedByIp.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function verifyPasswordInput(input: string): {
  ok: boolean;
  reason?: "not_configured" | "invalid";
} {
  const { password } = getAdminPasswordConfig();
  if (!password) return { ok: false, reason: "not_configured" };
  return safeEqualText(input, password) ? { ok: true } : { ok: false, reason: "invalid" };
}

export function adminCookieOptions(maxAge = SESSION_TTL_SEC) {
  return {
    name: ADMIN_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge,
  };
}
