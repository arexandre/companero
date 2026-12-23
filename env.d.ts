/// <reference types="@cloudflare/workers-types" />

declare global {
  interface CloudflareEnv {
    GEMINI_API_KEY: string;
    R2_BUCKET_NAME?: string;
    R2_PUBLIC_URL?: string;
    // PHOTOS_BUCKET?: R2Bucket;
    // DB?: D1Database;
  }
}

export {};
