export const SESSION_COOKIE_NAME = "companero_session";
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 dias
export const DEFAULT_USER_ID = "owner";
export const PIN_LENGTH = 6;
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutos

const PIN_REGEX = /^\d{6}$/;

const PUBLIC_EXACT_PATHS = new Set([
  "/unlock",
  "/api/auth/unlock",
  "/api/auth/logout",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/apple-touch-icon.png"
]);

const PUBLIC_PREFIX_PATHS = ["/icons/", "/mascot/", "/_next/"];

export type SessionPayload = {
  uid: string;
  exp: number;
};

export function isPublicPath(pathname: string): boolean {
  if (PUBLIC_EXACT_PATHS.has(pathname)) {
    return true;
  }
  return PUBLIC_PREFIX_PATHS.some((prefix) => pathname.startsWith(prefix));
}

export function isValidPinFormat(pin: unknown): pin is string {
  return typeof pin === "string" && PIN_REGEX.test(pin);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToString(encoded: string): string | null {
  try {
    const normalized = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Comparação em tempo constante sobre strings UTF-8 para evitar vazamento por timing.
 */
export function timingSafeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bytesA = encoder.encode(a);
  const bytesB = encoder.encode(b);
  const maxLen = Math.max(bytesA.length, bytesB.length);

  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }
  return diff === 0;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Gera o hash SHA-256 do PIN (com salt opcional no formato `salt:hex`).
 */
export async function hashPin(pin: string, salt?: string): Promise<string> {
  if (salt) {
    const hex = await sha256Hex(`${salt}:${pin}`);
    return `${salt}:${hex}`;
  }
  return sha256Hex(pin);
}

/**
 * Verifica um PIN numérico de 6 dígitos contra o hash esperado (aceita `<hex>` ou `salt:<hex>`)
 * utilizando comparação em tempo constante.
 */
export async function verifyPin(pin: string, expectedHash: string): Promise<boolean> {
  if (!isValidPinFormat(pin)) {
    return false;
  }

  const trimmed = expectedHash.trim().toLowerCase();
  if (!trimmed) {
    return false;
  }

  const colonIndex = trimmed.indexOf(":");
  if (colonIndex > 0) {
    const salt = trimmed.slice(0, colonIndex);
    const expectedDigest = trimmed.slice(colonIndex + 1);
    const actualDigest = await sha256Hex(`${salt}:${pin}`);
    return timingSafeEqual(actualDigest, expectedDigest);
  }

  const actualDigest = await sha256Hex(pin);
  return timingSafeEqual(actualDigest, trimmed);
}

async function signHmacSha256(message: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return bytesToBase64Url(new Uint8Array(signature));
}

/**
 * Cria token de sessão assinado com HMAC-SHA256 contendo `{ uid, exp }`.
 */
export async function createSessionToken(
  secret: string,
  uid: string = DEFAULT_USER_ID,
  nowMs: number = Date.now(),
  ttlSeconds: number = SESSION_TTL_SECONDS
): Promise<string> {
  if (!secret) {
    throw new Error("SESSION_SECRET is required to sign session tokens.");
  }
  const cleanUid = uid.trim();
  if (!cleanUid) {
    throw new Error("uid is required to sign session tokens.");
  }
  const exp = Math.floor(nowMs / 1000) + ttlSeconds;
  const payloadObj: SessionPayload = { uid: cleanUid, exp };
  const payloadEncoded = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify(payloadObj))
  );
  const signature = await signHmacSha256(payloadEncoded, secret);
  return `${payloadEncoded}.${signature}`;
}

/**
 * Valida assinatura HMAC-SHA256 (em tempo constante) e expiração do token de sessão,
 * retornando `{ uid, exp }` ou `null`.
 */
export async function parseSessionToken(
  token: string | undefined,
  secret: string | undefined,
  nowMs: number = Date.now()
): Promise<SessionPayload | null> {
  if (!token || !secret) {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [payloadEncoded, providedSignature] = parts;
  if (!payloadEncoded || !providedSignature) {
    return null;
  }

  const expectedSignature = await signHmacSha256(payloadEncoded, secret);
  if (!timingSafeEqual(providedSignature, expectedSignature)) {
    return null;
  }

  const decoded = base64UrlToString(payloadEncoded);
  if (!decoded) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decoded);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }

  const { uid, exp } = parsed as Record<string, unknown>;
  const nowSec = Math.floor(nowMs / 1000);
  if (
    typeof uid !== "string" ||
    uid.trim().length === 0 ||
    typeof exp !== "number" ||
    !Number.isFinite(exp) ||
    exp <= nowSec
  ) {
    return null;
  }

  return { uid: uid.trim(), exp };
}

export async function verifySessionToken(
  token: string | undefined,
  secret: string | undefined,
  nowMs: number = Date.now()
): Promise<boolean> {
  return (await parseSessionToken(token, secret, nowMs)) !== null;
}

type AttemptState = {
  failedCount: number;
  lockedUntilMs: number | null;
};

export type RateLimitStatus = {
  allowed: boolean;
  retryAfterSeconds: number;
  remainingAttempts: number;
};

/**
 * Proteção leve contra força bruta no PIN: bloqueia por 15 minutos após 5 erros consecutivos.
 */
export class PinRateLimiter {
  private readonly entries = new Map<string, AttemptState>();
  private readonly maxAttempts: number;
  private readonly lockoutDurationMs: number;

  constructor(
    maxAttempts: number = MAX_FAILED_ATTEMPTS,
    lockoutDurationMs: number = LOCKOUT_DURATION_MS
  ) {
    this.maxAttempts = maxAttempts;
    this.lockoutDurationMs = lockoutDurationMs;
  }

  check(key: string, nowMs: number = Date.now()): RateLimitStatus {
    const entry = this.entries.get(key);
    if (!entry) {
      return {
        allowed: true,
        retryAfterSeconds: 0,
        remainingAttempts: this.maxAttempts
      };
    }

    if (entry.lockedUntilMs !== null) {
      if (nowMs < entry.lockedUntilMs) {
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil((entry.lockedUntilMs - nowMs) / 1000),
          remainingAttempts: 0
        };
      }
      this.entries.delete(key);
      return {
        allowed: true,
        retryAfterSeconds: 0,
        remainingAttempts: this.maxAttempts
      };
    }

    return {
      allowed: true,
      retryAfterSeconds: 0,
      remainingAttempts: Math.max(0, this.maxAttempts - entry.failedCount)
    };
  }

  recordFailure(key: string, nowMs: number = Date.now()): RateLimitStatus {
    const current = this.check(key, nowMs);
    if (!current.allowed) {
      return current;
    }

    const prev = this.entries.get(key);
    const failedCount = (prev?.failedCount ?? 0) + 1;

    if (failedCount >= this.maxAttempts) {
      const lockedUntilMs = nowMs + this.lockoutDurationMs;
      this.entries.set(key, { failedCount, lockedUntilMs });
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(this.lockoutDurationMs / 1000),
        remainingAttempts: 0
      };
    }

    this.entries.set(key, { failedCount, lockedUntilMs: null });
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remainingAttempts: this.maxAttempts - failedCount
    };
  }

  reset(key: string): void {
    this.entries.delete(key);
  }
}

export const pinRateLimiter = new PinRateLimiter();
