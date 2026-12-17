import { describe, expect, it } from "vitest";
import { buildResumenVentas, isResumenHostAllowed } from "@/lib/admin/resumen-ventas";
import type { SalesDay, SaleRow } from "@/lib/admin/sales-day";

function sale(items: { name: string; qty: number; price: number }[], extra: Partial<SaleRow> = {}): SaleRow {
  return {
    id: "1", kind: "delivery", label: "Delivery · Juan", tableNumber: null, zone: null, waiter: null, partySize: null,
    customerName: "Juan Pérez", openedAt: "", closedAt: "", total: 0, payments: [], closedBy: null, notes: null,
    items: items.map((i) => ({ ...i, note: null })), customerPhone: "3755000000", customerAddress: "Calle 1",
    deliveryZone: null, shippingCost: 0, deliveryPerson: null, ...extra,
  };
}

const day: SalesDay = {
  day: "2026-12-16", from: "", to: "", isToday: false, total: 30000, count: 2, avgTicket: 15000.4,
  byKind: [{ kind: "mesa", label: "Mesas", total: 20000, count: 1 }],
  byTable: [], byPayment: [{ method: "efectivo", total: 30000, count: 2 }], byWaiter: [],
  sales: [
    sale([{ name: "Empanada carne", qty: 6, price: 1500 }, { name: "Coca", qty: 1, price: 3000 }]),
    sale([{ name: "Empanada carne", qty: 4, price: 1500 }, { name: "Burger Clásica", qty: 1, price: 9000 }]),
  ],
  open: [],
};

describe("resumen de ventas", () => {
  it("suma productos y no incluye datos de clientes", () => {
    const r = buildResumenVentas(day);
    expect(r.productos[0]).toEqual({ producto: "Empanada carne", cantidad: 10, monto: 15000 });
    expect(r.ticketPromedio).toBe(15000);
    const json = JSON.stringify(r);
    expect(json).not.toContain("Juan");
    expect(json).not.toContain("3755000000");
    expect(json).not.toContain("Calle 1");
  });

  it("solo responde en las direcciones protegidas de Vercel", () => {
    expect(isResumenHostAllowed("maderosys-herfont1414-pixels-projects.vercel.app", true)).toBe(true);
    expect(isResumenHostAllowed("maderosys-git-resumen-herfont1414-pixels-projects.vercel.app", true)).toBe(true);
    expect(isResumenHostAllowed("madero14.vercel.app", true)).toBe(false);
    expect(isResumenHostAllowed("faltaun.vercel.app", true)).toBe(false);
    expect(isResumenHostAllowed("x.herfont1414-pixels-projects.vercel.app.evil.com", true)).toBe(false);
    expect(isResumenHostAllowed("maderosys-herfont1414-pixels-projects.vercel.app", false)).toBe(false);
    expect(isResumenHostAllowed(null, true)).toBe(false);
  });
});
