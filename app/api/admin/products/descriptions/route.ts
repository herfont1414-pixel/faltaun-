import { NextRequest, NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/admin/db";
import { ensureSeeded } from "@/lib/admin/seed";
import { requireUser } from "@/lib/admin/auth";
import { importDescriptions } from "@/lib/admin/product-descriptions";

// Descripciones de varios productos a la vez (admin y encargado): sin "confirm" solo revisa.
export async function POST(request: NextRequest) {
  if (!isDbConfigured()) return NextResponse.json({ error: "Base de datos no configurada" }, { status: 503 });
  await ensureSeeded();
  const actor = await requireUser(request, ["admin", "encargado"]);
  if (!actor) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { text?: string; confirm?: boolean };
  const { rows, errors } = await importDescriptions(String(body.text ?? ""), actor.id, { dryRun: body.confirm !== true });
  if (errors.length) return NextResponse.json({ error: errors.join("\n") }, { status: 400 });
  return NextResponse.json({ rows, saved: body.confirm === true });
}
