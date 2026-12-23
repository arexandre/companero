-- Compañero — Migration 0001: Schema inicial (6 tabelas)
-- Todas as tabelas diárias armazenam `local_date` (YYYY-MM-DD) calculada no fuso
-- configurado em `user_settings.timezone` (padrão: America/Sao_Paulo), garantindo
-- que o dia civil nunca vire às 21h no Brasil mesmo com Workers rodando em UTC.

PRAGMA foreign_keys = ON;

-- 1. Configurações e metas editáveis do usuário (linha única id = 1)
CREATE TABLE IF NOT EXISTS user_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  daily_calorie_goal INTEGER NOT NULL DEFAULT 1750,
  daily_protein_goal INTEGER NOT NULL DEFAULT 120,
  daily_water_goal_ml INTEGER NOT NULL DEFAULT 2500,
  min_floor_ratio REAL NOT NULL DEFAULT 0.75 CHECK (min_floor_ratio >= 0.70 AND min_floor_ratio <= 0.85),
  bonus_cap_ratio REAL NOT NULL DEFAULT 0.20 CHECK (bonus_cap_ratio >= 0.10 AND bonus_cap_ratio <= 0.30),
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO user_settings (id) VALUES (1);

-- 2. Banco de Contexto Pessoal (itens favoritos, refeições salvas e pesos calibrados)
CREATE TABLE IF NOT EXISTS personal_context (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'item' CHECK (kind IN ('item', 'meal')),
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL UNIQUE,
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
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_personal_context_rank
  ON personal_context (is_favorite DESC, usage_count DESC, last_used_at DESC);

-- 3. Refeições do dia (com data civil local e fração da peça inteira)
CREATE TABLE IF NOT EXISTS meals (
  id TEXT PRIMARY KEY,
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

CREATE INDEX IF NOT EXISTS idx_meals_local_date ON meals (local_date, logged_at);

-- 4. Itens individuais de cada refeição (ajuste fino por gramas e aprendizado)
CREATE TABLE IF NOT EXISTS meal_items (
  id TEXT PRIMARY KEY,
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

CREATE INDEX IF NOT EXISTS idx_meal_items_meal_id ON meal_items (meal_id, sort_order);

-- 5. Registros de hidratação rápida (+250 ml / +500 ml)
CREATE TABLE IF NOT EXISTS hydration_logs (
  id TEXT PRIMARY KEY,
  local_date TEXT NOT NULL,
  amount_ml INTEGER NOT NULL CHECK (amount_ml > 0),
  logged_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_hydration_local_date ON hydration_logs (local_date, logged_at);

-- 6. Status/fechamento diário (suporte à regra anti-crédito falso da Reserva Bônus)
CREATE TABLE IF NOT EXISTS daily_status (
  local_date TEXT PRIMARY KEY,
  is_closed INTEGER NOT NULL DEFAULT 0 CHECK (is_closed IN (0, 1)),
  closed_at TEXT
);
