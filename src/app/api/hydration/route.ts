import { NextResponse } from "next/server";
import { getDB } from "@/lib/cf";
import { addHydration } from "@/lib/db";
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

  const raw = body as Record<string, unknown>;
  const amountMl = Number(raw.amountMl);
  if (!Number.isFinite(amountMl) || amountMl <= 0) {
    return NextResponse.json({ error: "Informe uma quantidade válida em ml." }, { status: 400 });
  }

  const db = await getDB();
  const log = await addHydration(
    db,
    auth.userId,
    amountMl,
    typeof raw.localDate === "string" ? raw.localDate : undefined
  );

  return NextResponse.json(log, { status: 201 });
}
