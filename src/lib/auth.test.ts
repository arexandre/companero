import { describe, expect, it } from "vitest";
import {
  createSessionToken,
  DEFAULT_USER_ID,
  hashPin,
  isPublicPath,
  LOCKOUT_DURATION_MS,
  parseSessionToken,
  PinRateLimiter,
  SESSION_TTL_SECONDS,
  timingSafeEqual,
  verifyPin,
  verifySessionToken
} from "./auth";

describe("auth — PIN e sessão HMAC-SHA256 ({ uid, exp })", () => {
  const secret = "test-session-secret-with-at-least-32-chars-0123456789";

  it("gera e valida hash de PIN de 6 dígitos (puro e com salt)", async () => {
    const plainHash = await hashPin("482910");
    expect(await verifyPin("482910", plainHash)).toBe(true);
    expect(await verifyPin("482911", plainHash)).toBe(false);
    expect(await verifyPin("12345", plainHash)).toBe(false);
    expect(await verifyPin("abcdef", plainHash)).toBe(false);

    const saltedHash = await hashPin("482910", "my-salt");
    expect(saltedHash.startsWith("my-salt:")).toBe(true);
    expect(await verifyPin("482910", saltedHash)).toBe(true);
    expect(await verifyPin("000000", saltedHash)).toBe(false);
  });

  it("compara strings em tempo constante", () => {
    expect(timingSafeEqual("abc123", "abc123")).toBe(true);
    expect(timingSafeEqual("abc123", "abc124")).toBe(false);
    expect(timingSafeEqual("abc", "abcd")).toBe(false);
  });

  it("assina e valida token de sessão { uid, exp } com validade de 30 dias", async () => {
    const now = Date.UTC(2026, 11, 23, 12, 0, 0);
    const ownerToken = await createSessionToken(secret, DEFAULT_USER_ID, now);
    const secondUserToken = await createSessionToken(secret, "partner", now);

    const parsedOwner = await parseSessionToken(ownerToken, secret, now);
    expect(parsedOwner?.uid).toBe("owner");

    const parsedPartner = await parseSessionToken(secondUserToken, secret, now);
    expect(parsedPartner?.uid).toBe("partner");

    expect(
      await verifySessionToken(ownerToken, secret, now + (SESSION_TTL_SECONDS - 10) * 1000)
    ).toBe(true);
    expect(
      await verifySessionToken(ownerToken, secret, now + (SESSION_TTL_SECONDS + 1) * 1000)
    ).toBe(false);

    // Token adulterado ou segredo diferente deve falhar
    const tampered = `${ownerToken.slice(0, -1)}${ownerToken.endsWith("A") ? "B" : "A"}`;
    expect(await verifySessionToken(tampered, secret, now)).toBe(false);
    expect(await verifySessionToken(ownerToken, "wrong-secret", now)).toBe(false);
    expect(await verifySessionToken(undefined, secret, now)).toBe(false);
  });

  it("bloqueia por 15 minutos após 5 tentativas falhas consecutivas", () => {
    const limiter = new PinRateLimiter();
    const start = 1_700_000_000_000;

    for (let i = 1; i <= 4; i += 1) {
      const status = limiter.recordFailure("ip-1", start + i * 1000);
      expect(status.allowed).toBe(true);
      expect(status.remainingAttempts).toBe(5 - i);
    }

    const fifth = limiter.recordFailure("ip-1", start + 5000);
    expect(fifth.allowed).toBe(false);
    expect(fifth.retryAfterSeconds).toBe(900);

    expect(limiter.check("ip-1", start + 5000 + LOCKOUT_DURATION_MS - 1000).allowed).toBe(
      false
    );

    const afterLockout = limiter.check("ip-1", start + 5000 + LOCKOUT_DURATION_MS + 1);
    expect(afterLockout.allowed).toBe(true);
    expect(afterLockout.remainingAttempts).toBe(5);
  });

  it("mantém a whitelist de rotas PWA e auth liberadas", () => {
    expect(isPublicPath("/unlock")).toBe(true);
    expect(isPublicPath("/api/auth/unlock")).toBe(true);
    expect(isPublicPath("/api/auth/logout")).toBe(true);
    expect(isPublicPath("/manifest.webmanifest")).toBe(true);
    expect(isPublicPath("/icons/icon-192.png")).toBe(true);
    expect(isPublicPath("/mascot/idle.webp")).toBe(true);
    expect(isPublicPath("/favicon.ico")).toBe(true);
    expect(isPublicPath("/_next/static/chunk.js")).toBe(true);

    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/api/analyze")).toBe(false);
    expect(isPublicPath("/api/meals")).toBe(false);
  });
});
