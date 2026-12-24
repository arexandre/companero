import type { CalorieZoneKey } from "@/lib/calories";

export type MascotPose =
  | "idle"
  | "morning_coffee"
  | "siesta"
  | "night_moon"
  | "happy_energetic"
  | "bonus_relaxed"
  | "full_reflective";

export type TapReaction =
  | "wiggle_ears"
  | "latin_step"
  | "wave"
  | "send_heart"
  | "warm_nod";

export type MascotTemporaryEvent =
  | { type: "tap"; reaction: TapReaction }
  | { type: "meal_logged" }
  | { type: "water_logged" };

export type ScenePeriod = "morning" | "afternoon" | "night";

export type MascotStateInput = {
  /** Hora local do usuário (0..23) */
  localHour: number;
  /** Zona calórica atual do dia */
  activeZone: CalorieZoneKey;
  /** Total de calorias consumidas hoje */
  consumedCalories: number;
  /** Proteína consumida hoje (g) */
  proteinConsumed: number;
  /** Meta de proteína diária (g) */
  proteinGoal: number;
  /** Quantidade de refeições registradas hoje */
  mealsCount: number;
  /** Se houve ao menos uma refeição registrada entre 11h00 e 15h00 (hora local) */
  hasLunchMeal: boolean;
  /** Evento temporário ativo (Prioridade 1) */
  activeEvent?: MascotTemporaryEvent | null;
};

export type ResolvedMascotState = {
  pose: MascotPose;
  /** Cenário noturno (lua + azul-noite suave), desacoplado da pose */
  isNightScene: boolean;
  /** Período do dia para luz/ambiência do card */
  scenePeriod: ScenePeriod;
  /** Reação CSS temporária ativa, se houver */
  reaction: TapReaction | null;
  /** Micro-texto opcional sugerido (<= 4 palavras) */
  suggestedMicroText: string | null;
  /** Camada vencedora da matriz de prioridade (1..4) */
  priorityLayer: 1 | 2 | 3 | 4;
};

export const TAP_REACTIONS: readonly TapReaction[] = [
  "wiggle_ears",
  "latin_step",
  "wave",
  "send_heart",
  "warm_nod"
] as const;

export const MASCOT_POSE_FILES: Record<MascotPose, string> = {
  idle: "/mascot/idle.webp",
  morning_coffee: "/mascot/morning_coffee.webp",
  siesta: "/mascot/siesta.webp",
  night_moon: "/mascot/night_moon.webp",
  happy_energetic: "/mascot/happy_energetic.webp",
  bonus_relaxed: "/mascot/bonus_relaxed.webp",
  full_reflective: "/mascot/full_reflective.webp"
};

const MICRO_TEXTS_BY_POSE: Record<MascotPose, readonly string[]> = {
  idle: ["Tudo tranquilo.", "No seu tempo."],
  morning_coffee: ["¿Un cafecito?", "Bom dia, devagar."],
  siesta: ["Hora da siesta...", "Pausa merecida."],
  night_moon: ["Ay, la luna...", "Boa noite."],
  happy_energetic: ["No ritmo certo.", "Forte hoje!"],
  bonus_relaxed: ["Aproveita sem pressa.", "Você guardou isso."],
  full_reflective: ["Barriguinha cheia.", "Amanhã seguimos leves."]
};

const MICRO_TEXTS_BY_EVENT: Record<MascotTemporaryEvent["type"], readonly string[]> = {
  meal_logged: ["¡Listo!", "Anotado com carinho.", "Qué rico!"],
  water_logged: ["Água boa!", "Refrescante."],
  tap: ["Oi, amigo!", "Tô aqui.", "Seguimos juntos.", "Tudo certo."]
};

function normalizeHour(hour: number): number {
  if (!Number.isFinite(hour)) return 12;
  return ((Math.floor(hour) % 24) + 24) % 24;
}

/**
 * Sorteia uma das 5 tap reactions garantindo que nunca repita imediatamente a anterior.
 */
export function pickNextTapReaction(
  previousReaction?: TapReaction | null,
  rng: () => number = Math.random
): TapReaction {
  const candidates = previousReaction
    ? TAP_REACTIONS.filter((r) => r !== previousReaction)
    : [...TAP_REACTIONS];
  const idx = Math.min(
    candidates.length - 1,
    Math.max(0, Math.floor(rng() * candidates.length))
  );
  return candidates[idx];
}

export function pickMicroText(
  list: readonly string[],
  rng: () => number = Math.random
): string {
  const idx = Math.min(list.length - 1, Math.max(0, Math.floor(rng() * list.length)));
  return list[idx];
}

