import { NextRequest, NextResponse } from "next/server";
import { getPool, isDbConfigured } from "@/lib/admin/db";
import { isResumenHostAllowed, readResumenes } from "@/lib/admin/resumen-ventas";

export const dynamic = "force-dynamic";

// Resúmenes de ventas que la PC del local mandó a la nube (una vez por día, ver
// lib/admin/resumen-ventas.ts). Sin fecha: los últimos 7; ?date=AAAA-MM-DD: esa jornada.
// Solo responde en las direcciones de Vercel protegidas; en cualquier otra, 404.
export async function GET(request: NextRequest) {
  if (!isResumenHostAllowed(request.headers.get("host"))) {
    return NextResponse.json({ error: "No disponible" }, { status: 404 });
  }
  if (!isDbConfigured()) return NextResponse.json({ resumenes: [] });
  try {
    const resumenes = await readResumenes(getPool(), { date: request.nextUrl.searchParams.get("date") });
    return NextResponse.json({ resumenes }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Error inesperado" }, { status: 400 });
  }
}
