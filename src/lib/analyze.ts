import { HARD_MAX_BASE64_CHARS } from "@/lib/image-compress";
import type { PersonalContextRecord } from "@/lib/types";

export const GEMINI_MODEL = "gemini-2.5-flash";
export const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
export const GEMINI_TIMEOUT_MS = 25_000;

export type AnalyzeMode = "photo" | "text";
export type AnalyzeConfidence = "high" | "medium" | "low";

export type AnalyzedFoodItem = {
  name: string;
  base_grams: number;
  kcal_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  matched_context_id: string | null;
};

export type AnalyzeStructuredResult = {
  is_food: boolean;
  non_food_reason: string | null;
  confidence: AnalyzeConfidence;
  reference_object_detected: string | null;
  spatial_reasoning: string;
  meal_title: string;
  is_whole_dish: boolean;
  suggested_fraction: { numerator: number; denominator: number } | null;
  items: AnalyzedFoodItem[];
};

type AnalyzeRequestPayload = {
  mode?: unknown;
  text?: unknown;
  hint?: unknown;
  localHour?: unknown;
  image?: unknown;
};

export type AnalyzeHandlerOptions = {
  apiKey?: string;
  personalContext?: PersonalContextRecord[];
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export const COMPANERO_SYSTEM_PROMPT = `Você é o motor de análise nutricional do aplicativo Compañero.
Seu papel é estimar alimentos, pesos em gramas e densidades nutricionais por 100 g a partir de fotos de pratos e/ou descrições em português brasileiro, com foco na realidade brasileira e caseira (arroz branco/integral, feijão carioca/preto com caldo, farofa, bife acebolado, frango grelhado/desfiado, ovo mexido/frito, pão francês de padaria, tapioca, cuscuz, bolos caseiros, pizza, marmitex/PF, molhos, azeite/óleo de preparo e bebidas industrializadas ou zero açúcar).

REGRAS OBRIGATÓRIAS:
1. Validação de alimento:
   - Se a foto estiver muito borrada, escura ou não contiver comida/bebida identificável, retorne is_food = false, items = [] e preencha non_food_reason com uma frase curta e gentil em pt-BR.
2. Calibração espacial (modo foto):
   - Primeiro, procure objetos de referência de escala na cena (mão do usuário, garfo/colher/faca padrão, lata 350 ml, copo americano 190 ml, prato raso ~25 cm, marmitex ou embalagem comercial). Se encontrar, informe de forma curta em reference_object_detected (ex.: "garfo", "mão", "lata 350 ml", "copo americano"). Caso contrário, use null.
   - Em spatial_reasoning, escreva um raciocínio espacial CONCISO (MÁXIMO 2 frases curtas) considerando profundidade do recipiente, altura da pilha, densidade aparente e óleos/gorduras de preparo visíveis (fritura, azeite, empanado, queijo).
   - No modo texto, use reference_object_detected = null e um spatial_reasoning curto de 1 frase explicando o padrão de porção adotado.
3. Peça inteira vs. porção individual:
   - Se a imagem mostrar uma peça inteira compartilhável (bolo inteiro, pizza inteira, torta ou travessa), estime os pesos em base_grams para a PEÇA INTEIRA, defina is_whole_dish = true e sugira uma fatia típica em suggested_fraction (ex.: { "numerator": 1, "denominator": 8 } para bolo/pizza ou 1/6 para travessa).
   - Para pratos individuais ou descrições de porção já consumida, defina is_whole_dish = false e suggested_fraction = { "numerator": 1, "denominator": 1 }.
4. Contexto Pessoal do Usuário:
   - Quando CONTEXTO_PESSOAL_USUARIO for fornecido, priorize os pesos e valores nutricionais já calibrados pelo usuário sempre que o alimento corresponder, retornando o id correspondente em matched_context_id.
5. Dica do Usuário (hint):
   - Quando o usuário enviar uma dica ou correção (ex.: "era zero açúcar", "feito na airfryer", "sem queijo"), obedeça essa informação com prioridade máxima sobre a suposição visual inicial.
6. Densidades por 100 g:
   - Retorne SEMPRE base_grams (peso em gramas da peça/porção base) e as densidades por 100 g (kcal_per_100g, protein_per_100g, carbs_per_100g, fat_per_100g) para permitir recálculo proporcional exato ao ajustar frações ou gramas.
   - Para bebidas zero açúcar (ex.: energético zero, refrigerante zero), use 0–4 kcal por 100 g/ml.
   - Use nomes curtos e naturais em português brasileiro em items[].name e um meal_title natural (ex.: "Café da manhã", "Almoço", "Lanche", "Jantar" ou nome curto do prato).`;

export const GEMINI_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    is_food: { type: "BOOLEAN" },
    non_food_reason: { type: "STRING", nullable: true },
    confidence: {
      type: "STRING",
      enum: ["high", "medium", "low"]
    },
    reference_object_detected: { type: "STRING", nullable: true },
    spatial_reasoning: { type: "STRING" },
    meal_title: { type: "STRING" },
    is_whole_dish: { type: "BOOLEAN" },
    suggested_fraction: {
      type: "OBJECT",
      nullable: true,
      properties: {
        numerator: { type: "INTEGER" },
        denominator: { type: "INTEGER" }
      },
      required: ["numerator", "denominator"]
    },
    items: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          base_grams: { type: "NUMBER" },
          kcal_per_100g: { type: "NUMBER" },
          protein_per_100g: { type: "NUMBER" },
          carbs_per_100g: { type: "NUMBER" },
          fat_per_100g: { type: "NUMBER" },
          matched_context_id: { type: "STRING", nullable: true }
        },
        required: [
          "name",
          "base_grams",
          "kcal_per_100g",
          "protein_per_100g",
          "carbs_per_100g",
          "fat_per_100g"
        ]
      }
    }
  },
  required: [
    "is_food",
    "confidence",
    "spatial_reasoning",
    "meal_title",
    "is_whole_dish",
    "items"
  ]
};

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function round1(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n * 10) / 10;
}