/**
 * Resolve pose, cenário noturno e reação do Compañero seguindo a Matriz de Prioridade estrita:
 * 1. Reação temporária (toque / refeição salva / água registrada)
 * 2. Estado nutricional (full_reflective > bonus_relaxed > happy_energetic)
 * 3. Ritual de horário (morning_coffee [05-10h59 sem refeição] > siesta [13-15h c/ almoço] > night_moon [>=20h ou <05h])
 * 4. Idle padrão
 *
 * `isNightScene` é sempre desacoplado da pose para o cenário lunar coexistir com poses nutricionais.
 */
export function resolveMascotState(
  input: MascotStateInput,
  rng: () => number = Math.random
): ResolvedMascotState {
  const hour = normalizeHour(input.localHour);
  const isNightScene = hour >= 20 || hour < 5;
  const scenePeriod: ScenePeriod = isNightScene
    ? "night"
    : hour >= 5 && hour < 12
      ? "morning"
      : "afternoon";

  const proteinRatio =
    input.proteinGoal > 0 ? input.proteinConsumed / input.proteinGoal : 0;

  // Resolve primeiro a camada base (Prioridades 2 -> 3 -> 4)
  let basePose: MascotPose = "idle";
  let basePriority: 2 | 3 | 4 = 4;

  // Prioridade 2 — Estado nutricional de destaque
  if (input.activeZone === "overflow") {
    basePose = "full_reflective";
    basePriority = 2;
  } else if (input.activeZone === "bonus") {
    basePose = "bonus_relaxed";
    basePriority = 2;
  } else if (
    input.activeZone === "goal" ||
    (input.consumedCalories > 0 && proteinRatio >= 0.85)
  ) {
    basePose = "happy_energetic";
    basePriority = 2;
  } else if (hour >= 5 && hour < 11 && input.mealsCount === 0) {
    // Prioridade 3 — Rituais de horário
    basePose = "morning_coffee";
    basePriority = 3;
  } else if (hour >= 13 && hour <= 15 && input.hasLunchMeal) {
    basePose = "siesta";
    basePriority = 3;
  } else if (isNightScene) {
    basePose = "night_moon";
    basePriority = 3;
  } else {
    // Prioridade 4 — Idle padrão
    basePose = "idle";
    basePriority = 4;
  }

  // Prioridade 1 — Reação temporária a toque ou evento recente
  const evt = input.activeEvent;
  if (evt) {
    if (evt.type === "tap") {
      // Micro-texto raro em toques (~35% das vezes) para não parecer chatbot
      const showBubble = rng() < 0.35;
      return {
        pose: basePose,
        isNightScene,
        scenePeriod,
        reaction: evt.reaction,
        suggestedMicroText: showBubble
          ? pickMicroText(MICRO_TEXTS_BY_EVENT.tap, rng)
          : null,
        priorityLayer: 1
      };
    }

    if (evt.type === "meal_logged") {
      const mealPose: MascotPose =
        basePose === "full_reflective"
          ? "full_reflective"
          : basePose === "bonus_relaxed"
            ? "bonus_relaxed"
            : "happy_energetic";
      return {
        pose: mealPose,
        isNightScene,
        scenePeriod,
        reaction: mealPose === "full_reflective" ? "warm_nod" : "wave",
        suggestedMicroText:
          mealPose === "full_reflective"
            ? pickMicroText(MICRO_TEXTS_BY_POSE.full_reflective, rng)
            : pickMicroText(MICRO_TEXTS_BY_EVENT.meal_logged, rng),
        priorityLayer: 1
      };
    }

    if (evt.type === "water_logged") {
      return {
        pose: basePose === "idle" ? "happy_energetic" : basePose,
        isNightScene,
        scenePeriod,
        reaction: "send_heart",
        suggestedMicroText: pickMicroText(MICRO_TEXTS_BY_EVENT.water_logged, rng),
        priorityLayer: 1
      };
    }
  }

  // Sem evento temporário: micro-texto discreto apenas em rituais ou estados de destaque
  const defaultMicroText =
    basePose === "idle" ? null : MICRO_TEXTS_BY_POSE[basePose][0];

  return {
    pose: basePose,
    isNightScene,
    scenePeriod,
    reaction: null,
    suggestedMicroText: defaultMicroText,
    priorityLayer: basePriority
  };
}

/**
 * Verifica se alguma refeição do dia foi registrada na janela do almoço (11h00–15h00 hora local).
 */
export function hasLunchInMeals(
  meals: ReadonlyArray<{ loggedAt: string }>,
  timeZone: string
): boolean {
  for (const meal of meals) {
    const parsed = new Date(meal.loggedAt);
    if (Number.isNaN(parsed.getTime())) continue;
    try {
      const hourStr = new Intl.DateTimeFormat("en-US", {
        timeZone,
        hour: "2-digit",
        hourCycle: "h23"
      }).format(parsed);
      const hour = Number.parseInt(hourStr, 10) % 24;
      if (hour >= 11 && hour <= 15) {
        return true;
      }
    } catch {
      // Ignora timestamp ou fuso malformado
    }
  }
  return false;
}
