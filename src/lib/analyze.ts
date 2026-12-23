type AnalyzeRequest = {
  text?: unknown;
  image?: unknown;
};

const supportedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

export async function handleAnalyzeRequest(
  request: Request,
  apiKey: string | undefined
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }

  let payload: unknown;

  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body." }, 400);
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return jsonResponse({ error: "Expected a JSON object." }, 400);
  }

  const input = payload as AnalyzeRequest;
  const text = typeof input.text === "string" ? input.text.trim() : "";
  let image: { mimeType: string; data: string } | undefined;

  if (!text && input.image === undefined) {
    return jsonResponse({ error: "Provide text, an image, or both." }, 400);
  }

  if (input.image !== undefined) {
    const candidate = input.image;
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
      return jsonResponse({ error: "Provide a supported image with base64-encoded data." }, 400);
    }

    const { mimeType, data } = candidate as Record<string, unknown>;
    if (
      typeof mimeType !== "string" ||
      !supportedImageTypes.has(mimeType) ||
      typeof data !== "string" ||
      data.length === 0 ||
      data.length > 12_000_000
    ) {
      return jsonResponse({ error: "Provide a supported image with base64-encoded data." }, 400);
    }
    image = { mimeType, data };
  }

  if (!apiKey) {
    return jsonResponse({ error: "Gemini is not configured." }, 503);
  }

  const parts: Array<Record<string, unknown>> = [];
  if (text) {
    parts.push({ text });
  }
  if (image) {
    parts.push({ inlineData: image });
  }

  try {
    const geminiResponse = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({ contents: [{ parts }] })
      }
    );
    const result = await geminiResponse.json();

    return jsonResponse(
      geminiResponse.ok ? result : { error: "Gemini could not analyze the input." },
      geminiResponse.status
    );
  } catch {
    return jsonResponse({ error: "Unable to reach Gemini." }, 502);
  }
}
