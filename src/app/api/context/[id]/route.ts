import { NextResponse } from "next/server";
import { getDB } from "@/lib/cf";
import { deletePersonalContext, updatePersonalContext } from "@/lib/db";
import { requireSessionUserId } from "@/lib/session";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(
  request: Request,
  context: RouteContext
): Promise<Response> {
  const auth = await requireSessionUserId(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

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
  const patch: Parameters<typeof updatePersonalContext>[3] = {};

  if (typeof raw.name === "string" && raw.name.trim()) patch.name = raw.name.trim();
  if (typeof raw.defaultGrams === "number" && raw.defaultGrams > 0) {
    patch.defaultGrams = raw.defaultGrams;
  }
  if (typeof raw.defaultUnitLabel === "string" || raw.defaultUnitLabel === null) {
    patch.defaultUnitLabel = raw.defaultUnitLabel;
  }
  if (typeof raw.calories === "number" && raw.calories >= 0) patch.calories = raw.calories;
  if (typeof raw.protein === "number" && raw.protein >= 0) patch.protein = raw.protein;
  if (typeof raw.carbs === "number" && raw.carbs >= 0) patch.carbs = raw.carbs;
  if (typeof raw.fat === "number" && raw.fat >= 0) patch.fat = raw.fat;
  if (typeof raw.isFavorite === "boolean") patch.isFavorite = raw.isFavorite;

  const db = await getDB();
  const updated = await updatePersonalContext(db, auth.userId, id, patch);

  if (!updated) {
    return NextResponse.json({ error: "Item não encontrado." }, { status: 404 });
  }

  return NextResponse.json(updated);
}

export async function DELETE(
  request: Request,
  context: RouteContext
): Promise<Response> {
  const auth = await requireSessionUserId(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const db = await getDB();
  const deleted = await deletePersonalContext(db, auth.userId, id);

  if (!deleted) {
    return NextResponse.json({ error: "Item não encontrado." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
