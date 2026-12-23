export const MINIMUM_DAILY_CALORIES = 1200;
export const DAILY_CALORIE_GOAL = 1750;

export type CalorieLayers = {
  minimum: number;
  dailyGoal: number;
  weeklyBonus: number;
  excess: number;
};

function nonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function calculateCalorieLayers(
  consumedCalories: number,
  weeklyBonusAvailable = 0
): CalorieLayers {
  const consumed = nonNegative(consumedCalories);
  const bonusAvailable = nonNegative(weeklyBonusAvailable);
  const minimum = Math.min(consumed, MINIMUM_DAILY_CALORIES);
  const dailyGoal = Math.min(
    Math.max(consumed - MINIMUM_DAILY_CALORIES, 0),
    DAILY_CALORIE_GOAL - MINIMUM_DAILY_CALORIES
  );
  const aboveGoal = Math.max(consumed - DAILY_CALORIE_GOAL, 0);
  const weeklyBonus = Math.min(aboveGoal, bonusAvailable);

  return {
    minimum,
    dailyGoal,
    weeklyBonus,
    excess: aboveGoal - weeklyBonus
  };
}

export function getAdjustedDailyGoal(
  excessCalories: number,
  daysRemaining: number,
  dailyGoal = DAILY_CALORIE_GOAL,
  minimumCalories = MINIMUM_DAILY_CALORIES
): number {
  const goal = Math.max(nonNegative(minimumCalories), nonNegative(dailyGoal));
  const minimum = Math.min(nonNegative(minimumCalories), goal);
  const excess = nonNegative(excessCalories);
  const days = Math.floor(nonNegative(daysRemaining));

  if (days === 0 || excess === 0) {
    return goal;
  }

  return Math.max(minimum, goal - Math.ceil(excess / days));
}
