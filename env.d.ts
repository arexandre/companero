/// <reference types="@cloudflare/workers-types" />

declare global {
  interface CloudflareEnv {
    DB: D1Database;
    ASSETS: Fetcher;
    GEMINI_API_KEY: string;
    APP_PIN_HASH?: string;
    APP_PASSCODE_HASH?: string;
    SESSION_SECRET?: string;
    PHOTOS_BUCKET?: R2Bucket;
    R2_BUCKET_NAME?: string;
    R2_PUBLIC_URL?: string;
  }
}

export {};