function guessMealTitleFromHour(localHour?: number): string {
  if (typeof localHour !== "number" || !Number.isFinite(localHour)) {
    return "Refeição";
  }
  const h = ((Math.floor(localHour) % 24) + 24) % 24;
  if (h >= 5 && h < 11) return "Café da manhã";
  if (h >= 11 && h < 15) return "Almoço";
  if (h >= 15 && h < 19) return "Lanche";
  return "Jantar";
}

export function formatPersonalContextBlock(
  contextItems: PersonalContextRecord[]
): string {
  if (!contextItems.length) return "";

  const lines = contextItems.slice(0, 25).map((item) => {
    const kcal100 =
      item.defaultGrams > 0
        ? Math.round((item.calories * 100) / item.defaultGrams)
        : 0;
    const prot100 =
      item.defaultGrams > 0
        ? Math.round(((item.protein * 100) / item.defaultGrams) * 10) / 10
        : 0;
    const unit = item.defaultUnitLabel ? ` (${item.defaultUnitLabel})` : "";
    return `- [id=${item.id}] ${item.name}${unit}: ${item.defaultGrams}g = ${item.calories} kcal, ${item.protein}g prot (~${kcal100} kcal/100g, ${prot100}g prot/100g)`;
  });

  return `CONTEXTO_PESSOAL_USUARIO (use como referência prioritária quando corresponder):\n${lines.join("\n")}`;
}

