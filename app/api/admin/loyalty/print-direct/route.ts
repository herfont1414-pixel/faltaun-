import { NextRequest, NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/admin/db";
import { requireUser } from "@/lib/admin/auth";
import { getPrintConfig } from "@/lib/admin/print-config";
import { sendRawToPrinter } from "@/lib/admin/print-direct";
import { getRewardPrintData, renderRewardEscPos } from "@/lib/admin/loyalty-print";

// Imprime directo en la térmica la comanda o el ticket de un premio canjeado.
export async function POST(request: NextRequest) {
  if (!isDbConfigured()) return NextResponse.json({ ok: false, reason: "not_configured" });
  if (!(await requireUser(request, ["admin", "encargado"]))) {
    return NextResponse.json({ ok: false, reason: "unauthorized" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as { grantId?: string; doc?: string } | null;
  const doc = body?.doc;
  if ((doc !== "comanda" && doc !== "ticket") || typeof body?.grantId !== "string") {
    return NextResponse.json({ ok: false, reason: "bad_request" }, { status: 400 });
  }
  let buffer: Buffer;
  try {
    const [data, config] = await Promise.all([getRewardPrintData(body.grantId), getPrintConfig()]);
    buffer = renderRewardEscPos(doc, data, config);
  } catch (error) {
    return NextResponse.json({ ok: false, reason: "print_failed", detail: error instanceof Error ? error.message : "Error inesperado" }, { status: 400 });
  }
  return NextResponse.json(await sendRawToPrinter(buffer));
}
