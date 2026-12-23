import {
  calculateWeeklyCalorieSummary,
  DEFAULT_BONUS_CAP_RATIO,
  DEFAULT_DAILY_CALORIE_GOAL,
  DEFAULT_DAILY_PROTEIN_GOAL,
  DEFAULT_DAILY_WATER_GOAL_ML,
  DEFAULT_MIN_FLOOR_RATIO
} from "@/lib/calories";
import {
  DEFAULT_TIMEZONE,
  getLocalDateString,
  getWeekBounds,
  isValidLocalDate
} from "@/lib/date";
import type {
  DayPayload,
  HydrationLogRecord,
  MealItemInput,
  MealItemRecord,
  MealRecord,
  MealSource,
  PersonalContextRecord,
  UserSettings
} from "@/lib/types";

type UserSettingsRow = {
  user_id: string;
  daily_calorie_goal: number;
  daily_protein_goal: number;
  daily_water_goal_ml: number;
  min_floor_ratio: number;
  bonus_cap_ratio: number;
  timezone: string;
  updated_at: string;
};

type MealRow = {
  id: string;
  local_date: string;
  logged_at: string;
  label: string;
  source: MealSource;
  raw_input: string | null;
  fraction_numerator: number;
  fraction_denominator: number;
  fraction_multiplier: number;
  photo_r2_key: string | null;
  total_calories: number;
  total_protein: number;
  total_carbs: number;
  total_fat: number;
};

type MealItemRow = {
  id: string;
  meal_id: string;
  name: string;
  grams: number;
  base_grams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  kcal_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  context_item_id: string | null;
  was_user_edited: number;
  sort_order: number;
};

type HydrationRow = {
  id: string;
  local_date: string;
  amount_ml: number;
  logged_at: string;
};

type DailyStatusRow = {
  local_date: string;
  is_closed: number;
};

type WeekCalorieRow = {
  local_date: string;
  total_calories: number;
};

type PersonalContextRow = {
  id: string;
  kind: "item" | "meal";
  name: string;
  normalized_name: string;
  aliases: string;
  default_grams: number;
  default_unit_label: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  items_snapshot: string | null;
  is_favorite: number;
  usage_count: number;
  last_used_at: string;
  updated_at: string;
};

function round1(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(0, value) * 10) / 10;
}

function roundInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

export function normalizeFoodName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function mapSettings(row: UserSettingsRow): UserSettings {
  return {
    userId: row.user_id,
    dailyCalorieGoal: row.daily_calorie_goal,
    dailyProteinGoal: row.daily_protein_goal,
    dailyWaterGoalMl: row.daily_water_goal_ml,
    minFloorRatio: row.min_floor_ratio,
    bonusCapRatio: row.bonus_cap_ratio,
    timezone: row.timezone || DEFAULT_TIMEZONE,
    updatedAt: row.updated_at
  };
}

function mapMealItem(row: MealItemRow): MealItemRecord {
  return {
    id: row.id,
    mealId: row.meal_id,
    name: row.name,
    grams: row.grams,
    baseGrams: row.base_grams,
    calories: row.calories,
    protein: row.protein,
    carbs: row.carbs,
    fat: row.fat,
    kcalPer100g: row.kcal_per_100g,
    proteinPer100g: row.protein_per_100g,
    carbsPer100g: row.carbs_per_100g,
    fatPer100g: row.fat_per_100g,
    contextItemId: row.context_item_id,
    wasUserEdited: row.was_user_edited === 1,
    sortOrder: row.sort_order
  };
}

function mapContextRow(row: PersonalContextRow): PersonalContextRecord {
  let aliases: string[] = [];
  try {
    const parsed = JSON.parse(row.aliases);
    if (Array.isArray(parsed)) {
      aliases = parsed.filter((v): v is string => typeof v === "string");
    }
  } catch {
    aliases = [];
  }

  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    normalizedName: row.normalized_name,
    aliases,
    defaultGrams: row.default_grams,
    defaultUnitLabel: row.default_unit_label,
    calories: row.calories,
    protein: row.protein,
    carbs: row.carbs,
    fat: row.fat,
    itemsSnapshot: row.items_snapshot,
    isFavorite: row.is_favorite === 1,
    usageCount: row.usage_count,
    lastUsedAt: row.last_used_at,
    updatedAt: row.updated_at
  };
}

/**
 * Garante que o usuário e suas configurações padrão existam no D1.
 */
