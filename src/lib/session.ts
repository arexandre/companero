import { NextResponse } from "next/server";
import {
  DEFAULT_USER_ID,
  parseSessionToken,
  SESSION_COOKIE_NAME
} from "@/lib/auth";
import { getCloudflareEnv } from "@/lib/cf";

function readCookie(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

async function resolveSessionConfig(): Promise<{
  sessionSecret?: string;
  hasPinConfigured: boolean;
}> {
  try {
    const env = await getCloudflareEnv();
    const sessionSecret =
      env.SESSION_SECRET?.trim() || process.env.SESSION_SECRET?.trim();
    const pinHash =
      env.APP_PIN_HASH?.trim() ||
      env.APP_PASSCODE_HASH?.trim() ||
      process.env.APP_PIN_HASH?.trim() ||
      process.env.APP_PASSCODE_HASH?.trim();
    return { sessionSecret, hasPinConfigured: Boolean(pinHash) };
  } catch {
    const sessionSecret = process.env.SESSION_SECRET?.trim();
    const pinHash =
      process.env.APP_PIN_HASH?.trim() || process.env.APP_PASSCODE_HASH?.trim();
    return { sessionSecret, hasPinConfigured: Boolean(pinHash) };
  }
}

/**
 * Extrai e valida o `uid` da sessão autenticada para rotas de API.
 * Em dev local sem PIN/SESSION_SECRET configurados, retorna 'owner'.
 */
export async function requireSessionUserId(
  request: Request
): Promise<{ ok: true; userId: string } | { ok: false; response: Response }> {
  const { sessionSecret, hasPinConfigured } = await resolveSessionConfig();
  const token = readCookie(request.headers.get("cookie"), SESSION_COOKIE_NAME);

  if (sessionSecret) {
    const payload = await parseSessionToken(token, sessionSecret);
    if (payload) {
      return { ok: true, userId: payload.uid };
    }
    if (hasPinConfigured || process.env.NODE_ENV === "production") {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Sessão expirada ou ausente." },
          { status: 401 }
        )
      };
    }
  }

  if (process.env.NODE_ENV !== "production") {
    return { ok: true, userId: DEFAULT_USER_ID };
  }

  return {
    ok: false,
    response: NextResponse.json(
      { error: "Acesso temporariamente indisponível." },
      { status: 503 }
    )
  };
}
