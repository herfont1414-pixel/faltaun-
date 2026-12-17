import type { SalesDay } from "@/lib/admin/sales-day";

// Resumen de ventas de una jornada para el aviso diario de Claude.
// Solo totales: sin nombres, teléfonos ni direcciones de clientes, y sin el
// detalle de cada venta. Se arma a partir de getSalesDay() (jornada de 6:00 a 6:00).

export interface ResumenVentas {
  jornada: string;
  total: number;
  ventas: number;
  ticketPromedio: number;
  porOrigen: { origen: string; total: number; ventas: number }[];
  porMedioDePago: { medio: string; total: number; ventas: number }[];
  productos: { producto: string; cantidad: number; monto: number }[];
}

export function buildResumenVentas(day: SalesDay, maxProductos = 30): ResumenVentas {
  const productos = new Map<string, { cantidad: number; monto: number }>();
  for (const sale of day.sales) {
    for (const item of sale.items) {
      const entry = productos.get(item.name) ?? { cantidad: 0, monto: 0 };
      entry.cantidad += item.qty;
      entry.monto += item.price * item.qty;
      productos.set(item.name, entry);
    }
  }
  return {
    jornada: day.day,
    total: day.total,
    ventas: day.count,
    ticketPromedio: Math.round(day.avgTicket),
    porOrigen: day.byKind.map((k) => ({ origen: k.label, total: k.total, ventas: k.count })),
    porMedioDePago: day.byPayment.map((p) => ({ medio: p.method, total: p.total, ventas: p.count })),
    productos: [...productos.entries()]
      .map(([producto, v]) => ({ producto, cantidad: v.cantidad, monto: v.monto }))
      .sort((a, b) => b.monto - a.monto)
      .slice(0, maxProductos),
  };
}

// El resumen solo se entrega en las direcciones de Vercel protegidas con la cuenta
// de Vercel del dueño (Vercel Authentication): las *-herfont1414-pixels-projects.vercel.app.
// En madero14.vercel.app, faltaun.vercel.app (públicas) y en la PC del local responde 404.
// Si algún día se apaga la protección de Vercel en el proyecto, esta ruta queda abierta:
// hay que volver a protegerla antes.
const PROTECTED_HOST = /^[a-z0-9-]+-herfont1414-pixels-projects\.vercel\.app$/;

export function isResumenHostAllowed(host: string | null, onVercel = process.env.VERCEL === "1") {
  if (!onVercel || !host) return false;
  return PROTECTED_HOST.test(host.toLowerCase().replace(/:\d+$/, ""));
}
