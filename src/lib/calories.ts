import { getWeekBounds } from "@/lib/date";

export const DEFAULT_DAILY_CALORIE_GOAL = 1750;
export const DEFAULT_DAILY_PROTEIN_GOAL = 120;
export const DEFAULT_DAILY_WATER_GOAL_ML = 2500;
export const DEFAULT_MIN_FLOOR_RATIO = 0.75;
export const DEFAULT_BONUS_CAP_RATIO = 0.2;

export type CalorieSettings = {
  dailyCalorieGoal: number;
  minFloorRatio?: number;
  bonusCapRatio?: number;
};

export type DayLogInput = {
  localDate: string;
  consumedCalories: number;
  isClosed?: boolean;
};

export type CalorieZoneKey = "floor" | "goal" | "bonus" | "overflow";

export type DayIndicatorStatus =
  | "future"
  | "unlogged"
  | "below_floor"
  | "on_track"
  | "bonus"
  | "overflow";

export type CalorieBarLayers = {
  /** Zona 1: preenchido até o Piso Mínimo Seguro */
  floorFilled: number;
  /** Zona 2: preenchido entre Piso Mínimo e Meta Efetiva do Dia */
  goalFilled: number;
  /** Zona 3: preenchido usando a Reserva Bônus acumulada */
  bonusFilled: number;
  /** Zona 4: excedente além de Meta Efetiva + Reserva Bônus disponível */
  overflowFilled: number;
};

export type DayCalorieBreakdown = {
  localDate: string;
  dayIndex: number; // 0 = Seg .. 6 = Dom
  consumed: number;
  isClosed: boolean;
  isToday: boolean;
  isPast: boolean;
  isFuture: boolean;
  /** Meta base configurada pelo usuário */
  baseDailyGoal: number;
  /** Piso Mínimo Seguro (75%–80% da meta base) — trava anti-fome inegociável */
  minFloor: number;
  /** Teto diário efetivo (pode ser diluído suavemente, nunca < minFloor) */
  effectiveDailyGoal: number;
  /** Margem visual máxima da Zona 3 (+15% a +20% da meta base) */
  bonusVisualCap: number;
  /** Reserva Bônus disponível ao entrar neste dia */
  availableBonus: number;
  /** Quanto da Reserva Bônus foi utilizado neste dia */
  bonusUsed: number;
  /** Quanto sobrou de Reserva Bônus após este dia */
  remainingBonus: number;
  /** Excedente deste dia acima de effectiveDailyGoal + availableBonus */
  dayOverflow: number;
  /** Dívida pendente da semana que não pôde ser diluída sem violar minFloor */
  unabsorbableOverflow: number;
  /** Excedente semanal consolidado visível neste dia */
  weeklyOverflow: number;
  /** Economia válida gerada por este dia para a Reserva Bônus */
  earnedBonus: number;
  /** Camadas preenchidas para renderização da barra multi-camadas */
  layers: CalorieBarLayers;
  /** Zona atual em que o consumo do dia se encontra */
  activeZone: CalorieZoneKey;
  /** Status compacto para o strip semanal */
  status: DayIndicatorStatus;
};

