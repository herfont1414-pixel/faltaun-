import { NextRequest } from "next/server";
import { ok } from "@/lib/admin/api-helpers";
import { updateOrderCustomer } from "@/lib/admin/store";

// Corregir nombre, teléfono o dirección de un pedido abierto de mostrador / WhatsApp / delivery.
export async function POST(request: NextRequest) {
  const { orderId, name, phone, address } = await request.json();
  const text = (v: unknown) => (typeof v === "string" ? v : null);
  return ok(request, (actor) => updateOrderCustomer(String(orderId ?? ""), { name: text(name), phone: text(phone), address: text(address) }, actor.id));
}
