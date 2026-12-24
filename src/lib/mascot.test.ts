import { describe, expect, it } from "vitest";
import {
  hasLunchInMeals,
  pickNextTapReaction,
  resolveMascotState,
  TAP_REACTIONS,
  type MascotStateInput
} from "./mascot";

const baseInput: MascotStateInput = {
  localHour: 16,
  activeZone: "floor",
  consumedCalories: 400,
  proteinConsumed: 30,
  proteinGoal: 120,
  mealsCount: 1,
  hasLunchMeal: false,
  activeEvent: null
};

describe("mascot — matriz de prioridade, rituais de horário e tap reactions", () => {
  it("retorna idle na camada 4 quando nenhuma condição de destaque ou ritual está ativa", () => {
    const state = resolveMascotState(baseInput);
    expect(state.pose).toBe("idle");
    expect(state.priorityLayer).toBe(4);
    expect(state.isNightScene).toBe(false);
    expect(state.scenePeriod).toBe("afternoon");
  });

  it("dispara rituais de horário na camada 3 (manhã sem refeição, siesta pós-almoço, noite lunar)", () => {
    const morning = resolveMascotState({
      ...baseInput,
      localHour: 8,
      consumedCalories: 0,
      mealsCount: 0
    });
    expect(morning.pose).toBe("morning_coffee");
    expect(morning.priorityLayer).toBe(3);
    expect(morning.scenePeriod).toBe("morning");

    const siesta = resolveMascotState({
      ...baseInput,
      localHour: 14,
      hasLunchMeal: true
    });
    expect(siesta.pose).toBe("siesta");
    expect(siesta.priorityLayer).toBe(3);

    const night = resolveMascotState({
      ...baseInput,
      localHour: 21
    });
    expect(night.pose).toBe("night_moon");
    expect(night.priorityLayer).toBe(3);
    expect(night.isNightScene).toBe(true);
  });

  it("prioriza estado nutricional (camada 2) sobre rituais e mantém isNightScene desacoplado", () => {
    const overflowAtNight = resolveMascotState({
      ...baseInput,
      localHour: 22,
      activeZone: "overflow",
      consumedCalories: 2300
    });
    expect(overflowAtNight.pose).toBe("full_reflective");
    expect(overflowAtNight.priorityLayer).toBe(2);
    expect(overflowAtNight.isNightScene).toBe(true);

    const bonusAtNight = resolveMascotState({
      ...baseInput,
      localHour: 21,
      activeZone: "bonus",
      consumedCalories: 1950
    });
    expect(bonusAtNight.pose).toBe("bonus_relaxed");
    expect(bonusAtNight.priorityLayer).toBe(2);
    expect(bonusAtNight.isNightScene).toBe(true);

    const highProtein = resolveMascotState({
      ...baseInput,
      localHour: 14,
      hasLunchMeal: true,
      proteinConsumed: 110,
      proteinGoal: 120
    });
    expect(highProtein.pose).toBe("happy_energetic");
    expect(highProtein.priorityLayer).toBe(2);
  });

  it("prioriza reações temporárias (camada 1) sobre todas as demais", () => {
    const mealLogged = resolveMascotState({
      ...baseInput,
      localHour: 14,
      hasLunchMeal: true,
      activeEvent: { type: "meal_logged" }
    });
    expect(mealLogged.priorityLayer).toBe(1);
    expect(mealLogged.pose).toBe("happy_energetic");
    expect(mealLogged.reaction).toBe("wave");
    expect(mealLogged.suggestedMicroText).toBeTruthy();

    const waterLogged = resolveMascotState({
      ...baseInput,
      activeEvent: { type: "water_logged" }
    });
    expect(waterLogged.priorityLayer).toBe(1);
    expect(waterLogged.reaction).toBe("send_heart");

    const tapOnNight = resolveMascotState(
      {
        ...baseInput,
        localHour: 22,
        activeEvent: { type: "tap", reaction: "latin_step" }
      },
      () => 0.1
    );
    expect(tapOnNight.priorityLayer).toBe(1);
    expect(tapOnNight.pose).toBe("night_moon");
    expect(tapOnNight.reaction).toBe("latin_step");
    expect(tapOnNight.isNightScene).toBe(true);
  });

  it("sorteia tap reactions sem repetir imediatamente a anterior e respeita limite de 4 palavras", () => {
    for (const prev of TAP_REACTIONS) {
      for (let i = 0; i < 10; i += 1) {
        const next = pickNextTapReaction(prev, () => i / 10);
        expect(next).not.toBe(prev);
        expect(TAP_REACTIONS).toContain(next);
      }
    }

    const statesToCheck: MascotStateInput[] = [
      { ...baseInput, localHour: 8, mealsCount: 0, consumedCalories: 0 },
      { ...baseInput, localHour: 14, hasLunchMeal: true },
      { ...baseInput, localHour: 22 },
      { ...baseInput, activeZone: "goal" },
      { ...baseInput, activeZone: "bonus" },
      { ...baseInput, activeZone: "overflow" },
      { ...baseInput, activeEvent: { type: "meal_logged" } },
      { ...baseInput, activeEvent: { type: "water_logged" } }
    ];

    for (const s of statesToCheck) {
      const resolved = resolveMascotState(s, () => 0.1);
      if (resolved.suggestedMicroText) {
        const words = resolved.suggestedMicroText.trim().split(/\s+/);
        expect(words.length).toBeLessThanOrEqual(4);
      }
    }
  });

  it("detecta corretamente almoço registrado entre 11h e 15h no fuso America/Sao_Paulo", () => {
    // 15:30 UTC = 12:30 BRT (dentro de 11h–15h)
    expect(
      hasLunchInMeals([{ loggedAt: "2026-12-23T15:30:00Z" }], "America/Sao_Paulo")
    ).toBe(true);

    // 12:00 UTC = 09:00 BRT (café da manhã, fora da janela do almoço)
    expect(
      hasLunchInMeals([{ loggedAt: "2026-12-23T12:00:00Z" }], "America/Sao_Paulo")
    ).toBe(false);
  });
});