export async function ensureUserSettings(
  db: D1Database,
  userId: string
): Promise<UserSettings> {
  const existing = await db
    .prepare(
      `SELECT user_id, daily_calorie_goal, daily_protein_goal, daily_water_goal_ml,
              min_floor_ratio, bonus_cap_ratio, timezone, updated_at
       FROM user_settings
       WHERE user_id = ?`
    )
    .bind(userId)
    .first<UserSettingsRow>();

  if (existing) {
    return mapSettings(existing);
  }

  // Garante existência na tabela users caso ainda não tenha settings
  await db
    .prepare(
      `INSERT OR IGNORE INTO users (id, display_name, is_active)
       VALUES (?, ?, 1)`
    )
    .bind(userId, userId === "owner" ? "Principal" : userId)
    .run();

  await db
    .prepare(
      `INSERT OR IGNORE INTO user_settings (
         user_id, daily_calorie_goal, daily_protein_goal, daily_water_goal_ml,
         min_floor_ratio, bonus_cap_ratio, timezone
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      userId,
      DEFAULT_DAILY_CALORIE_GOAL,
      DEFAULT_DAILY_PROTEIN_GOAL,
      DEFAULT_DAILY_WATER_GOAL_ML,
      DEFAULT_MIN_FLOOR_RATIO,
      DEFAULT_BONUS_CAP_RATIO,
      DEFAULT_TIMEZONE
    )
    .run();

  const created = await db
    .prepare(
      `SELECT user_id, daily_calorie_goal, daily_protein_goal, daily_water_goal_ml,
              min_floor_ratio, bonus_cap_ratio, timezone, updated_at
       FROM user_settings
       WHERE user_id = ?`
    )
    .bind(userId)
    .first<UserSettingsRow>();

  if (!created) {
    throw new Error("Could not initialize user settings.");
  }

  return mapSettings(created);
}

export async function updateUserSettings(
  db: D1Database,
  userId: string,
  patch: Partial<{
    dailyCalorieGoal: number;
    dailyProteinGoal: number;
    dailyWaterGoalMl: number;
    minFloorRatio: number;
    bonusCapRatio: number;
    timezone: string;
  }>
): Promise<UserSettings> {
  const current = await ensureUserSettings(db, userId);

  const dailyCalorieGoal =
    patch.dailyCalorieGoal !== undefined
      ? Math.min(8000, Math.max(800, roundInt(patch.dailyCalorieGoal)))
      : current.dailyCalorieGoal;

  const dailyProteinGoal =
    patch.dailyProteinGoal !== undefined
      ? Math.min(400, Math.max(20, roundInt(patch.dailyProteinGoal)))
      : current.dailyProteinGoal;

  const dailyWaterGoalMl =
    patch.dailyWaterGoalMl !== undefined
      ? Math.min(10000, Math.max(500, roundInt(patch.dailyWaterGoalMl)))
      : current.dailyWaterGoalMl;

  const minFloorRatio =
    patch.minFloorRatio !== undefined
      ? Math.min(0.85, Math.max(0.7, Number(patch.minFloorRatio)))
      : current.minFloorRatio;

  const bonusCapRatio =
    patch.bonusCapRatio !== undefined
      ? Math.min(0.3, Math.max(0.1, Number(patch.bonusCapRatio)))
      : current.bonusCapRatio;

  let timezone = current.timezone;
  if (typeof patch.timezone === "string" && patch.timezone.trim()) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: patch.timezone.trim() }).format(
        new Date(0)
      );
      timezone = patch.timezone.trim();
    } catch {
      // Mantém timezone anterior se inválido
    }
  }

  await db
    .prepare(
      `UPDATE user_settings
       SET daily_calorie_goal = ?,
           daily_protein_goal = ?,
           daily_water_goal_ml = ?,
           min_floor_ratio = ?,
           bonus_cap_ratio = ?,
           timezone = ?,
           updated_at = datetime('now')
       WHERE user_id = ?`
    )
    .bind(
      dailyCalorieGoal,
      dailyProteinGoal,
      dailyWaterGoalMl,
      minFloorRatio,
      bonusCapRatio,
      timezone,
      userId
    )
    .run();

  return ensureUserSettings(db, userId);
}

export async function getDayPayload(
  db: D1Database,
  userId: string,
  requestedDate?: string | null
): Promise<DayPayload> {
  const settings = await ensureUserSettings(db, userId);
  const todayDate = getLocalDateString(new Date(), settings.timezone);
  const targetDate =
    requestedDate && isValidLocalDate(requestedDate) ? requestedDate : todayDate;

  const week = getWeekBounds(targetDate);

  const [weekMealsRes, weekStatusRes, dayMealsRes, dayItemsRes, hydrationRes] =
    await Promise.all([
      db
        .prepare(
          `SELECT local_date, SUM(total_calories) AS total_calories
           FROM meals
           WHERE user_id = ? AND local_date >= ? AND local_date <= ?
           GROUP BY local_date`
        )
        .bind(userId, week.start, week.end)
        .all<WeekCalorieRow>(),
      db
        .prepare(
          `SELECT local_date, is_closed
           FROM daily_status
           WHERE user_id = ? AND local_date >= ? AND local_date <= ?`
        )
        .bind(userId, week.start, week.end)
        .all<DailyStatusRow>(),
      db
        .prepare(
          `SELECT id, local_date, logged_at, label, source, raw_input,
                  fraction_numerator, fraction_denominator, fraction_multiplier,
                  photo_r2_key, total_calories, total_protein, total_carbs, total_fat
           FROM meals
           WHERE user_id = ? AND local_date = ?
           ORDER BY logged_at ASC, created_at ASC`
        )
        .bind(userId, targetDate)
        .all<MealRow>(),
      db
        .prepare(
          `SELECT mi.id, mi.meal_id, mi.name, mi.grams, mi.base_grams,
                  mi.calories, mi.protein, mi.carbs, mi.fat,
                  mi.kcal_per_100g, mi.protein_per_100g, mi.carbs_per_100g, mi.fat_per_100g,
                  mi.context_item_id, mi.was_user_edited, mi.sort_order
           FROM meal_items mi
           INNER JOIN meals m ON m.id = mi.meal_id
           WHERE mi.user_id = ? AND m.user_id = ? AND m.local_date = ?
           ORDER BY mi.sort_order ASC`
        )
        .bind(userId, userId, targetDate)
        .all<MealItemRow>(),
      db
        .prepare(
          `SELECT id, local_date, amount_ml, logged_at
           FROM hydration_logs
           WHERE user_id = ? AND local_date = ?
           ORDER BY logged_at DESC`
        )
        .bind(userId, targetDate)
        .all<HydrationRow>()
    ]);

  const caloriesByDate = new Map<string, number>();
  for (const row of weekMealsRes.results ?? []) {
    caloriesByDate.set(row.local_date, Number(row.total_calories) || 0);
  }

  const closedByDate = new Map<string, boolean>();
  for (const row of weekStatusRes.results ?? []) {
    closedByDate.set(row.local_date, row.is_closed === 1);
  }

  const weekLogs = week.dates.map((localDate) => ({
    localDate,
    consumedCalories: caloriesByDate.get(localDate) ?? 0,
    isClosed: closedByDate.get(localDate) ?? false
  }));

  const summary = calculateWeeklyCalorieSummary({
    settings: {
      dailyCalorieGoal: settings.dailyCalorieGoal,
      minFloorRatio: settings.minFloorRatio,
      bonusCapRatio: settings.bonusCapRatio
    },
    targetDate,
    todayDate,
    logs: weekLogs
  });

  const itemsByMeal = new Map<string, MealItemRecord[]>();
  for (const row of dayItemsRes.results ?? []) {
    const mapped = mapMealItem(row);
    const list = itemsByMeal.get(mapped.mealId);
    if (list) {
      list.push(mapped);
    } else {
      itemsByMeal.set(mapped.mealId, [mapped]);
    }
  }

  const meals: MealRecord[] = (dayMealsRes.results ?? []).map((row) => ({
    id: row.id,
    localDate: row.local_date,
    loggedAt: row.logged_at,
    label: row.label,
    source: row.source,
    rawInput: row.raw_input,
    fractionNumerator: row.fraction_numerator,
    fractionDenominator: row.fraction_denominator,
    fractionMultiplier: row.fraction_multiplier,
    photoR2Key: row.photo_r2_key,
    totalCalories: row.total_calories,
    totalProtein: row.total_protein,
    totalCarbs: row.total_carbs,
    totalFat: row.total_fat,
    items: itemsByMeal.get(row.id) ?? []
  }));

  const proteinConsumed = round1(
    meals.reduce((acc, m) => acc + (m.totalProtein || 0), 0)
  );
  const carbsConsumed = round1(
    meals.reduce((acc, m) => acc + (m.totalCarbs || 0), 0)
  );
  const fatConsumed = round1(
    meals.reduce((acc, m) => acc + (m.totalFat || 0), 0)
  );

  const hydrationLogs: HydrationLogRecord[] = (hydrationRes.results ?? []).map(
    (row) => ({
      id: row.id,
      localDate: row.local_date,
      amountMl: row.amount_ml,
      loggedAt: row.logged_at
    })
  );

  const hydrationTotalMl = hydrationLogs.reduce((acc, h) => acc + h.amountMl, 0);

  return {
    settings,
    todayDate,
    targetDate,
    isClosed: closedByDate.get(targetDate) ?? false,
    summary,
    proteinConsumed,
    carbsConsumed,
    fatConsumed,
    hydrationTotalMl,
    hydrationLogs,
    meals
  };
}

export async function setDayClosed(
  db: D1Database,
  userId: string,
  localDate: string,
  isClosed: boolean
): Promise<{ localDate: string; isClosed: boolean }> {
  await ensureUserSettings(db, userId);

  await db
    .prepare(
      `INSERT INTO daily_status (user_id, local_date, is_closed, closed_at)
       VALUES (?, ?, ?, CASE WHEN ? = 1 THEN datetime('now') ELSE NULL END)
       ON CONFLICT(user_id, local_date) DO UPDATE SET
         is_closed = excluded.is_closed,
         closed_at = excluded.closed_at`
    )
    .bind(userId, localDate, isClosed ? 1 : 0, isClosed ? 1 : 0)
    .run();

  return { localDate, isClosed };
}

function prepareNormalizedItems(
  items: MealItemInput[],
  fractionMultiplier: number,
  markEditedDefault: boolean
) {
  const safeMult = fractionMultiplier > 0 ? fractionMultiplier : 1;

  return items.map((item, index) => {
    const name = item.name.trim() || "Alimento";
    const grams = round1(Math.max(0, item.grams));
    const baseGrams =
      item.baseGrams !== undefined && item.baseGrams > 0
        ? round1(item.baseGrams)
        : round1(grams / safeMult);
    const calories = roundInt(item.calories);
    const protein = round1(item.protein ?? 0);
    const carbs = round1(item.carbs ?? 0);
    const fat = round1(item.fat ?? 0);

    const kcalPer100g =
      item.kcalPer100g !== undefined && item.kcalPer100g >= 0
        ? round1(item.kcalPer100g)
        : grams > 0
          ? round1((calories * 100) / grams)
          : 0;
    const proteinPer100g =
      item.proteinPer100g !== undefined && item.proteinPer100g >= 0
        ? round1(item.proteinPer100g)
        : grams > 0
          ? round1((protein * 100) / grams)
          : 0;
    const carbsPer100g =
      item.carbsPer100g !== undefined && item.carbsPer100g >= 0
        ? round1(item.carbsPer100g)
        : grams > 0
          ? round1((carbs * 100) / grams)
          : 0;
    const fatPer100g =
      item.fatPer100g !== undefined && item.fatPer100g >= 0
        ? round1(item.fatPer100g)
        : grams > 0
          ? round1((fat * 100) / grams)
          : 0;

    return {
      id: item.id || crypto.randomUUID(),
      name,
      grams,
      baseGrams,
      calories,
      protein,
      carbs,
      fat,
      kcalPer100g,
      proteinPer100g,
      carbsPer100g,
      fatPer100g,
      contextItemId: item.contextItemId ?? null,
      wasUserEdited: item.wasUserEdited ?? markEditedDefault,
      saveToContext: Boolean(item.saveToContext),
      defaultUnitLabel: item.defaultUnitLabel ?? null,
      sortOrder: index
    };
  });
}

export async function createMeal(
  db: D1Database,
  userId: string,
  input: {
    localDate?: string;
    label: string;
    source: MealSource;
    rawInput?: string | null;
    fractionNumerator?: number;
    fractionDenominator?: number;
    photoR2Key?: string | null;
    items: MealItemInput[];
  }
): Promise<MealRecord> {
  const settings = await ensureUserSettings(db, userId);
  const localDate =
    input.localDate && isValidLocalDate(input.localDate)
      ? input.localDate
      : getLocalDateString(new Date(), settings.timezone);

  const num = Math.max(1, roundInt(input.fractionNumerator ?? 1));
  const den = Math.max(1, roundInt(input.fractionDenominator ?? 1));
  const multiplier = num / den;

  const normalizedItems = prepareNormalizedItems(input.items, multiplier, false);
  const totalCalories = normalizedItems.reduce((sum, i) => sum + i.calories, 0);
  const totalProtein = round1(normalizedItems.reduce((sum, i) => sum + i.protein, 0));
  const totalCarbs = round1(normalizedItems.reduce((sum, i) => sum + i.carbs, 0));
  const totalFat = round1(normalizedItems.reduce((sum, i) => sum + i.fat, 0));

  const mealId = crypto.randomUUID();
  const loggedAt = new Date().toISOString();
  const label = input.label.trim() || "Refeição";

  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO meals (
           id, user_id, local_date, logged_at, label, source, raw_input,
           fraction_numerator, fraction_denominator, fraction_multiplier,
           photo_r2_key, total_calories, total_protein, total_carbs, total_fat
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        mealId,
        userId,
        localDate,
        loggedAt,
        label,
        input.source,
        input.rawInput ?? null,
        num,
        den,
        multiplier,
        input.photoR2Key ?? null,
        totalCalories,
        totalProtein,
        totalCarbs,
        totalFat
      )
  ];

  for (const item of normalizedItems) {
    statements.push(
      db
        .prepare(
          `INSERT INTO meal_items (
             id, user_id, meal_id, name, grams, base_grams,
             calories, protein, carbs, fat,
             kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g,
             context_item_id, was_user_edited, sort_order
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          item.id,
          userId,
          mealId,
          item.name,
          item.grams,
          item.baseGrams,
          item.calories,
          item.protein,
          item.carbs,
          item.fat,
          item.kcalPer100g,
          item.proteinPer100g,
          item.carbsPer100g,
          item.fatPer100g,
          item.contextItemId,
          item.wasUserEdited ? 1 : 0,
          item.sortOrder
        )
    );

    if (item.contextItemId) {
      statements.push(
        db
          .prepare(
            `UPDATE personal_context
             SET usage_count = usage_count + 1,
                 last_used_at = datetime('now'),
                 updated_at = datetime('now')
             WHERE id = ? AND user_id = ?`
          )
          .bind(item.contextItemId, userId)
      );
    }
  }

  await db.batch(statements);

  // Salvar itens marcados para o Banco de Contexto Pessoal
  for (const item of normalizedItems) {
    if (item.saveToContext) {
      await upsertPersonalContext(db, userId, {
        name: item.name,
        defaultGrams: Math.max(1, item.grams || 100),
        defaultUnitLabel: item.defaultUnitLabel,
        calories: item.calories,
        protein: item.protein,
        carbs: item.carbs,
        fat: item.fat
      });
    }
  }

  return {
    id: mealId,
    localDate,
    loggedAt,
    label,
    source: input.source,
    rawInput: input.rawInput ?? null,
    fractionNumerator: num,
    fractionDenominator: den,
    fractionMultiplier: multiplier,
    photoR2Key: input.photoR2Key ?? null,
    totalCalories,
    totalProtein,
    totalCarbs,
    totalFat,
    items: normalizedItems.map((i) => ({
      id: i.id,
      mealId,
      name: i.name,
      grams: i.grams,
      baseGrams: i.baseGrams,
      calories: i.calories,
      protein: i.protein,
      carbs: i.carbs,
      fat: i.fat,
      kcalPer100g: i.kcalPer100g,
      proteinPer100g: i.proteinPer100g,
      carbsPer100g: i.carbsPer100g,
      fatPer100g: i.fatPer100g,
      contextItemId: i.contextItemId,
      wasUserEdited: i.wasUserEdited,
      sortOrder: i.sortOrder
    }))
  };
}

