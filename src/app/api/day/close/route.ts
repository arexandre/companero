import { NextResponse } from "next/server";
import { getDB } from "@/lib/cf";
import { isValidLocalDate } from "@/lib/date";
import { setDayClosed } from "@/lib/db";
import { requireSessionUserId } from "@/lib/session";

export async function POST(request: Request): Promise<Response> {
  const auth = await requireSessionUserId(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Objeto JSON esperado." }, { status: 400 });
  }

  const { localDate, isClosed } = body as Record<string, unknown>;
  if (typeof localDate !== "string" || !isValidLocalDate(localDate)) {
    return NextResponse.json({ error: "Data local inválida (YYYY-MM-DD)." }, { status: 400 });
  }

  const db = await getDB();
  const result = await setDayClosed(db, auth.userId, localDate, Boolean(isClosed));
  return NextResponse.json(result);
}
