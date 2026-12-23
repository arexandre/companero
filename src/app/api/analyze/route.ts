import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleAnalyzeRequest } from "@/lib/analyze";

export const runtime = "edge";

export async function POST(request: Request): Promise<Response> {
  return handleAnalyzeRequest(request, getCloudflareContext().env.GEMINI_API_KEY);
}
