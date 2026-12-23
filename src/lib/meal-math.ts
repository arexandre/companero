import type { MealItemInput, MealSource } from "@/lib/types";

export type FractionValue = {
  numerator: number;
  denominator: number;
};

export type AnalyzedItemInput = {
  name: string;
  base_grams: number;
  kcal_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  matched_context_id?: string | null;
};

export type ReviewMealItem = {
  id: string;
  name: string;
  /** Peso da peça inteira (1/1), preservado para trocar frações sem erro acumulado */
  baseGrams: number;
  /** Peso efetivo consumido (já reflete fração atual ou ajuste fino manual) */
  grams: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  matchedContextId: string | null;
  wasUserEdited: boolean;
  isStarred: boolean;
};

export type MealTotals = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(0, value) * 10) / 10;
}

function roundInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

export function sanitizeFraction(fraction?: FractionValue | null): FractionValue {
  const num = fraction ? Math.round(fraction.numerator) : 1;
  const den = fraction ? Math.round(fraction.denominator) : 1;
  if (!Number.isFinite(num) || !Number.isFinite(den) || num <= 0 || den <= 0) {
    return { numerator: 1, denominator: 1 };
  }
  return {
    numerator: Math.min(99, num),
    denominator: Math.min(99, den)
  };
}

export function getFractionMultiplier(fraction: FractionValue): number {
  const safe = sanitizeFraction(fraction);
  return safe.numerator / safe.denominator;
}

function computeMacrosForGrams(
  grams: number,
  densities: {
    kcalPer100g: number;
    proteinPer100g: number;
    carbsPer100g: number;
    fatPer100g: number;
  }
) {
  const safeGrams = round1(grams);
  const factor = safeGrams / 100;
  return {
    grams: safeGrams,
    calories: roundInt(densities.kcalPer100g * factor),
    protein: round1(densities.proteinPer100g * factor),
    carbs: round1(densities.carbsPer100g * factor),
    fat: round1(densities.fatPer100g * factor)
  };
}

/**
 * Constrói os itens editáveis da revisão a partir da resposta estruturada do Gemini.
 */
export function createReviewItemsFromAnalysis(
  analyzedItems: AnalyzedItemInput[],
  initialFraction: FractionValue = { numerator: 1, denominator: 1 }
): ReviewMealItem[] {
  const mult = getFractionMultiplier(initialFraction);

  return analyzedItems.map((item, idx) => {
    const baseGrams = round1(Math.max(0, item.base_grams));
    const kcalPer100g = round1(Math.max(0, item.kcal_per_100g));
    const proteinPer100g = round1(Math.max(0, item.protein_per_100g));
    const carbsPer100g = round1(Math.max(0, item.carbs_per_100g));
    const fatPer100g = round1(Math.max(0, item.fat_per_100g));

    const computed = computeMacrosForGrams(baseGrams * mult, {
      kcalPer100g,
      proteinPer100g,
      carbsPer100g,
      fatPer100g
    });

    return {
      id: `ai-item-${idx}-${Math.random().toString(36).slice(2, 8)}`,
      name: item.name.trim() || "Alimento",
      baseGrams,
      grams: computed.grams,
      kcalPer100g,
      proteinPer100g,
      carbsPer100g,
      fatPer100g,
      calories: computed.calories,
      protein: computed.protein,
      carbs: computed.carbs,
      fat: computed.fat,
      matchedContextId: item.matched_context_id ?? null,
      wasUserEdited: false,
      isStarred: false
    };
  });
}

/**
 * Aplica uma nova fração da peça inteira sempre sobre `baseGrams`, evitando drift de arredondamento.
 */
export function applyFractionToItems(
  items: ReviewMealItem[],
  nextFraction: FractionValue
): ReviewMealItem[] {
  const mult = getFractionMultiplier(nextFraction);

  return items.map((item) => {
    const computed = computeMacrosForGrams(item.baseGrams * mult, item);
    return {
      ...item,
      grams: computed.grams,
      calories: computed.calories,
      protein: computed.protein,
      carbs: computed.carbs,
      fat: computed.fat
    };
  });
}