export async function updateMeal(
  db: D1Database,
  userId: string,
  mealId: string,
  patch: {
    label?: string;
    fractionNumerator?: number;
    fractionDenominator?: number;
    items?: MealItemInput[];
  }
): Promise<MealRecord | null> {
  const existing = await db
    .prepare(
      `SELECT id, local_date, logged_at, label, source, raw_input,
              fraction_numerator, fraction_denominator, fraction_multiplier,
              photo_r2_key, total_calories, total_protein, total_carbs, total_fat
       FROM meals
       WHERE id = ? AND user_id = ?`
    )
    .bind(mealId, userId)
    .first<MealRow>();

  if (!existing) {
    return null;
  }

  const label = patch.label?.trim() || existing.label;
  const num = Math.max(
    1,
    roundInt(patch.fractionNumerator ?? existing.fraction_numerator)
  );
  const den = Math.max(
    1,
    roundInt(patch.fractionDenominator ?? existing.fraction_denominator)
  );
  const multiplier = num / den;

  if (patch.items && patch.items.length > 0) {
    const normalizedItems = prepareNormalizedItems(patch.items, multiplier, true);
    const totalCalories = normalizedItems.reduce((sum, i) => sum + i.calories, 0);
    const totalProtein = round1(
      normalizedItems.reduce((sum, i) => sum + i.protein, 0)
    );
    const totalCarbs = round1(normalizedItems.reduce((sum, i) => sum + i.carbs, 0));
    const totalFat = round1(normalizedItems.reduce((sum, i) => sum + i.fat, 0));

    const statements: D1PreparedStatement[] = [
      db
        .prepare(
          `UPDATE meals
           SET label = ?,
               fraction_numerator = ?,
               fraction_denominator = ?,
               fraction_multiplier = ?,
               total_calories = ?,
               total_protein = ?,
               total_carbs = ?,
               total_fat = ?,
               updated_at = datetime('now')
           WHERE id = ? AND user_id = ?`
        )
        .bind(
          label,
          num,
          den,
          multiplier,
          totalCalories,
          totalProtein,
          totalCarbs,
          totalFat,
          mealId,
          userId
        ),
      db
        .prepare(`DELETE FROM meal_items WHERE meal_id = ? AND user_id = ?`)
        .bind(mealId, userId)
    ];

    for (const item of normalizedItems) {
      statements.push(
        db
          .prepare(
            `INSERT INTO meal_items (
               id, user_id, meal_id, name, grams, base_grams,
               calories, protein, carbs, fat,
               kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g,
               context_item_id, was_user_edited, sort_order
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
          )
          .bind(
            item.id,
            userId,
            mealId,
            item.name,
            item.grams,
            item.baseGrams,
            item.calories,
            item.protein,
            item.carbs,
            item.fat,
            item.kcalPer100g,
            item.proteinPer100g,
            item.carbsPer100g,
            item.fatPer100g,
            item.contextItemId,
            item.sortOrder
          )
      );
    }

    await db.batch(statements);

    for (const item of normalizedItems) {
      if (item.saveToContext) {
        await upsertPersonalContext(db, userId, {
          name: item.name,
          defaultGrams: Math.max(1, item.grams || 100),
          defaultUnitLabel: item.defaultUnitLabel,
          calories: item.calories,
          protein: item.protein,
          carbs: item.carbs,
          fat: item.fat
        });
      }
    }

    return {
      id: existing.id,
      localDate: existing.local_date,
      loggedAt: existing.logged_at,
      label,
      source: existing.source,
      rawInput: existing.raw_input,
      fractionNumerator: num,
      fractionDenominator: den,
      fractionMultiplier: multiplier,
      photoR2Key: existing.photo_r2_key,
      totalCalories,
      totalProtein,
      totalCarbs,
      totalFat,
      items: normalizedItems.map((i) => ({
        id: i.id,
        mealId,
        name: i.name,
        grams: i.grams,
        baseGrams: i.baseGrams,
        calories: i.calories,
        protein: i.protein,
        carbs: i.carbs,
        fat: i.fat,
        kcalPer100g: i.kcalPer100g,
        proteinPer100g: i.proteinPer100g,
        carbsPer100g: i.carbsPer100g,
        fatPer100g: i.fatPer100g,
        contextItemId: i.contextItemId,
        wasUserEdited: true,
        sortOrder: i.sortOrder
      }))
    };
  }

  await db
    .prepare(
      `UPDATE meals
       SET label = ?,
           fraction_numerator = ?,
           fraction_denominator = ?,
           fraction_multiplier = ?,
           updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    )
    .bind(label, num, den, multiplier, mealId, userId)
    .run();

  const itemsRes = await db
    .prepare(
      `SELECT id, meal_id, name, grams, base_grams, calories, protein, carbs, fat,
              kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g,
              context_item_id, was_user_edited, sort_order
       FROM meal_items
       WHERE meal_id = ? AND user_id = ?
       ORDER BY sort_order ASC`
    )
    .bind(mealId, userId)
    .all<MealItemRow>();

  return {
    id: existing.id,
    localDate: existing.local_date,
    loggedAt: existing.logged_at,
    label,
    source: existing.source,
    rawInput: existing.raw_input,
    fractionNumerator: num,
    fractionDenominator: den,
    fractionMultiplier: multiplier,
    photoR2Key: existing.photo_r2_key,
    totalCalories: existing.total_calories,
    totalProtein: existing.total_protein,
    totalCarbs: existing.total_carbs,
    totalFat: existing.total_fat,
    items: (itemsRes.results ?? []).map(mapMealItem)
  };
}

export async function deleteMeal(
  db: D1Database,
  userId: string,
  mealId: string
): Promise<boolean> {
  await db
    .prepare(`DELETE FROM meal_items WHERE meal_id = ? AND user_id = ?`)
    .bind(mealId, userId)
    .run();
  const res = await db
    .prepare(`DELETE FROM meals WHERE id = ? AND user_id = ?`)
    .bind(mealId, userId)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

export async function addHydration(
  db: D1Database,
  userId: string,
  amountMl: number,
  requestedDate?: string
): Promise<HydrationLogRecord> {
  const settings = await ensureUserSettings(db, userId);
  const localDate =
    requestedDate && isValidLocalDate(requestedDate)
      ? requestedDate
      : getLocalDateString(new Date(), settings.timezone);

  const safeAmount = Math.min(3000, Math.max(50, roundInt(amountMl)));
  const id = crypto.randomUUID();
  const loggedAt = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO hydration_logs (id, user_id, local_date, amount_ml, logged_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .bind(id, userId, localDate, safeAmount, loggedAt)
    .run();

  return {
    id,
    localDate,
    amountMl: safeAmount,
    loggedAt
  };
}

export async function deleteHydration(
  db: D1Database,
  userId: string,
  hydrationId: string
): Promise<boolean> {
  const res = await db
    .prepare(`DELETE FROM hydration_logs WHERE id = ? AND user_id = ?`)
    .bind(hydrationId, userId)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}

export async function listPersonalContext(
  db: D1Database,
  userId: string,
  query?: string | null
): Promise<PersonalContextRecord[]> {
  await ensureUserSettings(db, userId);
  const normalizedQuery = query ? normalizeFoodName(query) : "";

  if (!normalizedQuery) {
    const res = await db
      .prepare(
        `SELECT id, kind, name, normalized_name, aliases, default_grams,
                default_unit_label, calories, protein, carbs, fat,
                items_snapshot, is_favorite, usage_count, last_used_at, updated_at
         FROM personal_context
         WHERE user_id = ?
         ORDER BY is_favorite DESC, usage_count DESC, last_used_at DESC
         LIMIT 100`
      )
      .bind(userId)
      .all<PersonalContextRow>();
    return (res.results ?? []).map(mapContextRow);
  }

  const pattern = `%${normalizedQuery}%`;
  const res = await db
    .prepare(
      `SELECT id, kind, name, normalized_name, aliases, default_grams,
              default_unit_label, calories, protein, carbs, fat,
              items_snapshot, is_favorite, usage_count, last_used_at, updated_at
       FROM personal_context
       WHERE user_id = ?
         AND (normalized_name LIKE ? OR lower(aliases) LIKE ?)
       ORDER BY is_favorite DESC, usage_count DESC, last_used_at DESC
       LIMIT 50`
    )
    .bind(userId, pattern, pattern)
    .all<PersonalContextRow>();

  return (res.results ?? []).map(mapContextRow);
}

export async function upsertPersonalContext(
  db: D1Database,
  userId: string,
  input: {
    kind?: "item" | "meal";
    name: string;
    aliases?: string[];
    defaultGrams: number;
    defaultUnitLabel?: string | null;
    calories: number;
    protein?: number;
    carbs?: number;
    fat?: number;
    itemsSnapshot?: string | null;
    isFavorite?: boolean;
  }
): Promise<PersonalContextRecord> {
  await ensureUserSettings(db, userId);

  const name = input.name.trim();
  const normalizedName = normalizeFoodName(name);
  const defaultGrams = round1(Math.max(1, input.defaultGrams));
  const calories = roundInt(input.calories);
  const protein = round1(input.protein ?? 0);
  const carbs = round1(input.carbs ?? 0);
  const fat = round1(input.fat ?? 0);
  const aliasesJson = JSON.stringify(
    (input.aliases ?? []).map((a) => a.trim()).filter(Boolean)
  );
  const kind = input.kind === "meal" ? "meal" : "item";

  const existing = await db
    .prepare(
      `SELECT id, is_favorite FROM personal_context
       WHERE user_id = ? AND normalized_name = ?`
    )
    .bind(userId, normalizedName)
    .first<{ id: string; is_favorite: number }>();

  const id = existing?.id ?? crypto.randomUUID();
  const isFavorite =
    input.isFavorite !== undefined
      ? input.isFavorite
        ? 1
        : 0
      : (existing?.is_favorite ?? 0);

  if (existing) {
    await db
      .prepare(
        `UPDATE personal_context
         SET name = ?,
             kind = ?,
             aliases = ?,
             default_grams = ?,
             default_unit_label = ?,
             calories = ?,
             protein = ?,
             carbs = ?,
             fat = ?,
             items_snapshot = COALESCE(?, items_snapshot),
             is_favorite = ?,
             usage_count = usage_count + 1,
             last_used_at = datetime('now'),
             updated_at = datetime('now')
         WHERE id = ? AND user_id = ?`
      )
      .bind(
        name,
        kind,
        aliasesJson,
        defaultGrams,
        input.defaultUnitLabel ?? null,
        calories,
        protein,
        carbs,
        fat,
        input.itemsSnapshot ?? null,
        isFavorite,
        id,
        userId
      )
      .run();
  } else {
    await db
      .prepare(
        `INSERT INTO personal_context (
           id, user_id, kind, name, normalized_name, aliases,
           default_grams, default_unit_label, calories, protein, carbs, fat,
           items_snapshot, is_favorite
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        id,
        userId,
        kind,
        name,
        normalizedName,
        aliasesJson,
        defaultGrams,
        input.defaultUnitLabel ?? null,
        calories,
        protein,
        carbs,
        fat,
        input.itemsSnapshot ?? null,
        isFavorite
      )
      .run();
  }

  const saved = await db
    .prepare(
      `SELECT id, kind, name, normalized_name, aliases, default_grams,
              default_unit_label, calories, protein, carbs, fat,
              items_snapshot, is_favorite, usage_count, last_used_at, updated_at
       FROM personal_context
       WHERE id = ? AND user_id = ?`
    )
    .bind(id, userId)
    .first<PersonalContextRow>();

  if (!saved) {
    throw new Error("Failed to read saved personal context item.");
  }

  return mapContextRow(saved);
}

export async function updatePersonalContext(
  db: D1Database,
  userId: string,
  id: string,
  patch: Partial<{
    name: string;
    defaultGrams: number;
    defaultUnitLabel: string | null;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    isFavorite: boolean;
  }>
): Promise<PersonalContextRecord | null> {
  const existing = await db
    .prepare(
      `SELECT id, kind, name, normalized_name, aliases, default_grams,
              default_unit_label, calories, protein, carbs, fat,
              items_snapshot, is_favorite, usage_count, last_used_at, updated_at
       FROM personal_context
       WHERE id = ? AND user_id = ?`
    )
    .bind(id, userId)
    .first<PersonalContextRow>();

  if (!existing) {
    return null;
  }

  const name = patch.name?.trim() || existing.name;
  const normalizedName = normalizeFoodName(name);
  const defaultGrams =
    patch.defaultGrams !== undefined
      ? round1(Math.max(1, patch.defaultGrams))
      : existing.default_grams;
  const defaultUnitLabel =
    patch.defaultUnitLabel !== undefined
      ? patch.defaultUnitLabel
      : existing.default_unit_label;
  const calories =
    patch.calories !== undefined ? roundInt(patch.calories) : existing.calories;
  const protein =
    patch.protein !== undefined ? round1(patch.protein) : existing.protein;
  const carbs = patch.carbs !== undefined ? round1(patch.carbs) : existing.carbs;
  const fat = patch.fat !== undefined ? round1(patch.fat) : existing.fat;
  const isFavorite =
    patch.isFavorite !== undefined
      ? patch.isFavorite
        ? 1
        : 0
      : existing.is_favorite;

  await db
    .prepare(
      `UPDATE personal_context
       SET name = ?,
           normalized_name = ?,
           default_grams = ?,
           default_unit_label = ?,
           calories = ?,
           protein = ?,
           carbs = ?,
           fat = ?,
           is_favorite = ?,
           updated_at = datetime('now')
       WHERE id = ? AND user_id = ?`
    )
    .bind(
      name,
      normalizedName,
      defaultGrams,
      defaultUnitLabel,
      calories,
      protein,
      carbs,
      fat,
      isFavorite,
      id,
      userId
    )
    .run();

  const updated = await db
    .prepare(
      `SELECT id, kind, name, normalized_name, aliases, default_grams,
              default_unit_label, calories, protein, carbs, fat,
              items_snapshot, is_favorite, usage_count, last_used_at, updated_at
       FROM personal_context
       WHERE id = ? AND user_id = ?`
    )
    .bind(id, userId)
    .first<PersonalContextRow>();

  return updated ? mapContextRow(updated) : null;
}

export async function deletePersonalContext(
  db: D1Database,
  userId: string,
  id: string
): Promise<boolean> {
  const res = await db
    .prepare(`DELETE FROM personal_context WHERE id = ? AND user_id = ?`)
    .bind(id, userId)
    .run();
  return (res.meta?.changes ?? 0) > 0;
}
