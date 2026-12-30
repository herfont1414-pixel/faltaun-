import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createSqliteDb } from "@/lib/admin/sqlite-db";
import { getPool } from "@/lib/admin/db";
import type { Db } from "@/lib/admin/db";
import { ensureSeeded, resetSeedCache } from "@/lib/admin/seed";
import { resetReadCache } from "@/lib/admin/read-cache";
import { handleSync } from "@/lib/admin/sync";
import type { SyncRequest, SyncResponse } from "@/lib/admin/sync";
import { syncOnce } from "@/lib/admin/sync-worker";
import { addItem, finalizeOrder, openTable, updateProduct } from "@/lib/admin/store";
import { jornadaStart } from "@/lib/admin/sales-day";
import {
  MAX_RESUMENES_POR_VUELTA,
  RESUMEN_DONE_KEY,
  readResumenes,
  resumenDoneAfter,
  resumenesDue,
  storeResumenes,
} from "@/lib/admin/resumen-ventas";

// Las noches abiertas cuyo resumen no llegó a la nube porque al otro día el local cerró y la PC
// no se prendió: la próxima vez que se prende, manda todas las que falten en la misma vuelta.

const g = globalThis as unknown as { __adminDb?: Db };
const files: string[] = [];
let pc: Db;
let cloud: Db;
let rawPc: Db;
let rawCloud: Db;

async function makeDb(name: string, role: "pc" | "nube") {
  const file = path.join(os.tmpdir(), `maderosys-test-noches-${name}-${crypto.randomUUID()}.db`);
  files.push(file);
  delete process.env.DATABASE_URL;
  process.env.SQLITE_PATH = file;
  process.env.MADERO_ROL = role === "nube" ? "nube" : "";
  const raw = createSqliteDb();
  g.__adminDb = raw;
  resetSeedCache();
  resetReadCache();
  await ensureSeeded();
  return { raw, db: getPool() };
}
async function onPc<T>(fn: () => Promise<T>): Promise<T> {
  g.__adminDb = rawPc;
  process.env.MADERO_ROL = "";
  resetReadCache();
  return fn();
}
async function onCloud<T>(fn: () => Promise<T>): Promise<T> {
  g.__adminDb = rawCloud;
  process.env.MADERO_ROL = "nube";
  resetReadCache();
  return fn();
}
const sent: number[] = [];
const send = (req: SyncRequest): Promise<SyncResponse> => {
  sent.push(req.resumenes?.length ?? 0);
  return onCloud(() => handleSync(cloud, JSON.parse(JSON.stringify(req)))).then((r) => JSON.parse(JSON.stringify(r)));
};
// Prende la PC ese día a las 19:30 (22:30 UTC) y hace una vuelta.
const turnOnAt = (day: string) =>
  onPc(() => syncOnce(pc, send, { popularNames: [], resumen: true, cajaLanUrl: null, now: new Date(`${day}T22:30:00.000Z`) }));

// Una venta cobrada en la noche de esa jornada (21:00 de Argentina).
let table = 1;
async function saleOn(day: string) {
  await onPc(async () => {
    const product = (await pc.query("select id, price from gestion_products order by id limit 1")).rows[0];
    await updateProduct(Number(product.id), { active: true, inStock: true, stockQty: null });
    const order = await openTable(table++, {});
    await addItem(order.id, Number(product.id));
    await finalizeOrder(order.id, [{ method: "efectivo", amount: Number(product.price) } as never], null, null);
    const at = new Date(jornadaStart(day).getTime() + 15 * 3600_000).toISOString();
    await pc.query("update gestion_orders set closed_at = $1 where id = $2", [at, order.id]);
  });
}
const inCloud = async () => (await onCloud(() => readResumenes(cloud, { limit: 31 }))).map((r) => r.jornada).sort();

beforeAll(async () => {
  const a = await makeDb("pc", "pc");
  rawPc = a.raw;
  pc = a.db;
  const b = await makeDb("nube", "nube");
  rawCloud = b.raw;
  cloud = b.db;
});
afterAll(() => {
  process.env.MADERO_ROL = "";
  for (const f of files) for (const suffix of ["", "-wal", "-shm"]) rmSync(f + suffix, { force: true });
});

