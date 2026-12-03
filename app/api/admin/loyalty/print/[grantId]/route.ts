import { NextRequest, NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/admin/db";
import { requireUser } from "@/lib/admin/auth";
import { getPrintConfig } from "@/lib/admin/print-config";
import { getRewardPrintData, renderRewardHtml } from "@/lib/admin/loyalty-print";

// Versión para imprimir con el navegador (cuando no está activada la impresión directa).
export async function GET(request: NextRequest, { params }: { params: { grantId: string } }) {
  if (!isDbConfigured()) return NextResponse.json({ error: "Base de datos no configurada" }, { status: 503 });
  if (!(await requireUser(request, ["admin", "encargado"]))) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const doc = request.nextUrl.searchParams.get("doc") === "comanda" ? "comanda" : "ticket";
  try {
    const [data, config] = await Promise.all([getRewardPrintData(params.grantId), getPrintConfig()]);
    return new NextResponse(renderRewardHtml(doc, data, config), { headers: { "Content-Type": "text/html; charset=utf-8" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Error inesperado" }, { status: 400 });
  }
}
