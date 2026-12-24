-- Compañero — Migration 0002: Isolamento multi-usuário interno (sem UI de cadastro)
-- Adiciona a tabela `users` (com seed do usuário padrão 'owner') e isola todas as
-- tabelas por `user_id` para permitir provisionar novos usuários via SQL no D1 no futuro.

PRAGMA foreign_keys = OFF;

-- 1. Tabela interna de usuários
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  pin_hash TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO users (id, display_name, is_active)
VALUES ('owner', 'Principal', 1);

-- 2. Reconstruir `user_settings` com `user_id` como PRIMARY KEY
CREATE TABLE user_settings_new (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  daily_calorie_goal INTEGER NOT NULL DEFAULT 1750,
  daily_protein_goal INTEGER NOT NULL DEFAULT 120,
  daily_water_goal_ml INTEGER NOT NULL DEFAULT 2500,
  min_floor_ratio REAL NOT NULL DEFAULT 0.75 CHECK (min_floor_ratio >= 0.70 AND min_floor_ratio <= 0.85),
  bonus_cap_ratio REAL NOT NULL DEFAULT 0.20 CHECK (bonus_cap_ratio >= 0.10 AND bonus_cap_ratio <= 0.30),
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO user_settings_new (
  user_id, daily_calorie_goal, daily_protein_goal, daily_water_goal_ml,
  min_floor_ratio, bonus_cap_ratio, timezone, updated_at
)
SELECT
  'owner', daily_calorie_goal, daily_protein_goal, daily_water_goal_ml,
  min_floor_ratio, bonus_cap_ratio, timezone, updated_at
FROM user_settings;

INSERT OR IGNORE INTO user_settings_new (user_id) VALUES ('owner');

DROP TABLE user_settings;
ALTER TABLE user_settings_new RENAME TO user_settings;

-- 3. Reconstruir `personal_context` isolado por `user_id`
CREATE TABLE personal_context_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'owner' REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'item' CHECK (kind IN ('item', 'meal')),
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  default_grams REAL NOT NULL CHECK (default_grams > 0),
  default_unit_label TEXT,
  calories INTEGER NOT NULL CHECK (calories >= 0),
  protein REAL NOT NULL DEFAULT 0 CHECK (protein >= 0),
  carbs REAL NOT NULL DEFAULT 0 CHECK (carbs >= 0),
  fat REAL NOT NULL DEFAULT 0 CHECK (fat >= 0),
  items_snapshot TEXT,
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
  usage_count INTEGER NOT NULL DEFAULT 1 CHECK (usage_count >= 0),
  last_used_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, normalized_name)
);

INSERT INTO personal_context_new (
  id, user_id, kind, name, normalized_name, aliases, default_grams, default_unit_label,
  calories, protein, carbs, fat, items_snapshot, is_favorite, usage_count, last_used_at, updated_at
)
SELECT
  id, 'owner', kind, name, normalized_name, aliases, default_grams, default_unit_label,
  calories, protein, carbs, fat, items_snapshot, is_favorite, usage_count, last_used_at, updated_at
FROM personal_context;

DROP TABLE personal_context;
ALTER TABLE personal_context_new RENAME TO personal_context;

CREATE INDEX IF NOT EXISTS idx_personal_context_user_rank
  ON personal_context (user_id, is_favorite DESC, usage_count DESC, last_used_at DESC);

-- 4. Reconstruir `meals` isolado por `user_id`
CREATE TABLE meals_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'owner' REFERENCES users(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  logged_at TEXT NOT NULL DEFAULT (datetime('now')),
  label TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('photo', 'text', 'quick')),
  raw_input TEXT,
  fraction_numerator INTEGER NOT NULL DEFAULT 1 CHECK (fraction_numerator > 0),
  fraction_denominator INTEGER NOT NULL DEFAULT 1 CHECK (fraction_denominator > 0),
  fraction_multiplier REAL NOT NULL DEFAULT 1.0 CHECK (fraction_multiplier > 0),
  photo_r2_key TEXT,
  total_calories INTEGER NOT NULL DEFAULT 0 CHECK (total_calories >= 0),
  total_protein REAL NOT NULL DEFAULT 0 CHECK (total_protein >= 0),
  total_carbs REAL NOT NULL DEFAULT 0 CHECK (total_carbs >= 0),
  total_fat REAL NOT NULL DEFAULT 0 CHECK (total_fat >= 0),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO meals_new (
  id, user_id, local_date, logged_at, label, source, raw_input,
  fraction_numerator, fraction_denominator, fraction_multiplier, photo_r2_key,
  total_calories, total_protein, total_carbs, total_fat, created_at, updated_at
)
SELECT
  id, 'owner', local_date, logged_at, label, source, raw_input,
  fraction_numerator, fraction_denominator, fraction_multiplier, photo_r2_key,
  total_calories, total_protein, total_carbs, total_fat, created_at, updated_at