/**
 * Ajusta gramas de um item específico sem dupla multiplicação pela fração:
 * recalcula macros diretamente a partir de `nextGrams`, atualiza `baseGrams`
 * proporcionalmente e marca `wasUserEdited = true`.
 */
export function updateReviewItemGrams(
  items: ReviewMealItem[],
  itemId: string,
  nextGrams: number,
  currentFraction: FractionValue
): ReviewMealItem[] {
  const mult = getFractionMultiplier(currentFraction);

  return items.map((item) => {
    if (item.id !== itemId) return item;
    const computed = computeMacrosForGrams(nextGrams, item);
    const updatedBaseGrams = mult > 0 ? round1(computed.grams / mult) : computed.grams;

    return {
      ...item,
      grams: computed.grams,
      baseGrams: updatedBaseGrams,
      calories: computed.calories,
      protein: computed.protein,
      carbs: computed.carbs,
      fat: computed.fat,
      wasUserEdited: true
    };
  });
}

/**
 * Cria um item manual adicionado durante a revisão (faltante na foto/texto).
 */
export function createManualReviewItem(
  input: {
    name: string;
    grams: number;
    calories: number;
    protein?: number;
    carbs?: number;
    fat?: number;
  },
  currentFraction: FractionValue
): ReviewMealItem {
  const mult = getFractionMultiplier(currentFraction);
  const grams = round1(Math.max(1, input.grams));
  const calories = roundInt(input.calories);
  const protein = round1(input.protein ?? 0);
  const carbs = round1(input.carbs ?? 0);
  const fat = round1(input.fat ?? 0);

  return {
    id: `manual-item-${Math.random().toString(36).slice(2, 9)}`,
    name: input.name.trim() || "Alimento",
    baseGrams: mult > 0 ? round1(grams / mult) : grams,
    grams,
    kcalPer100g: round1((calories * 100) / grams),
    proteinPer100g: round1((protein * 100) / grams),
    carbsPer100g: round1((carbs * 100) / grams),
    fatPer100g: round1((fat * 100) / grams),
    calories,
    protein,
    carbs,
    fat,
    matchedContextId: null,
    wasUserEdited: true,
    isStarred: false
  };
}

export function computeMealTotals(items: ReviewMealItem[]): MealTotals {
  return {
    calories: items.reduce((sum, i) => sum + i.calories, 0),
    protein: round1(items.reduce((sum, i) => sum + i.protein, 0)),
    carbs: round1(items.reduce((sum, i) => sum + i.carbs, 0)),
    fat: round1(items.reduce((sum, i) => sum + i.fat, 0))
  };
}

/**
 * Monta o payload exato para `POST /api/meals`, garantindo consistência absoluta com os totais exibidos
 * e salvando no Banco de Contexto Pessoal apenas itens editados (quando `rememberEdits = true`) ou favoritados.
 */
export function buildCreateMealPayload(params: {
  localDate: string;
  label: string;
  source: MealSource;
  rawInput?: string | null;
  fraction: FractionValue;
  items: ReviewMealItem[];
  rememberEdits: boolean;
}) {
  const safeFraction = sanitizeFraction(params.fraction);

  const items: MealItemInput[] = params.items.map((item) => ({
    name: item.name,
    grams: item.grams,
    baseGrams: item.baseGrams,
    calories: item.calories,
    protein: item.protein,
    carbs: item.carbs,
    fat: item.fat,
    kcalPer100g: item.kcalPer100g,
    proteinPer100g: item.proteinPer100g,
    carbsPer100g: item.carbsPer100g,
    fatPer100g: item.fatPer100g,
    contextItemId: item.matchedContextId,
    wasUserEdited: item.wasUserEdited,
    saveToContext: (params.rememberEdits && item.wasUserEdited) || item.isStarred
  }));

  return {
    localDate: params.localDate,
    label: params.label.trim() || "Refeição",
    source: params.source,
    rawInput: params.rawInput ?? null,
    fractionNumerator: safeFraction.numerator,
    fractionDenominator: safeFraction.denominator,
    items
  };
}
