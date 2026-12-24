import { NextResponse } from "next/server";
import { getDB } from "@/lib/cf";
import { deleteMeal, updateMeal } from "@/lib/db";
import { requireSessionUserId } from "@/lib/session";
import type { MealItemInput } from "@/lib/types";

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
  if (!id) {
    return NextResponse.json({ error: "ID da refeição ausente." }, { status: 400 });
  }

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
  let items: MealItemInput[] | undefined;

  if (Array.isArray(raw.items)) {
    items = [];
    for (const item of raw.items) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return NextResponse.json({ error: "Item inválido." }, { status: 400 });
      }
      const r = item as Record<string, unknown>;
      if (typeof r.name !== "string" || !r.name.trim()) {
        return NextResponse.json({ error: "Nome do item inválido." }, { status: 400 });
      }
      const grams = Number(r.grams);
      const calories = Number(r.calories);
      if (!Number.isFinite(grams) || grams < 0 || !Number.isFinite(calories) || calories < 0) {
        return NextResponse.json({ error: "Valores do item inválidos." }, { status: 400 });
      }

      items.push({
        id: typeof r.id === "string" ? r.id : undefined,
        name: r.name.trim(),
        grams,
        baseGrams: typeof r.baseGrams === "number" ? r.baseGrams : undefined,
        calories,
        protein: typeof r.protein === "number" ? r.protein : 0,
        carbs: typeof r.carbs === "number" ? r.carbs : 0,
        fat: typeof r.fat === "number" ? r.fat : 0,
        kcalPer100g: typeof r.kcalPer100g === "number" ? r.kcalPer100g : undefined,
        proteinPer100g:
          typeof r.proteinPer100g === "number" ? r.proteinPer100g : undefined,
        carbsPer100g: typeof r.carbsPer100g === "number" ? r.carbsPer100g : undefined,
        fatPer100g: typeof r.fatPer100g === "number" ? r.fatPer100g : undefined,
        contextItemId: typeof r.contextItemId === "string" ? r.contextItemId : null,
        wasUserEdited: true,
        saveToContext: Boolean(r.saveToContext)
      });
    }
  }

  const db = await getDB();
  const updated = await updateMeal(db, auth.userId, id, {
    label: typeof raw.label === "string" ? raw.label : undefined,
    fractionNumerator:
      typeof raw.fractionNumerator === "number" ? raw.fractionNumerator : undefined,
    fractionDenominator:
      typeof raw.fractionDenominator === "number"
        ? raw.fractionDenominator
        : undefined,
    items
  });

  if (!updated) {
    return NextResponse.json({ error: "Refeição não encontrada." }, { status: 404 });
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
  const deleted = await deleteMeal(db, auth.userId, id);

  if (!deleted) {
    return NextResponse.json({ error: "Refeição não encontrada." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
