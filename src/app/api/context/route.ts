import { NextResponse } from "next/server";
import { getDB } from "@/lib/cf";
import { listPersonalContext, upsertPersonalContext } from "@/lib/db";
import { requireSessionUserId } from "@/lib/session";

export async function GET(request: Request): Promise<Response> {
  const auth = await requireSessionUserId(request);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const q = url.searchParams.get("q");

  const db = await getDB();
  const items = await listPersonalContext(db, auth.userId, q);
  return NextResponse.json({ items });
}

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
  if (typeof raw.name !== "string" || !raw.name.trim()) {
    return NextResponse.json({ error: "Informe o nome do alimento ou refeição." }, { status: 400 });
  }

  const calories = Number(raw.calories);
  const defaultGrams = Number(raw.defaultGrams ?? 100);
  if (
    !Number.isFinite(calories) ||
    calories < 0 ||
    !Number.isFinite(defaultGrams) ||
    defaultGrams <= 0
  ) {
    return NextResponse.json(
      { error: "Informe calorias e porção em gramas válidas." },
      { status: 400 }
    );
  }

  const db = await getDB();
  const item = await upsertPersonalContext(db, auth.userId, {
    kind: raw.kind === "meal" ? "meal" : "item",
    name: raw.name.trim(),
    aliases: Array.isArray(raw.aliases)
      ? raw.aliases.filter((v): v is string => typeof v === "string")
      : [],
    defaultGrams,
    defaultUnitLabel:
      typeof raw.defaultUnitLabel === "string" ? raw.defaultUnitLabel.trim() || null : null,
    calories,
    protein: typeof raw.protein === "number" ? raw.protein : 0,
    carbs: typeof raw.carbs === "number" ? raw.carbs : 0,
    fat: typeof raw.fat === "number" ? raw.fat : 0,
    isFavorite: typeof raw.isFavorite === "boolean" ? raw.isFavorite : undefined
  });

  return NextResponse.json(item, { status: 201 });
}
