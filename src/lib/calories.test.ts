import { describe, expect, it } from "vitest";
import {
  calculateWeeklyCalorieSummary,
  computeMinFloor,
  DEFAULT_DAILY_CALORIE_GOAL
} from "./calories";

const defaultSettings = {
  dailyCalorieGoal: DEFAULT_DAILY_CALORIE_GOAL, // 1750
  minFloorRatio: 0.75, // minFloor = 1313
  bonusCapRatio: 0.2 // bonusVisualCap = 350
};

describe("calories — motor semanal, 4 zonas e proteção anti-fome", () => {
  it("calcula dia normal dentro da meta com piso mínimo em 75% (1313 kcal)", () => {
    expect(computeMinFloor(1750, 0.75)).toBe(1313);

    // 2026-12-21 = Segunda, 2026-12-23 = Quarta
    const summary = calculateWeeklyCalorieSummary({
      settings: defaultSettings,
      targetDate: "2026-12-23",
      todayDate: "2026-12-23",
      logs: [
        { localDate: "2026-12-21", consumedCalories: 1750 },
        { localDate: "2026-12-22", consumedCalories: 1750 },
        { localDate: "2026-12-23", consumedCalories: 1500 }
      ]
    });

    expect(summary.minFloor).toBe(1313);
    expect(summary.currentDay.effectiveDailyGoal).toBe(1750);
    expect(summary.currentDay.availableBonus).toBe(0);
    expect(summary.currentDay.layers).toEqual({
      floorFilled: 1313,
      goalFilled: 187,
      bonusFilled: 0,
      overflowFilled: 0
    });
    expect(summary.currentDay.activeZone).toBe("goal");
    expect(summary.currentDay.status).toBe("on_track");
  });

  it("regra anti-crédito falso: dia anterior esquecido (0 kcal, não fechado) é neutro e não gera bônus", () => {
    const summary = calculateWeeklyCalorieSummary({
      settings: defaultSettings,
      targetDate: "2026-12-23",
      todayDate: "2026-12-23",
      logs: [
        // Segunda: 0 kcal, não fechado -> neutro (0 de bônus)
        // Terça: 900 kcal (< 1313), não fechado -> registro incompleto (0 de bônus)
        { localDate: "2026-12-22", consumedCalories: 900, isClosed: false },
        { localDate: "2026-12-23", consumedCalories: 1400 }
      ]
    });

    expect(summary.days[0].status).toBe("unlogged");
    expect(summary.days[0].earnedBonus).toBe(0);
    expect(summary.days[1].earnedBonus).toBe(0);
    expect(summary.currentDay.availableBonus).toBe(0);
    expect(summary.currentDay.effectiveDailyGoal).toBe(1750);
  });

  it("gera Reserva Bônus válida para o fim de semana quando dias anteriores atingiram piso mínimo ou foram fechados", () => {
    // Seg 1550 (+200), Ter 1600 (+150), Qua 1200 com isClosed=true (+550) => 900 de bônus no sábado
    const summary = calculateWeeklyCalorieSummary({
      settings: defaultSettings,
      targetDate: "2026-12-26", // Sábado
      todayDate: "2026-12-26",
      logs: [
        { localDate: "2026-12-21", consumedCalories: 1550 },
        { localDate: "2026-12-22", consumedCalories: 1600 },
        { localDate: "2026-12-23", consumedCalories: 1200, isClosed: true },
        { localDate: "2026-12-24", consumedCalories: 1750 },
        { localDate: "2026-12-25", consumedCalories: 1750 },
        { localDate: "2026-12-26", consumedCalories: 2150 } // +400 acima da meta, coberto pelo bônus
      ]
    });

    expect(summary.currentDay.availableBonus).toBe(900);
    expect(summary.currentDay.bonusUsed).toBe(400);
    expect(summary.currentDay.dayOverflow).toBe(0);
    expect(summary.currentDay.activeZone).toBe("bonus");
    expect(summary.currentDay.status).toBe("bonus");
  });

  it("estouro de +500 kcal abate primeiro da Reserva Bônus e dilui o restante suavemente nos dias restantes", () => {
    // Seg 1550 (+200), Ter 1600 (+150) => 350 bônus
    // Qua 2250 (+500): abate 350 do bônus, sobram 150 diluídos em 4 dias (Qui..Dom) = -38 kcal/dia => 1712 kcal
    const summary = calculateWeeklyCalorieSummary({
      settings: defaultSettings,
      targetDate: "2026-12-24", // Quinta
      todayDate: "2026-12-24",
      logs: [
        { localDate: "2026-12-21", consumedCalories: 1550 },
        { localDate: "2026-12-22", consumedCalories: 1600 },
        { localDate: "2026-12-23", consumedCalories: 2250 },
        { localDate: "2026-12-24", consumedCalories: 1000 }
      ]
    });

    const wed = summary.days[2];
    expect(wed.availableBonus).toBe(350);
    expect(wed.bonusUsed).toBe(350);
    expect(wed.dayOverflow).toBe(150);

    const thu = summary.currentDay;
    expect(thu.availableBonus).toBe(0);
    expect(thu.effectiveDailyGoal).toBe(1712); // 1750 - ceil(150 / 4)
    expect(thu.effectiveDailyGoal).toBeGreaterThanOrEqual(summary.minFloor);
  });

  it("trava inegociável anti-fome: estouro pesado no sábado nunca baixa o teto do domingo abaixo de minFloor", () => {
    // Sábado sem bônus come 2750 (+1000). Sem trava, domingo cairia para 750 kcal.
    // Com trava anti-fome, domingo trava em 1313 kcal (minFloor) e registra excedente semanal sem punir o piso.
    const summary = calculateWeeklyCalorieSummary({
      settings: defaultSettings,
      targetDate: "2026-12-27", // Domingo
      todayDate: "2026-12-27",
      logs: [
        { localDate: "2026-12-26", consumedCalories: 2750 },
        { localDate: "2026-12-27", consumedCalories: 1313 }
      ]
    });

    expect(summary.currentDay.effectiveDailyGoal).toBe(1313);
    expect(summary.currentDay.effectiveDailyGoal).toBe(summary.minFloor);
    expect(summary.currentDay.dayOverflow).toBe(0);
    expect(summary.currentDay.unabsorbableOverflow).toBe(563); // 1000 - (1750 - 1313)
    expect(summary.currentDay.weeklyOverflow).toBe(563);
  });

  it("virada de domingo para segunda começa uma nova semana completamente limpa", () => {
    // Mesmo que domingo 2026-12-27 tenha tido estouro de +1200 kcal, segunda 2026-12-28 começa limpa!
    const nextMonday = calculateWeeklyCalorieSummary({
      settings: defaultSettings,
      targetDate: "2026-12-28", // Segunda da nova semana
      todayDate: "2026-12-28",
      logs: [
        // Log da semana anterior é ignorado pelo ciclo seg–dom da nova semana
        { localDate: "2026-12-27", consumedCalories: 2950 },
        { localDate: "2026-12-28", consumedCalories: 600 }
      ]
    });

    expect(nextMonday.weekStart).toBe("2026-12-28");
    expect(nextMonday.weekEnd).toBe("2027-01-03");
    expect(nextMonday.currentDay.effectiveDailyGoal).toBe(1750);
    expect(nextMonday.currentDay.availableBonus).toBe(0);
    expect(nextMonday.currentDay.weeklyOverflow).toBe(0);
    expect(nextMonday.weeklyOverflowTotal).toBe(0);
  });
});
