import { NextRequest } from "next/server";
import { ok } from "@/lib/admin/api-helpers";
import { moveOrderToTable } from "@/lib/admin/store";

// Cambiar de mesa (destino libre) o juntar mesas (destino ocupado). Lo pueden hacer los mozos.
export async function POST(request: NextRequest) {
  const { orderId, tableNumber } = await request.json();
  return ok(request, (actor) => moveOrderToTable(String(orderId ?? ""), Number(tableNumber), actor.id));
}
