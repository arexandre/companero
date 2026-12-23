import { NextResponse, type NextRequest } from "next/server";
import {
  isPublicPath,
  parseSessionToken,
  SESSION_COOKIE_NAME
} from "@/lib/auth";

export async function middleware(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  const sessionSecret = process.env.SESSION_SECRET?.trim();
  const envPinHash =
    process.env.APP_PIN_HASH?.trim() || process.env.APP_PASSCODE_HASH?.trim();
  const isApiRoute = pathname.startsWith("/api/");

  // Em desenvolvimento local sem segredo de sessão configurado, libera acesso para fluxo suave.
  if (!sessionSecret) {
    if (process.env.NODE_ENV !== "production") {
      return NextResponse.next();
    }
    if (isApiRoute) {
      return NextResponse.json(
        { error: "Acesso temporariamente indisponível: trava pessoal não configurada." },
        { status: 503 }
      );
    }
    const unlockUrl = new URL("/unlock", request.url);
    unlockUrl.searchParams.set("setup", "1");
    return NextResponse.redirect(unlockUrl, 307);
  }

  // Em desenvolvimento local sem PIN no env e sem cookie, libera acesso se não estiver testando PIN.
  const sessionToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await parseSessionToken(sessionToken, sessionSecret);

  if (session) {
    return NextResponse.next();
  }

  if (!envPinHash && process.env.NODE_ENV !== "production") {
    return NextResponse.next();
  }

  if (isApiRoute) {
    return NextResponse.json({ error: "Sessão expirada ou ausente." }, { status: 401 });
  }

  const unlockUrl = new URL("/unlock", request.url);
  if (pathname !== "/") {
    unlockUrl.searchParams.set("next", pathname);
  }
  return NextResponse.redirect(unlockUrl, 307);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/|mascot/|apple-touch-icon.png).*)"
  ]
};
