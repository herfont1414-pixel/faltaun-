import { NextRequest, NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/admin/db";
import { requireUser } from "@/lib/admin/auth";
import { deleteDeliveryZone, listDeliveryZones, updateDeliveryZone } from "@/lib/admin/store";

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de datos no configurada" }, { status: 503 });
  }
  if (!(await requireUser(request, ["admin", "encargado"]))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  await deleteDeliveryZone(Number(params.id));
  const zones = await listDeliveryZones();
  return NextResponse.json({ zones });
}

// Cambiar nombre, costo o kilómetros de una zona sin tener que borrarla.
export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de datos no configurada" }, { status: 503 });
  }
  if (!(await requireUser(request, ["admin", "encargado"]))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const body = (await request.json().catch(() => ({}))) as { name?: string; cost?: number; maxKm?: number | null };
  try {
    await updateDeliveryZone(Number(params.id), {
      name: typeof body.name === "string" ? body.name : undefined,
      cost: body.cost === undefined ? undefined : Number(body.cost),
      maxKm: body.maxKm === undefined ? undefined : body.maxKm === null ? null : Number(body.maxKm),
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Error inesperado" }, { status: 400 });
  }
  const zones = await listDeliveryZones();
  return NextResponse.json({ zones });
}
