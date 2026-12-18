import { NextRequest, NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/admin/db";
import { requireUser } from "@/lib/admin/auth";
import { adjustDeliveryZones, listDeliveryZones } from "@/lib/admin/store";

// Subir (o bajar) el costo de envío de todas las zonas juntas: un monto fijo o un porcentaje.
export async function POST(request: NextRequest) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de datos no configurada" }, { status: 503 });
  }
  if (!(await requireUser(request, ["admin", "encargado"]))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const { mode, value } = (await request.json().catch(() => ({}))) as { mode?: string; value?: number };
  if (mode !== "monto" && mode !== "porcentaje") {
    return NextResponse.json({ error: "Elegí si es un monto o un porcentaje" }, { status: 400 });
  }
  try {
    await adjustDeliveryZones(mode, Number(value));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Error inesperado" }, { status: 400 });
  }
  const zones = await listDeliveryZones();
  return NextResponse.json({ zones });
}
