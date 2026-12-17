import { NextRequest, NextResponse } from "next/server";
import { getSalesDay, jornadaKey } from "@/lib/admin/sales-day";
import { isDbConfigured } from "@/lib/admin/db";
import { buildResumenVentas, isResumenHostAllowed } from "@/lib/admin/resumen-ventas";

export const dynamic = "force-dynamic";

// Resumen de solo lectura de una jornada (6:00 a 6:00), para el aviso diario.
// ?date=AAAA-MM-DD; sin fecha, la jornada de ayer. Solo responde en las direcciones
// de Vercel protegidas (ver isResumenHostAllowed); en cualquier otra, 404.
export async function GET(request: NextRequest) {
  if (!isResumenHostAllowed(request.headers.get("host"))) {
    return NextResponse.json({ error: "No disponible" }, { status: 404 });
  }
  if (!isDbConfigured()) return NextResponse.json({ resumen: null });
  const date = request.nextUrl.searchParams.get("date") || jornadaKey(new Date(Date.now() - 24 * 3600_000));
  try {
    const resumen = buildResumenVentas(await getSalesDay(date));
    return NextResponse.json({ resumen }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Error inesperado" }, { status: 400 });
  }
}