export type WeeklyCalorieSummary = {
  weekStart: string;
  weekEnd: string;
  targetDate: string;
  todayDate: string;
  minFloor: number;
  baseDailyGoal: number;
  bonusVisualCap: number;
  /** Resumo completo do dia selecionado (targetDate) */
  currentDay: DayCalorieBreakdown;
  /** Resumo dos 7 dias da semana (Segunda a Domingo) */
  days: DayCalorieBreakdown[];
  /** Totais agregados da semana */
  weeklyConsumed: number;
  weeklyBaseBudget: number;
  weeklyBonusBalance: number;
  weeklyOverflowTotal: number;
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function nonNegativeInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

export function computeMinFloor(
  dailyCalorieGoal: number,
  minFloorRatio: number = DEFAULT_MIN_FLOOR_RATIO
): number {
  const goal = nonNegativeInt(dailyCalorieGoal);
  const ratio = clamp(minFloorRatio, 0.7, 0.85);
  return Math.min(goal, Math.round(goal * ratio));
}

export function computeBonusVisualCap(
  dailyCalorieGoal: number,
  bonusCapRatio: number = DEFAULT_BONUS_CAP_RATIO
): number {
  const goal = nonNegativeInt(dailyCalorieGoal);
  const ratio = clamp(bonusCapRatio, 0.1, 0.3);
  return Math.round(goal * ratio);
}

/**
 * Calcula as 4 zonas da barra calórica para um único dia dado o consumo,
 * piso mínimo, teto efetivo do dia e reserva bônus disponível.
 */
export function calculateDayBarLayers(params: {
  consumed: number;
  minFloor: number;
  effectiveDailyGoal: number;
  availableBonus: number;
}): { layers: CalorieBarLayers; activeZone: CalorieZoneKey } {
  const consumed = nonNegativeInt(params.consumed);
  const minFloor = nonNegativeInt(params.minFloor);
  const effectiveGoal = Math.max(minFloor, nonNegativeInt(params.effectiveDailyGoal));
  const availableBonus = nonNegativeInt(params.availableBonus);

  const floorFilled = Math.min(consumed, minFloor);
  const goalSpan = Math.max(0, effectiveGoal - minFloor);
  const goalFilled = Math.min(Math.max(0, consumed - minFloor), goalSpan);
  const aboveGoal = Math.max(0, consumed - effectiveGoal);
  const bonusFilled = Math.min(aboveGoal, availableBonus);
  const overflowFilled = Math.max(0, aboveGoal - bonusFilled);

  let activeZone: CalorieZoneKey = "floor";
  if (overflowFilled > 0) {
    activeZone = "overflow";
  } else if (bonusFilled > 0) {
    activeZone = "bonus";
  } else if (consumed >= minFloor && consumed > 0) {
    activeZone = "goal";
  }

  return {
    layers: {
      floorFilled,
      goalFilled,
      bonusFilled,
      overflowFilled
    },
    activeZone
  };
}

/**
 * Motor calórico puro da semana (Segunda a Domingo).
 *
 * Regras inegociáveis:
 * 1. Piso Mínimo Seguro (`minFloor`): teto efetivo diário NUNCA fica abaixo de `minFloor`.
 * 2. Anti-crédito falso: dias anteriores com `0 kcal` e `!isClosed` são neutros (não geram bônus).
 *    Dias anteriores só geram sobra para a Reserva Bônus se `consumed >= minFloor || isClosed`.
 * 3. Ordem de compensação de excedente:
 *    (a) Abater da Reserva Bônus acumulada primeiro.
 *    (b) Diluir o restante suavemente pelos dias restantes da mesma semana (nunca atravessa
 *        domingo para punir a segunda-feira seguinte), travando sempre em `>= minFloor`.
 */
export function calculateWeeklyCalorieSummary(params: {
  settings: CalorieSettings;
  targetDate: string;
  todayDate: string;
  logs: DayLogInput[];
}): WeeklyCalorieSummary {
  const baseDailyGoal = Math.max(100, nonNegativeInt(params.settings.dailyCalorieGoal));
  const minFloor = computeMinFloor(
    baseDailyGoal,
    params.settings.minFloorRatio ?? DEFAULT_MIN_FLOOR_RATIO
  );
  const bonusVisualCap = computeBonusVisualCap(
    baseDailyGoal,
    params.settings.bonusCapRatio ?? DEFAULT_BONUS_CAP_RATIO
  );

  const week = getWeekBounds(params.targetDate);
  const logsByDate = new Map<string, { consumed: number; isClosed: boolean }>();

  for (const log of params.logs) {
    logsByDate.set(log.localDate, {
      consumed: nonNegativeInt(log.consumedCalories),
      isClosed: Boolean(log.isClosed)
    });
  }

  let bonusPool = 0;
  let pendingDebt = 0;
  let unabsorbableDebt = 0;
  let weeklyConsumed = 0;

  const days: DayCalorieBreakdown[] = [];

  for (let dayIndex = 0; dayIndex < week.dates.length; dayIndex += 1) {
    const localDate = week.dates[dayIndex];
    const log = logsByDate.get(localDate);
    const consumed = log?.consumed ?? 0;
    const isClosed = log?.isClosed ?? false;

    const isToday = localDate === params.todayDate;
    const isPast = localDate < params.todayDate;
    const isFuture = localDate > params.todayDate;

    weeklyConsumed += consumed;

    // Diluição suave da dívida pendente pelos dias restantes da semana (incluindo hoje)
    const remainingDaysInWeek = 7 - dayIndex;
    const maxAbsorbablePerDay = Math.max(0, baseDailyGoal - minFloor);
    const desiredReduction =
      pendingDebt > 0 ? Math.ceil(pendingDebt / remainingDaysInWeek) : 0;

    // TRAVA INEGOCIÁVEL ANTI-FOME: teto efetivo nunca abaixo de minFloor
    const effectiveDailyGoal = Math.max(minFloor, baseDailyGoal - desiredReduction);
    const absorbedToday = Math.max(0, baseDailyGoal - effectiveDailyGoal);

    // Se mesmo travando todos os dias restantes em minFloor a dívida não cabe na semana,
    // a parcela excedente é contabilizada como overflow semanal sem punir o piso.
    const maxAbsorbableRemainingWeek = maxAbsorbablePerDay * remainingDaysInWeek;
    const unabsorbableNow =
      pendingDebt > maxAbsorbableRemainingWeek
        ? pendingDebt - maxAbsorbableRemainingWeek
        : 0;

    const availableBonus = bonusPool;
    const { layers, activeZone } = calculateDayBarLayers({
      consumed,
      minFloor,
      effectiveDailyGoal,
      availableBonus
    });

    const bonusUsed = layers.bonusFilled;
    const dayOverflow = layers.overflowFilled;
    let earnedBonus = 0;

    // Determinar status compacto para o strip semanal
    let status: DayIndicatorStatus;
    if (isFuture && consumed === 0) {
      status = "future";
    } else if (consumed === 0 && !isClosed) {
      status = "unlogged";
    } else if (dayOverflow > 0) {
      status = "overflow";
    } else if (bonusUsed > 0) {
      status = "bonus";
    } else if (consumed >= minFloor) {
      status = "on_track";
    } else {
      status = "below_floor";
    }

    // Atualizar acumuladores para os próximos dias da semana
    const isSettled = isPast || isClosed;

    if (isSettled) {
      const isUnloggedNeutral = consumed === 0 && !isClosed;

      if (!isUnloggedNeutral) {
        if (consumed > effectiveDailyGoal) {
          // Estouro do dia: primeiro abate da Reserva Bônus, depois vai para pendingDebt
          bonusPool = Math.max(0, bonusPool - bonusUsed);
          const remainingExcess = dayOverflow;
          pendingDebt = Math.max(0, pendingDebt - absorbedToday) + remainingExcess;
        } else {
          // Consumiu dentro ou abaixo do teto efetivo
          const extraSaving = Math.max(0, effectiveDailyGoal - consumed);
          const qualifiesForCredit = consumed >= minFloor || isClosed;

          if (qualifiesForCredit) {
            const totalDebtReduction = absorbedToday + extraSaving;
            if (pendingDebt > 0) {
              const debtPaid = Math.min(pendingDebt, totalDebtReduction);
              pendingDebt -= debtPaid;
              const leftoverSaving = Math.max(0, extraSaving - Math.max(0, debtPaid - absorbedToday));
              earnedBonus = leftoverSaving;
              bonusPool += earnedBonus;
            } else {
              earnedBonus = extraSaving;
              bonusPool += earnedBonus;
            }
          } else {
            // Registro incompleto (< minFloor e não fechado): não gera bônus falso
            // nem acumula punição.
          }
        }
      }
    } else if (isToday && consumed > effectiveDailyGoal) {
      // Hoje ainda aberto, mas já ultrapassou o teto: projetar abatimento/diluição
      // nos dias futuros da mesma semana para transparência imediata.
      bonusPool = Math.max(0, bonusPool - bonusUsed);
      pendingDebt = Math.max(0, pendingDebt - absorbedToday) + dayOverflow;
    }

    // Se for domingo encerrado (ou domingo com excesso), registrar eventual saldo que não coube
    if (dayIndex === 6) {
      unabsorbableDebt = Math.max(unabsorbableNow, dayOverflow + Math.max(0, pendingDebt - dayOverflow));
      if (isSettled || isToday) {
        unabsorbableDebt = unabsorbableNow + dayOverflow;
      }
    }

    const remainingBonus = Math.max(0, availableBonus - bonusUsed) + earnedBonus;
    const weeklyOverflow = dayOverflow + unabsorbableNow;

    days.push({
      localDate,
      dayIndex,
      consumed,
      isClosed,
      isToday,
      isPast,
      isFuture,
      baseDailyGoal,
      minFloor,
      effectiveDailyGoal,
      bonusVisualCap,
      availableBonus,
      bonusUsed,
      remainingBonus,
      dayOverflow,
      unabsorbableOverflow: unabsorbableNow,
      weeklyOverflow,
      earnedBonus,
      layers,
      activeZone,
      status
    });
  }

  const currentDay =
    days.find((d) => d.localDate === params.targetDate) ?? days[week.dayIndex];

  return {
    weekStart: week.start,
    weekEnd: week.end,
    targetDate: params.targetDate,
    todayDate: params.todayDate,
    minFloor,
    baseDailyGoal,
    bonusVisualCap,
    currentDay,
    days,
    weeklyConsumed,
    weeklyBaseBudget: baseDailyGoal * 7,
    weeklyBonusBalance: bonusPool,
    weeklyOverflowTotal: Math.max(
      unabsorbableDebt,
      currentDay.weeklyOverflow
    )
  };
}
