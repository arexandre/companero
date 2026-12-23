import type { WeeklyCalorieSummary } from "@/lib/calories";

export type MealSource = "photo" | "text" | "quick";

export type UserSettings = {
  userId: string;
  dailyCalorieGoal: number;
  dailyProteinGoal: number;
  dailyWaterGoalMl: number;
  minFloorRatio: number;
  bonusCapRatio: number;
  timezone: string;
  updatedAt: string;
};

export type MealItemRecord = {
  id: string;
  mealId: string;
  name: string;
  grams: number;
  baseGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  contextItemId: string | null;
  wasUserEdited: boolean;
  sortOrder: number;
};

export type MealRecord = {
  id: string;
  localDate: string;
  loggedAt: string;
  label: string;
  source: MealSource;
  rawInput: string | null;
  fractionNumerator: number;
  fractionDenominator: number;
  fractionMultiplier: number;
  photoR2Key: string | null;
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  items: MealItemRecord[];
};

export type HydrationLogRecord = {
  id: string;
  localDate: string;
  amountMl: number;
  loggedAt: string;
};

export type PersonalContextRecord = {
  id: string;
  kind: "item" | "meal";
  name: string;
  normalizedName: string;
  aliases: string[];
  defaultGrams: number;
  defaultUnitLabel: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  itemsSnapshot: string | null;
  isFavorite: boolean;
  usageCount: number;
  lastUsedAt: string;
  updatedAt: string;
};

export type DayPayload = {
  settings: UserSettings;
  todayDate: string;
  targetDate: string;
  isClosed: boolean;
  summary: WeeklyCalorieSummary;
  proteinConsumed: number;
  carbsConsumed: number;
  fatConsumed: number;
  hydrationTotalMl: number;
  hydrationLogs: HydrationLogRecord[];
  meals: MealRecord[];
};

export type MealItemInput = {
  id?: string;
  name: string;
  grams: number;
  baseGrams?: number;
  calories: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  kcalPer100g?: number;
  proteinPer100g?: number;
  carbsPer100g?: number;
  fatPer100g?: number;
  contextItemId?: string | null;
  wasUserEdited?: boolean;
  saveToContext?: boolean;
  defaultUnitLabel?: string | null;
};
