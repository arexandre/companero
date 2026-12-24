import { NextResponse } from "next/server";
import { getDB } from "@/lib/cf";
import { getDayPayload } from "@/lib/db";
import { requireSessionUserId } from "@/lib/session";

export async function GET(request: Request): Promise<Response> {
  const auth = await requireSessionUserId(request);
  if (!auth.ok) return auth.response;

  const url = new URL(request.url);
  const dateParam = url.searchParams.get("date");

  const db = await getDB();
  const payload = await getDayPayload(db, auth.userId, dateParam);
  return NextResponse.json(payload);
}