describe("resúmenes de noches que no llegaron", () => {
  it("calcula qué revisar: ayer siempre, y lo que falte de las últimas 2 semanas", () => {
    const now = new Date("2027-01-01T22:30:00.000Z"); // viernes 1, 19:30
    const plan = resumenesDue(now, "2026-12-29", ["2026-12-29", "2026-12-28", "2026-12-27"])!;
    expect(plan.ayer).toBe("2026-12-31");
    expect(plan.revisar).toContain("2026-12-30");
    expect(plan.revisar).toContain("2026-12-20");
    expect(plan.revisar).not.toContain("2026-12-29");
    expect(plan.revisar).not.toContain("2026-12-17"); // más de 14 noches atrás
    expect(resumenesDue(now, "2026-12-31", [])).toBeNull(); // ya se hizo hoy
    // Lo revisado queda anotado solo dentro de la ventana.
    expect(resumenDoneAfter(now, ["2026-11-01", "2026-12-28"], ["2026-12-31"])).toEqual(["2026-12-31", "2026-12-28"]);
  });

  it("la noche antes de un día cerrado llega cuando la PC se vuelve a prender", async () => {
    await saleOn("2027-03-01");
    const lunes = await turnOnAt("2027-03-02");
    expect(lunes.resumenesSent).toEqual(["2027-03-01"]);

    // Noche del jueves 4 con ventas; viernes 5, sábado 6 y domingo 7 la PC no se prende.
    await saleOn("2027-03-04");
    const lunes8 = await turnOnAt("2027-03-08");
    expect(lunes8.resumenSent).toBe("2027-03-07");
    expect(lunes8.resumenesSent).toEqual(["2027-03-07", "2027-03-04"]);
    expect(await inCloud()).toEqual(["2027-03-01", "2027-03-04", "2027-03-07"]);
    const r4 = (await onCloud(() => readResumenes(cloud, { date: "2027-03-04" })))[0];
    expect(r4.ventas).toBe(1);

    // Otra vuelta el mismo día no manda nada más.
    const again = await turnOnAt("2027-03-08");
    expect(again.resumenesSent).toEqual([]);
    expect(sent[sent.length - 1]).toBe(0);
  });

  it("al actualizar desde la versión vieja recupera las noches con ventas que faltan", async () => {
    // La versión vieja solo recordaba la última noche mandada.
    await saleOn("2027-02-25");
    await saleOn("2027-03-08");
    await onPc(() => pc.query("delete from gestion_meta where key = $1", [RESUMEN_DONE_KEY]));
    const out = await turnOnAt("2027-03-10");
    expect(out.resumenSent).toBe("2027-03-09");
    expect(out.resumenesSent).toEqual(["2027-03-09", "2027-03-08", "2027-03-04", "2027-03-01", "2027-02-25"]);
    // Las noches sin ventas (salvo la de ayer) no se mandan.
    const cloudDays = await inCloud();
    expect(cloudDays).toEqual(["2027-02-25", "2027-03-01", "2027-03-04", "2027-03-07", "2027-03-08", "2027-03-09"]);
    expect(cloudDays).not.toContain("2027-03-05");
    // Al otro día solo va la noche anterior.
    const next = await turnOnAt("2027-03-11");
    expect(next.resumenesSent).toEqual(["2027-03-10"]);
  });

  it("la nube guarda la tanda entera y no más que el tope", async () => {
    const many = Array.from({ length: MAX_RESUMENES_POR_VUELTA + 5 }, (_, i) => ({
      jornada: `2027-04-${String(i + 1).padStart(2, "0")}`,
      parcial: false, generadoAt: "", total: 0, ventas: 0, ticketPromedio: 0, porOrigen: [], porMedioDePago: [], productos: [],
    }));
    await onCloud(() => storeResumenes(cloud, many, Date.parse("2027-04-30T12:00:00.000Z")));
    const abril = (await inCloud()).filter((d) => d.startsWith("2027-04"));
    expect(abril).toHaveLength(MAX_RESUMENES_POR_VUELTA);
  });
});
