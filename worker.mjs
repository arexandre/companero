import { handleAnalyzeRequest } from "./src/lib/analyze.ts";
import nextWorker from "./.open-next/worker.js";

export default {
  fetch(request, env, ctx) {
    if (new URL(request.url).pathname === "/api/analyze") {
      return handleAnalyzeRequest(request, env.GEMINI_API_KEY);
    }
    return nextWorker.fetch(request, env, ctx);
  }
};