FROM meals;

DROP TABLE meals;
ALTER TABLE meals_new RENAME TO meals;

CREATE INDEX IF NOT EXISTS idx_meals_user_date
  ON meals (user_id, local_date, logged_at);

-- 5. Reconstruir `meal_items` isolado por `user_id`
CREATE TABLE meal_items_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'owner' REFERENCES users(id) ON DELETE CASCADE,
  meal_id TEXT NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  grams REAL NOT NULL CHECK (grams >= 0),
  base_grams REAL NOT NULL CHECK (base_grams >= 0),
  calories INTEGER NOT NULL CHECK (calories >= 0),
  protein REAL NOT NULL DEFAULT 0 CHECK (protein >= 0),
  carbs REAL NOT NULL DEFAULT 0 CHECK (carbs >= 0),
  fat REAL NOT NULL DEFAULT 0 CHECK (fat >= 0),
  kcal_per_100g REAL NOT NULL DEFAULT 0 CHECK (kcal_per_100g >= 0),
  protein_per_100g REAL NOT NULL DEFAULT 0 CHECK (protein_per_100g >= 0),
  carbs_per_100g REAL NOT NULL DEFAULT 0 CHECK (carbs_per_100g >= 0),
  fat_per_100g REAL NOT NULL DEFAULT 0 CHECK (fat_per_100g >= 0),
  context_item_id TEXT REFERENCES personal_context(id) ON DELETE SET NULL,
  was_user_edited INTEGER NOT NULL DEFAULT 0 CHECK (was_user_edited IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT INTO meal_items_new (
  id, user_id, meal_id, name, grams, base_grams, calories, protein, carbs, fat,
  kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g,
  context_item_id, was_user_edited, sort_order
)
SELECT
  id, 'owner', meal_id, name, grams, base_grams, calories, protein, carbs, fat,
  kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g,
  context_item_id, was_user_edited, sort_order
FROM meal_items;

DROP TABLE meal_items;
ALTER TABLE meal_items_new RENAME TO meal_items;

CREATE INDEX IF NOT EXISTS idx_meal_items_user_meal
  ON meal_items (user_id, meal_id, sort_order);

-- 6. Reconstruir `hydration_logs` isolado por `user_id`
CREATE TABLE hydration_logs_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT 'owner' REFERENCES users(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  amount_ml INTEGER NOT NULL CHECK (amount_ml > 0),
  logged_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO hydration_logs_new (id, user_id, local_date, amount_ml, logged_at)
SELECT id, 'owner', local_date, amount_ml, logged_at
FROM hydration_logs;

DROP TABLE hydration_logs;
ALTER TABLE hydration_logs_new RENAME TO hydration_logs;

CREATE INDEX IF NOT EXISTS idx_hydration_user_date
  ON hydration_logs (user_id, local_date, logged_at);

-- 7. Reconstruir `daily_status` com PRIMARY KEY composta (user_id, local_date)
CREATE TABLE daily_status_new (
  user_id TEXT NOT NULL DEFAULT 'owner' REFERENCES users(id) ON DELETE CASCADE,
  local_date TEXT NOT NULL,
  is_closed INTEGER NOT NULL DEFAULT 0 CHECK (is_closed IN (0, 1)),
  closed_at TEXT,
  PRIMARY KEY (user_id, local_date)
);

INSERT INTO daily_status_new (user_id, local_date, is_closed, closed_at)
SELECT 'owner', local_date, is_closed, closed_at
FROM daily_status;

DROP TABLE daily_status;
ALTER TABLE daily_status_new RENAME TO daily_status;

PRAGMA foreign_keys = ON;
