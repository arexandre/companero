import { NextResponse } from "next/server";
import {
  createSessionToken,
  DEFAULT_USER_ID,
  isValidPinFormat,
  pinRateLimiter,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  verifyPin
} from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cf";

type UserPinRow = {
  id: string;
  pin_hash: string;
};

function getClientKey(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp) {
    return cfIp.trim();
  }
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "global";
  }
  return "local-client";
}

async function resolveAuthRuntime(): Promise<{
  envPinHash?: string;
  sessionSecret?: string;
  db?: D1Database;
}> {
  try {
    const env = await getCloudflareEnv();
    return {
      envPinHash:
        env.APP_PIN_HASH?.trim() ||
        env.APP_PASSCODE_HASH?.trim() ||
        process.env.APP_PIN_HASH?.trim() ||
        process.env.APP_PASSCODE_HASH?.trim(),
      sessionSecret:
        env.SESSION_SECRET?.trim() || process.env.SESSION_SECRET?.trim(),
      db: env.DB
    };
  } catch {
    return {
      envPinHash:
        process.env.APP_PIN_HASH?.trim() || process.env.APP_PASSCODE_HASH?.trim(),
      sessionSecret: process.env.SESSION_SECRET?.trim()
    };
  }
}

async function resolveMatchingUserId(
  pin: string,
  envPinHash: string | undefined,
  db: D1Database | undefined
): Promise<{ matchedUserId: string | null; hasAnyCredential: boolean }> {
  let hasAnyCredential = Boolean(envPinHash);
  let matchedUserId: string | null = null;

  if (envPinHash) {
    const matchesOwner = await verifyPin(pin, envPinHash);
    if (matchesOwner) {
      matchedUserId = DEFAULT_USER_ID;
    }
  }

  if (db) {
    try {
      const result = await db
        .prepare(
          "SELECT id, pin_hash FROM users WHERE is_active = 1 AND pin_hash IS NOT NULL AND length(trim(pin_hash)) > 0"
        )
        .all<UserPinRow>();
      const rows = result.results ?? [];
      if (rows.length > 0) {
        hasAnyCredential = true;
      }
      // Percorre todos os usuários ativos para reduzir diferença de timing
      for (const row of rows) {
        const ok = await verifyPin(pin, row.pin_hash);
        if (ok && matchedUserId === null) {
          matchedUserId = row.id;
        }
      }
    } catch {
      // Se a tabela users ainda não existir em algum ambiente, segue apenas com envPinHash
    }
  }

  return { matchedUserId, hasAnyCredential };
}

export async function POST(request: Request): Promise<Response> {
  const { envPinHash, sessionSecret, db } = await resolveAuthRuntime();

  if (!sessionSecret) {
    return NextResponse.json(
      { error: "Configure SESSION_SECRET antes de usar o desbloqueio." },
      { status: 503 }
    );
  }

  const clientKey = getClientKey(request);
  const limitStatus = pinRateLimiter.check(clientKey);
  if (!limitStatus.allowed) {
    const minutes = Math.max(1, Math.ceil(limitStatus.retryAfterSeconds / 60));
    return NextResponse.json(
      {
        error: `Muitas tentativas seguidas. Aguarde cerca de ${minutes} min para tentar novamente.`,
        retryAfterSeconds: limitStatus.retryAfterSeconds
      },
      {
        status: 429,
        headers: { "Retry-After": String(limitStatus.retryAfterSeconds) }
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const pin =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>).pin
      : undefined;

  if (!isValidPinFormat(pin)) {
    return NextResponse.json(
      { error: "Digite um PIN numérico de 6 dígitos." },
      { status: 400 }
    );
  }

  const { matchedUserId, hasAnyCredential } = await resolveMatchingUserId(
    pin,
    envPinHash,
    db
  );

  if (!hasAnyCredential) {
    return NextResponse.json(
      { error: "Configure APP_PIN_HASH (ou APP_PASSCODE_HASH) antes de desbloquear." },
      { status: 503 }
    );
  }

  if (!matchedUserId) {
    const afterFailure = pinRateLimiter.recordFailure(clientKey);
    if (!afterFailure.allowed) {
      const minutes = Math.max(1, Math.ceil(afterFailure.retryAfterSeconds / 60));
      return NextResponse.json(
        {
          error: `Muitas tentativas incorretas. Aguarde ${minutes} min para tentar novamente.`,
          retryAfterSeconds: afterFailure.retryAfterSeconds
        },
        {
          status: 429,
          headers: { "Retry-After": String(afterFailure.retryAfterSeconds) }
        }
      );
    }
    return NextResponse.json(
      {
        error: "PIN incorreto. Tente novamente.",
        remainingAttempts: afterFailure.remainingAttempts
      },
      { status: 401 }
    );
  }

  pinRateLimiter.reset(clientKey);
  const token = await createSessionToken(sessionSecret, matchedUserId);
  const response = NextResponse.json({ ok: true });

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS
  });

  return response;
}
