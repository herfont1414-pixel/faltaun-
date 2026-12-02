import { NextRequest, NextResponse } from "next/server";
import { isDbConfigured } from "@/lib/admin/db";
import { requireUser } from "@/lib/admin/auth";
import { getPrintableTicket, markTicketPrinted } from "@/lib/admin/print";
import { getPrintConfig } from "@/lib/admin/print-config";
import { getBusinessConfig } from "@/lib/admin/business-config";
import { renderTicketHtml } from "@/lib/admin/print-templates";

export async function GET(request: NextRequest, { params }: { params: { orderId: string } }) {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Base de datos no configurada" }, { status: 503 });
  }
  if (!(await requireUser(request))) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const [ticket, config, business] = await Promise.all([
    getPrintableTicket(params.orderId),
    getPrintConfig(),
    getBusinessConfig(),
  ]);
  // Se imprime con el navegador: se anota igual (no hay forma de saber si se canceló el diálogo).
  await markTicketPrinted(params.orderId, ticket.total);
  const html = renderTicketHtml({ ...ticket, logoUrl: business.logoUrl || null }, config);
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
