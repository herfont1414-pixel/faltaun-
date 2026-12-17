import type { DbClient } from "@/lib/admin/db";
import { getSalesDay, jornadaKey, type SalesDay } from "@/lib/admin/sales-day";

// Resumen de ventas de una jornada (6:00 a 6:00) para el aviso diario de Claude.
// Solo totales: sin nombres, teléfonos ni direcciones de clientes, y sin el detalle de cada venta.
//
// Las ventas viven en la PC del local. Para no gastar el plan gratis de Vercel, la PC no hace
// ningún pedido extra: una vez por día, en la primera vuelta de sincronización (cuando se prende,
// alrededor de las 19), agrega a esa vuelta el resumen completo de la noche anterior (ver
// sync-worker.ts). La nube lo guarda en gestion_meta y lo muestra en /api/resumen-ventas.
// Se apaga con MADERO_RESUMEN=0 en .env.local de la PC.

export interface ResumenVentas {
  jornada: string;
  parcial: boolean;
  generadoAt: string;
  total: number;
  ventas: number;
  ticketPromedio: number;
  porOrigen: { origen: string; total: number; ventas: number }[];
  porMedioDePago: { medio: string; total: number; ventas: number }[];
  productos: { producto: string; cantidad: number; monto: number }[];
}

export const RESUMEN_META_PREFIX = "resumen_ventas:";
export const RESUMEN_SENT_KEY = "resumen_ventas_enviado";
const KEEP_DAYS = 90;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PRODUCTOS = 30;

export function buildResumenVentas(day: SalesDay, options: { parcial?: boolean; now?: Date } = {}): ResumenVentas {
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
    parcial: options.parcial ?? false,
    generadoAt: (options.now ?? new Date()).toISOString(),
    total: day.total,
    ventas: day.count,
    ticketPromedio: Math.round(day.avgTicket),
    porOrigen: day.byKind.map((k) => ({ origen: k.label, total: k.total, ventas: k.count })),
    porMedioDePago: day.byPayment.map((p) => ({ medio: p.method, total: p.total, ventas: p.count })),
    productos: [...productos.entries()]
      .map(([producto, v]) => ({ producto, cantidad: v.cantidad, monto: v.monto }))
      .sort((a, b) => b.monto - a.monto)
      .slice(0, MAX_PRODUCTOS),
  };
}

function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Jornada cuyo resumen le toca mandar a la PC ahora, o null si ya lo mandó. Es la jornada
 * ANTERIOR (ya cerrada, completa), una sola vez por jornada: en la primera vuelta de
 * sincronización del día, que es cuando se prende la PC (alrededor de las 19).
 */
export function resumenDue(now: Date, lastSent: string | null): string | null {
  const anterior = addDays(jornadaKey(now), -1);
  return lastSent === anterior ? null : anterior;
}

/** PC: arma el resumen completo de esa jornada con las ventas cobradas. */
export async function buildResumenToSend(jornada: string, now: Date): Promise<ResumenVentas> {
  return buildResumenVentas(await getSalesDay(jornada, now), { parcial: false, now });
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const str = (v: unknown, max = 120) => String(v ?? "").slice(0, max);

// Nube: se guarda solo la forma conocida (aunque la PC mandara de más, no se guarda nada más).
function clean(r: ResumenVentas): ResumenVentas | null {
  if (!r || typeof r !== "object" || !DAY.test(String(r.jornada))) return null;
  const list = <T>(v: unknown, max: number) => (Array.isArray(v) ? (v.slice(0, max) as T[]) : []);
  return {
    jornada: String(r.jornada),
    parcial: r.parcial === true,
    generadoAt: str(r.generadoAt, 40),
    total: num(r.total),
    ventas: num(r.ventas),
    ticketPromedio: num(r.ticketPromedio),
    porOrigen: list<ResumenVentas["porOrigen"][number]>(r.porOrigen, 10).map((o) => ({ origen: str(o?.origen, 40), total: num(o?.total), ventas: num(o?.ventas) })),
    porMedioDePago: list<ResumenVentas["porMedioDePago"][number]>(r.porMedioDePago, 10).map((p) => ({ medio: str(p?.medio, 40), total: num(p?.total), ventas: num(p?.ventas) })),
    productos: list<ResumenVentas["productos"][number]>(r.productos, MAX_PRODUCTOS).map((p) => ({ producto: str(p?.producto), cantidad: num(p?.cantidad), monto: num(p?.monto) })),
  };
}

export async function storeResumenes(db: DbClient, resumenes: unknown, now = Date.now()) {
  if (!Array.isArray(resumenes)) return;
  for (const raw of resumenes.slice(0, 3)) {
    const r = clean(raw as ResumenVentas);
    if (!r) continue;
    await db.query(
      "insert into gestion_meta (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value",
      [RESUMEN_META_PREFIX + r.jornada, JSON.stringify(r)]
    );
  }
  const cutoff = new Date(now - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
  await db.query("delete from gestion_meta where key like $1 and key < $2", [`${RESUMEN_META_PREFIX}%`, RESUMEN_META_PREFIX + cutoff]);
}

/** Nube: resúmenes guardados, el más nuevo primero (una sola consulta). */
export async function readResumenes(db: DbClient, options: { date?: string | null; limit?: number } = {}): Promise<ResumenVentas[]> {
  const date = options.date?.trim();
  if (date && !DAY.test(date)) throw new Error("Fecha inválida");
  const { rows } = date
    ? await db.query<{ value: string | null }>("select value from gestion_meta where key = $1", [RESUMEN_META_PREFIX + date])
    : await db.query<{ value: string | null }>(
        "select value from gestion_meta where key like $1 order by key desc limit $2",
        [`${RESUMEN_META_PREFIX}%`, Math.min(Math.max(options.limit ?? 7, 1), 31)]
      );
  const out: ResumenVentas[] = [];
  for (const row of rows) {
    try {
      out.push(JSON.parse(row.value ?? "") as ResumenVentas);
    } catch {
      // fila rota: se saltea
    }
  }
  return out;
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
