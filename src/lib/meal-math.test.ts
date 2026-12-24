import { describe, expect, it } from "vitest";
import {
  applyFractionToItems,
  buildCreateMealPayload,
  computeMealTotals,
  createManualReviewItem,
  createReviewItemsFromAnalysis,
  updateReviewItemGrams
} from "./meal-math";

describe("meal-math — frações, gramas e consistência do payload", () => {
  const cakeAnalysis = [
    {
      name: "Bolo de cenoura com cobertura",
      base_grams: 800,
      kcal_per_100g: 300, // Peça inteira = 2400 kcal
      protein_per_100g: 5,
      carbs_per_100g: 45,
      fat_per_100g: 11,
      matched_context_id: null
    }
  ];

  it("aplica fração 1/8 e volta para 1/1 sem drift de arredondamento", () => {
    const whole = createReviewItemsFromAnalysis(cakeAnalysis, {
      numerator: 1,
      denominator: 1
    });
    expect(computeMealTotals(whole).calories).toBe(2400);

    const slice = applyFractionToItems(whole, { numerator: 1, denominator: 8 });
    expect(slice[0].grams).toBe(100);
    expect(slice[0].baseGrams).toBe(800);
    expect(computeMealTotals(slice).calories).toBe(300);

    const backToWhole = applyFractionToItems(slice, {
      numerator: 1,
      denominator: 1
    });
    expect(backToWhole[0].grams).toBe(800);
    expect(computeMealTotals(backToWhole).calories).toBe(2400);
  });

  it("suporta fração customizada (ex.: 3/10) com cálculo proporcional exato", () => {
    const whole = createReviewItemsFromAnalysis(cakeAnalysis);
    const custom = applyFractionToItems(whole, { numerator: 3, denominator: 10 });

    expect(custom[0].grams).toBe(240);
    expect(computeMealTotals(custom).calories).toBe(720);
    expect(computeMealTotals(custom).protein).toBe(12);
  });

  it("ajusta gramas manualmente após fração sem dupla multiplicação", () => {
    const frac = { numerator: 1, denominator: 4 };
    const quarter = createReviewItemsFromAnalysis(cakeAnalysis, frac);
    // 1/4 de 800g = 200g -> 600 kcal
    expect(quarter[0].grams).toBe(200);
    expect(quarter[0].calories).toBe(600);

    // Usuário ajusta manualmente para 150g -> deve virar 450 kcal (e NÃO 150 * 0.25)
    const edited = updateReviewItemGrams(quarter, quarter[0].id, 150, frac);
    expect(edited[0].grams).toBe(150);
    expect(edited[0].calories).toBe(450);
    expect(edited[0].wasUserEdited).toBe(true);
    expect(edited[0].baseGrams).toBe(600); // 150 / 0.25 -> consistente se mudar fração depois

    const payload = buildCreateMealPayload({
      localDate: "2026-12-23",
      label: "Lanche",
      source: "photo",
      fraction: frac,
      items: edited,
      rememberEdits: true
    });

    expect(payload.items[0].grams).toBe(150);
    expect(payload.items[0].calories).toBe(450);
    expect(payload.items[0].saveToContext).toBe(true);
  });

  it("não polui o Banco de Contexto com itens não editados e não favoritados", () => {
    const plate = createReviewItemsFromAnalysis([
      {
        name: "Arroz branco cozido",
        base_grams: 130,
        kcal_per_100g: 128,
        protein_per_100g: 2.5,
        carbs_per_100g: 28,
        fat_per_100g: 0.2
      },
      {
        name: "Frango grelhado",
        base_grams: 140,
        kcal_per_100g: 165,
        protein_per_100g: 31,
        carbs_per_100g: 0,
        fat_per_100g: 3.6
      }
    ]);

    // Marca apenas o frango como favorito; arroz não editado e não favoritado
    const withStar = plate.map((item, i) =>
      i === 1 ? { ...item, isStarred: true } : item
    );

    const payload = buildCreateMealPayload({
      localDate: "2026-12-23",
      label: "Almoço",
      source: "photo",
      fraction: { numerator: 1, denominator: 1 },
      items: withStar,
      rememberEdits: true
    });

    expect(payload.items[0].saveToContext).toBe(false);
    expect(payload.items[1].saveToContext).toBe(true);

    // Se usuário desligar "Lembrar meus ajustes", nem item editado salva — apenas favoritados
    const edited = updateReviewItemGrams(
      withStar,
      withStar[0].id,
      100,
      { numerator: 1, denominator: 1 }
    );
    const payloadNoRemember = buildCreateMealPayload({
      localDate: "2026-12-23",
      label: "Almoço",
      source: "photo",
      fraction: { numerator: 1, denominator: 1 },
      items: edited,
      rememberEdits: false
    });

    expect(payloadNoRemember.items[0].saveToContext).toBe(false);
    expect(payloadNoRemember.items[1].saveToContext).toBe(true);
  });

  it("permite adicionar item manual faltante mantendo consistência com totais", () => {
    const manual = createManualReviewItem(
      { name: "Azeite extra virgem", grams: 10, calories: 88, fat: 10 },
      { numerator: 1, denominator: 1 }
    );
    expect(manual.kcalPer100g).toBe(880);
    expect(manual.wasUserEdited).toBe(true);
    expect(computeMealTotals([manual]).calories).toBe(88);
  });
});
