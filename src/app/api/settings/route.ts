import { NextResponse } from "next/server";
import { getDB } from "@/lib/cf";
import { ensureUserSettings, updateUserSettings } from "@/lib/db";
import { requireSessionUserId } from "@/lib/session";

export async function GET(request: Request): Promise<Response> {
  const auth = await requireSessionUserId(request);
  if (!auth.ok) return auth.response;

  const db = await getDB();
  const settings = await ensureUserSettings(db, auth.userId);
  return NextResponse.json(settings);
}

export async function PATCH(request: Request): Promise<Response> {
  const auth = await requireSessionUserId(request);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Objeto JSON esperado." }, { status: 400 });
  }

  const raw = body as Record<string, unknown>;
  const patch: Parameters<typeof updateUserSettings>[2] = {};

  if (typeof raw.dailyCalorieGoal === "number") patch.dailyCalorieGoal = raw.dailyCalorieGoal;
  if (typeof raw.dailyProteinGoal === "number") patch.dailyProteinGoal = raw.dailyProteinGoal;
  if (typeof raw.dailyWaterGoalMl === "number") patch.dailyWaterGoalMl = raw.dailyWaterGoalMl;
  if (typeof raw.minFloorRatio === "number") patch.minFloorRatio = raw.minFloorRatio;
  if (typeof raw.bonusCapRatio === "number") patch.bonusCapRatio = raw.bonusCapRatio;
  if (typeof raw.timezone === "string") patch.timezone = raw.timezone;

  const db = await getDB();
  const updated = await updateUserSettings(db, auth.userId, patch);
  return NextResponse.json(updated);
}