export function validateStructuredAnalyzeOutput(
  raw: unknown,
  fallbackMealTitle: string
): AnalyzeStructuredResult | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  const obj = raw as Record<string, unknown>;
  if (typeof obj.is_food !== "boolean") {
    return null;
  }

  const confidence: AnalyzeConfidence =
    obj.confidence === "high" || obj.confidence === "medium" || obj.confidence === "low"
      ? obj.confidence
      : "medium";

  const nonFoodReason =
    typeof obj.non_food_reason === "string" && obj.non_food_reason.trim()
      ? obj.non_food_reason.trim()
      : null;

  const refObject =
    typeof obj.reference_object_detected === "string" &&
    obj.reference_object_detected.trim()
      ? obj.reference_object_detected.trim()
      : null;

  const spatialReasoning =
    typeof obj.spatial_reasoning === "string" ? obj.spatial_reasoning.trim() : "";

  const mealTitle =
    typeof obj.meal_title === "string" && obj.meal_title.trim()
      ? obj.meal_title.trim()
      : fallbackMealTitle;

  const isWholeDish = Boolean(obj.is_whole_dish);

  let suggestedFraction: { numerator: number; denominator: number } | null = null;
  if (
    obj.suggested_fraction &&
    typeof obj.suggested_fraction === "object" &&
    !Array.isArray(obj.suggested_fraction)
  ) {
    const sf = obj.suggested_fraction as Record<string, unknown>;
    const num = Math.round(Number(sf.numerator));
    const den = Math.round(Number(sf.denominator));
    if (Number.isFinite(num) && Number.isFinite(den) && num > 0 && den > 0) {
      suggestedFraction = {
        numerator: Math.min(99, num),
        denominator: Math.min(99, den)
      };
    }
  }

  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items: AnalyzedFoodItem[] = [];

  for (const entry of rawItems) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const r = entry as Record<string, unknown>;
    const name = typeof r.name === "string" ? r.name.trim() : "";
    const baseGrams = round1(r.base_grams);
    if (!name || baseGrams <= 0) continue;

    items.push({
      name,
      base_grams: baseGrams,
      kcal_per_100g: round1(r.kcal_per_100g),
      protein_per_100g: round1(r.protein_per_100g),
      carbs_per_100g: round1(r.carbs_per_100g),
      fat_per_100g: round1(r.fat_per_100g),
      matched_context_id:
        typeof r.matched_context_id === "string" && r.matched_context_id.trim()
          ? r.matched_context_id.trim()
          : null
    });
  }

  if (obj.is_food && items.length === 0) {
    return {
      is_food: false,
      non_food_reason:
        nonFoodReason ??
        "Não consegui identificar alimentos com clareza. Tente outra foto ou escreva a refeição.",
      confidence: "low",
      reference_object_detected: refObject,
      spatial_reasoning: spatialReasoning,
      meal_title: mealTitle,
      is_whole_dish: false,
      suggested_fraction: null,
      items: []
    };
  }

  return {
    is_food: obj.is_food,
    non_food_reason: obj.is_food
      ? null
      : nonFoodReason ?? "Não encontrei alimentos visíveis nessa imagem.",
    confidence,
    reference_object_detected: refObject,
    spatial_reasoning: spatialReasoning,
    meal_title: mealTitle,
    is_whole_dish: isWholeDish,
    suggested_fraction: suggestedFraction,
    items: obj.is_food ? items : []
  };
}

