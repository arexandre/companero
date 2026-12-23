import { describe, expect, it, vi } from "vitest";
import {
  handleAnalyzeRequest,
  type AnalyzeStructuredResult
} from "./analyze";
import type { PersonalContextRecord } from "./types";

function makeGeminiResponse(jsonObj: unknown, status = 200): Response {
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify(jsonObj) }]
          }
        }
      ]
    }),
    { status, headers: { "content-type": "application/json" } }
  );
}

const sampleContext: PersonalContextRecord[] = [
  {
    id: "ctx-pao",
    kind: "item",
    name: "Pão francês",
    normalizedName: "pao frances",
    aliases: [],
    defaultGrams: 55,
    defaultUnitLabel: "1 unidade",
    calories: 165,
    protein: 5.5,
    carbs: 32,
    fat: 1.5,
    itemsSnapshot: null,
    isFavorite: true,
    usageCount: 12,
    lastUsedAt: "2026-12-23T08:00:00Z",
    updatedAt: "2026-12-23T08:00:00Z"
  }
];

describe("analyze — Gemini Structured Outputs, contexto pessoal e resiliência", () => {
  it("analisa foto de peça inteira com calibração espacial e injeta CONTEXTO_PESSOAL_USUARIO + hint", async () => {
    const mockStructured: AnalyzeStructuredResult = {
      is_food: true,
      non_food_reason: null,
      confidence: "high",
      reference_object_detected: "garfo",
      spatial_reasoning:
        "Garfo padrão ao lado indica forma média de ~24 cm. Bolo caseiro inteiro estimado em 800 g.",
      meal_title: "Lanche",
      is_whole_dish: true,
      suggested_fraction: { numerator: 1, denominator: 8 },
      items: [
        {
          name: "Bolo de cenoura caseiro",
          base_grams: 800,
          kcal_per_100g: 310,
          protein_per_100g: 5.2,
          carbs_per_100g: 46,
          fat_per_100g: 11.5,
          matched_context_id: null
        }
      ]
    };

    const fetchMock = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as {
        generationConfig: { responseMimeType: string };
        contents: Array<{ parts: Array<{ text?: string; inlineData?: unknown }> }>;
      };

      expect(body.generationConfig.responseMimeType).toBe("application/json");
      const promptText = body.contents[0].parts[0].text ?? "";
      expect(promptText).toContain("CONTEXTO_PESSOAL_USUARIO");
      expect(promptText).toContain("Pão francês");
      expect(promptText).toContain("sem cobertura de chocolate");
      expect(body.contents[0].parts[1].inlineData).toBeTruthy();

      return makeGeminiResponse(mockStructured);
    });

    const req = new Request("https://companero.local/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        mode: "photo",
        localHour: 16,
        hint: "sem cobertura de chocolate",
        image: { mimeType: "image/jpeg", data: "ZmFrZS1qcGVnLWRhdGE=" }
      })
    });

    const res = await handleAnalyzeRequest(req, {
      apiKey: "fake-key",
      personalContext: sampleContext,
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    expect(res.status).toBe(200);
    const data = (await res.json()) as AnalyzeStructuredResult;
    expect(data.is_food).toBe(true);
    expect(data.reference_object_detected).toBe("garfo");
    expect(data.is_whole_dish).toBe(true);
    expect(data.suggested_fraction).toEqual({ numerator: 1, denominator: 8 });
    expect(data.items).toHaveLength(1);
    expect(data.items[0].base_grams).toBe(800);
  });

  it("analisa frase livre em modo text (ex.: energético zero + ovos + pão francês)", async () => {
    const fetchMock = vi.fn(async () =>
      makeGeminiResponse({
        is_food: true,
        non_food_reason: null,
        confidence: "high",
        reference_object_detected: null,
        spatial_reasoning: "Porções padrão brasileiras com pão francês calibrado do contexto.",
        meal_title: "Café da manhã",
        is_whole_dish: false,
        suggested_fraction: { numerator: 1, denominator: 1 },
        items: [
          {
            name: "Energético zero açúcar",
            base_grams: 350,
            kcal_per_100g: 3,
            protein_per_100g: 0,
            carbs_per_100g: 0.7,
            fat_per_100g: 0,
            matched_context_id: null
          },
          {
            name: "Ovos mexidos",
            base_grams: 100,
            kcal_per_100g: 155,
            protein_per_100g: 11,
            carbs_per_100g: 1.5,
            fat_per_100g: 11.5,
            matched_context_id: null
          },
          {
            name: "Pão francês",
            base_grams: 55,
            kcal_per_100g: 300,
            protein_per_100g: 10,
            carbs_per_100g: 58,
            fat_per_100g: 2.7,
            matched_context_id: "ctx-pao"
          }
        ]
      })
    );

    const req = new Request("https://companero.local/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        mode: "text",
        localHour: 8,
        text: "1 energético zero, 2 ovos mexidos e 1 pão francês"
      })
    });

    const res = await handleAnalyzeRequest(req, {
      apiKey: "fake-key",
      personalContext: sampleContext,
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    expect(res.status).toBe(200);
    const data = (await res.json()) as AnalyzeStructuredResult;
    expect(data.items).toHaveLength(3);
    expect(data.items[2].matched_context_id).toBe("ctx-pao");
  });

  it("retorna is_food=false acolhedor quando a foto não contém alimentos", async () => {
    const fetchMock = vi.fn(async () =>
      makeGeminiResponse({
        is_food: false,
        non_food_reason: "A foto parece mostrar uma mesa vazia sem alimentos.",
        confidence: "high",
        reference_object_detected: null,
        spatial_reasoning: "Nenhum alimento identificável.",
        meal_title: "Refeição",
        is_whole_dish: false,
        suggested_fraction: null,
        items: []
      })
    );

    const req = new Request("https://companero.local/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        mode: "photo",
        image: { mimeType: "image/jpeg", data: "ZmFrZQ==" }
      })
    });

    const res = await handleAnalyzeRequest(req, {
      apiKey: "fake-key",
      fetchImpl: fetchMock as unknown as typeof fetch
    });

    expect(res.status).toBe(200);
    const data = (await res.json()) as AnalyzeStructuredResult;
    expect(data.is_food).toBe(false);
    expect(data.non_food_reason).toContain("mesa vazia");
    expect(data.items).toHaveLength(0);
  });

  it("trata GEMINI_API_KEY ausente (503), cota 429 e JSON inválido (502) com mensagens humanas", async () => {
    const makeReq = () =>
      new Request("https://companero.local/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "text", text: "1 banana" })
      });

    // 1. Sem API Key
    const missingKeyRes = await handleAnalyzeRequest(makeReq(), { apiKey: "" });
    expect(missingKeyRes.status).toBe(503);

    // 2. HTTP 429
    const quotaRes = await handleAnalyzeRequest(makeReq(), {
      apiKey: "fake-key",
      fetchImpl: (async () =>
        new Response("{}", { status: 429 })) as unknown as typeof fetch
    });
    expect(quotaRes.status).toBe(429);
    const quotaBody = (await quotaRes.json()) as { error: string };
    expect(quotaBody.error).toContain("limite");

    // 3. JSON malformado vindo do modelo
    const badJsonRes = await handleAnalyzeRequest(makeReq(), {
      apiKey: "fake-key",
      fetchImpl: (async () =>
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "{quebrado" }] } }]
          }),
          { status: 200 }
        )) as unknown as typeof fetch
    });
    expect(badJsonRes.status).toBe(502);
  });
});
