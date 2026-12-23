import { getCloudflareContext } from "@opennextjs/cloudflare";

export async function getCloudflareEnv(): Promise<CloudflareEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env;
}

export async function getDB(): Promise<D1Database> {
  const env = await getCloudflareEnv();
  if (!env.DB) {
    throw new Error("Cloudflare D1 binding (DB) is not configured.");
  }
  return env.DB;
}
