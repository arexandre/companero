import { NextResponse } from "next/server";
import { getDB } from "@/lib/cf";
import { createMeal } from "@/lib/db";
import { requireSessionUserId } from "@/lib/session";
import type { MealItemInput, MealSource } from "@/lib/types";

const VALID_SOURCES = new Set<MealSource>(["photo", "text", "quick"]);

function parseItems(rawItems: unknown): MealItemInput[] | null {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return null;
  }

  const parsed: MealItemInput[] = [];
  for (const item of rawItems) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return null;
    }
    const r = item as Record<string, unknown>;
    if (typeof r.name !== "string" || !r.name.trim()) {
      return null;
    }
    const grams = Number(r.grams);
    const calories = Number(r.calories);
    if (!Number.isFinite(grams) || grams < 0 || !Number.isFinite(calories) || calories < 0) {
      return null;
    }

    parsed.push({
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
      wasUserEdited: Boolean(r.wasUserEdited),
      saveToContext: Boolean(r.saveToContext),
      defaultUnitLabel:
        typeof r.defaultUnitLabel === "string" ? r.defaultUnitLabel : null
    });
  }

  return parsed;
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
  const items = parseItems(raw.items);
  if (!items) {
    return NextResponse.json(
      { error: "Informe pelo menos um alimento válido." },
      { status: 400 }
    );
  }

  const source: MealSource =
    typeof raw.source === "string" && VALID_SOURCES.has(raw.source as MealSource)
      ? (raw.source as MealSource)
      : "text";

  const db = await getDB();
  const meal = await createMeal(db, auth.userId, {
    localDate: typeof raw.localDate === "string" ? raw.localDate : undefined,
    label: typeof raw.label === "string" ? raw.label : "Refeição",
    source,
    rawInput: typeof raw.rawInput === "string" ? raw.rawInput : null,
    fractionNumerator:
      typeof raw.fractionNumerator === "number" ? raw.fractionNumerator : 1,
    fractionDenominator:
      typeof raw.fractionDenominator === "number" ? raw.fractionDenominator : 1,
    photoR2Key: typeof raw.photoR2Key === "string" ? raw.photoR2Key : null,
    items
  });

  return NextResponse.json(meal, { status: 201 });
}
