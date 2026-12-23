import { getCloudflareEnv, getDB } from "@/lib/cf";
import { handleAnalyzeRequest } from "@/lib/analyze";
import { listPersonalContext } from "@/lib/db";
import { requireSessionUserId } from "@/lib/session";
import type { PersonalContextRecord } from "@/lib/types";

export async function POST(request: Request): Promise<Response> {
  const auth = await requireSessionUserId(request);
  if (!auth.ok) return auth.response;

  let apiKey: string | undefined;
  let personalContext: PersonalContextRecord[] = [];

  try {
    const env = await getCloudflareEnv();
    apiKey = env.GEMINI_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim();
  } catch {
    apiKey = process.env.GEMINI_API_KEY?.trim();
  }

  try {
    const db = await getDB();
    personalContext = await listPersonalContext(db, auth.userId);
  } catch {
    personalContext = [];
  }

  return handleAnalyzeRequest(request, {
    apiKey,
    personalContext
  });
}