function extractGeminiJsonText(geminiPayload: unknown): string | null {
  if (!geminiPayload || typeof geminiPayload !== "object") return null;
  const candidates = (geminiPayload as { candidates?: unknown[] }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const first = candidates[0] as {
    content?: { parts?: Array<{ text?: unknown }> };
  };
  const parts = first?.content?.parts;
  if (!Array.isArray(parts)) return null;

  for (const part of parts) {
    if (typeof part?.text === "string" && part.text.trim()) {
      return part.text
        .trim()
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/```$/i, "")
        .trim();
    }
  }
  return null;
}

export async function handleAnalyzeRequest(
  request: Request,
  options: AnalyzeHandlerOptions
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: "Corpo JSON inválido." }, 400);
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return jsonResponse({ error: "Objeto JSON esperado." }, 400);
  }

  const input = payload as AnalyzeRequestPayload;
  const rawText = typeof input.text === "string" ? input.text.trim() : "";
  const rawHint = typeof input.hint === "string" ? input.hint.trim() : "";
  const localHour =
    typeof input.localHour === "number" && Number.isFinite(input.localHour)
      ? input.localHour
      : undefined;

  let image: { mimeType: string; data: string } | undefined;
  if (input.image !== undefined && input.image !== null) {
    if (typeof input.image !== "object" || Array.isArray(input.image)) {
      return jsonResponse({ error: "Formato de imagem inválido." }, 400);
    }
    const { mimeType, data } = input.image as Record<string, unknown>;
    if (
      typeof mimeType !== "string" ||
      !SUPPORTED_IMAGE_TYPES.has(mimeType) ||
      typeof data !== "string" ||
      data.length === 0
    ) {
      return jsonResponse(
        { error: "Envie uma foto válida em JPEG, PNG ou WebP." },
        400
      );
    }
    if (data.length > HARD_MAX_BASE64_CHARS) {
      return jsonResponse(
        { error: "A foto excedeu o tamanho máximo permitido após compressão." },
        413
      );
    }
    image = { mimeType, data };
  }

  const mode: AnalyzeMode =
    input.mode === "photo" || input.mode === "text"
      ? input.mode
      : image
        ? "photo"
        : "text";

  if (mode === "photo" && !image) {
    return jsonResponse({ error: "Selecione uma foto para analisar." }, 400);
  }

  if (mode === "text" && !rawText) {
    return jsonResponse(
      { error: "Escreva o que você comeu para a IA analisar." },
      400
    );
  }

  const apiKey = options.apiKey?.trim();
  if (!apiKey) {
    return jsonResponse(
      {
        error:
          "A análise com IA ainda não está configurada neste ambiente (GEMINI_API_KEY ausente)."
      },
      503
    );
  }

  const fallbackTitle = guessMealTitleFromHour(localHour);
  const contextBlock = formatPersonalContextBlock(options.personalContext ?? []);

  const promptLines: string[] = [
    `MODO: ${mode === "photo" ? "FOTO DO PRATO" : "DESCRIÇÃO EM TEXTO"}`,
    `SUGESTÃO DE TÍTULO PELO HORÁRIO: ${fallbackTitle}`
  ];

  if (mode === "text") {
    promptLines.push(`DESCRIÇÃO DO USUÁRIO: "${rawText}"`);
  } else if (rawHint || rawText) {
    promptLines.push(
      `DICA/CORREÇÃO DO USUÁRIO (PRIORIDADE MÁXIMA): "${rawHint || rawText}"`
    );
  }

  if (contextBlock) {
    promptLines.push("", contextBlock);
  }

  const parts: Array<Record<string, unknown>> = [{ text: promptLines.join("\n") }];
  if (image) {
    parts.push({
      inlineData: {
        mimeType: image.mimeType,
        data: image.data
      }
    });
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? GEMINI_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const geminiResponse = await fetchImpl(GEMINI_ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: COMPANERO_SYSTEM_PROMPT }]
        },
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
          responseSchema: GEMINI_RESPONSE_SCHEMA
        }
      }),
      signal: controller.signal
    });

    if (geminiResponse.status === 429) {
      return jsonResponse(
        {
          error:
            "O serviço de análise atingiu o limite momentâneo. Tente novamente em instantes ou anote manualmente."
        },
        429
      );
    }

    if (!geminiResponse.ok) {
      return jsonResponse(
        {
          error:
            "Não consegui analisar agora com a IA. Tente novamente em alguns segundos ou anote manualmente."
        },
        502
      );
    }

    let rawGeminiBody: unknown;
    try {
      rawGeminiBody = await geminiResponse.json();
    } catch {
      return jsonResponse(
        { error: "Recebi uma resposta inesperada da IA. Tente novamente." },
        502
      );
    }

    const jsonText = extractGeminiJsonText(rawGeminiBody);
    if (!jsonText) {
      return jsonResponse(
        {
          error:
            "A resposta da análise veio vazia. Tente outra foto ou adicione uma dica curta."
        },
        502
      );
    }

    let parsedOutput: unknown;
    try {
      parsedOutput = JSON.parse(jsonText);
    } catch {
      return jsonResponse(
        {
          error:
            "A resposta da análise veio incompleta. Tente outra foto ou adicione uma dica curta."
        },
        502
      );
    }

    const validated = validateStructuredAnalyzeOutput(parsedOutput, fallbackTitle);
    if (!validated) {
      return jsonResponse(
        {
          error:
            "Não consegui estruturar os alimentos dessa análise. Tente novamente."
        },
        502
      );
    }

    return jsonResponse(validated, 200);
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return jsonResponse(
        {
          error:
            "A análise demorou mais que o esperado. Tente novamente ou anote manualmente."
        },
        504
      );
    }
    return jsonResponse(
      {
        error:
          "Não consegui falar com a IA agora. Verifique sua conexão e tente novamente."
      },
      502
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
