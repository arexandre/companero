import { NextResponse } from "next/server";
import { getDB } from "@/lib/cf";
import { deleteHydration } from "@/lib/db";
import { requireSessionUserId } from "@/lib/session";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function DELETE(
  request: Request,
  context: RouteContext
): Promise<Response> {
  const auth = await requireSessionUserId(request);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const db = await getDB();
  const deleted = await deleteHydration(db, auth.userId, id);

  if (!deleted) {
    return NextResponse.json({ error: "Registro de água não encontrado." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
