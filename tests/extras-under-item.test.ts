import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedFreshDb, tearDownTestDb } from "./helpers";
import { getPool } from "@/lib/admin/db";
import { addItem, getState, openTable, sendToKitchen, updateProduct } from "@/lib/admin/store";
import { getPrintableOrder, getPrintableTicket, markComandaPrinted } from "@/lib/admin/print";
import { renderComandaEscPos } from "@/lib/admin/escpos";
import { toComandaPrintData } from "@/lib/admin/print-templates";
import { getPrintConfig } from "@/lib/admin/print-config";
import { resetReadCache } from "@/lib/admin/read-cache";

let dbPath: string;
const ids: Record<string, number> = {};

beforeAll(async () => {
  dbPath = await seedFreshDb("extras-under-item");
  const cat = Number((await getPool().query("select id from gestion_categories order by sort_order limit 1")).rows[0].id);
  for (const name of ["Burger Clasica Test", "Burger Cebolla Test", "Papas Test", "Doble Carne"]) {
    const { rows } = await getPool().query("select id from gestion_products where name = $1", [name]);
    ids[name] = rows[0]
      ? Number(rows[0].id)
      : Number((await getPool().query("insert into gestion_products (category_id, name, price) values ($1, $2, 1000) returning id", [cat, name])).rows[0].id);
    await updateProduct(ids[name], { active: true, inStock: true, stockQty: null });
  }
});
afterAll(() => tearDownTestDb(dbPath));

const lines = async (orderId: string) => {
  resetReadCache();
  return (await getState()).openOrders.find((o) => o.id === orderId)!.items;
};

describe("extras (doble carne) pegados a su burger", () => {
  it("el extra queda debajo del producto cargado justo antes, aunque se cargue otra cosa después", async () => {
    const o = await openTable(11);
    await addItem(o.id, ids["Burger Clasica Test"]);
    await addItem(o.id, ids["Doble Carne"]);
    await addItem(o.id, ids["Doble Carne"]); // triple carne: misma línea, 2 unidades
    await addItem(o.id, ids["Burger Cebolla Test"]);
    await addItem(o.id, ids["Doble Carne"]); // va a la de cebolla
    await addItem(o.id, ids["Papas Test"]);
    const items = await lines(o.id);
    expect(items.map((it) => [it.name, it.qty, !!it.parentId])).toEqual([
      ["Burger Clasica Test", 1, false],
      ["Doble Carne", 2, true],
      ["Burger Cebolla Test", 1, false],
      ["Doble Carne", 1, true],
      ["Papas Test", 1, false],
    ]);

    await sendToKitchen(o.id);
    const config = { ...(await getPrintConfig()), paperWidthMm: 80 as const, fontSizeBody: "normal" as const, paperSavingMode: true };
    const text = renderComandaEscPos(toComandaPrintData(await getPrintableOrder(o.id)), config).toString("latin1");
    const order = ["1 BURGER CLASICA TEST", "+ 2 DOBLE CARNE", "1 BURGER CEBOLLA TEST", "+ 1 DOBLE CARNE", "1 PAPAS TEST"].map((t) => text.indexOf(t));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);

    const ticket = await getPrintableTicket(o.id);
    expect(ticket.items.map((it) => it.name)).toEqual(["Burger Clasica Test", "+ Doble Carne", "Burger Cebolla Test", "+ Doble Carne", "Papas Test"]);
  });

  it("si el extra se agrega después de que la burger ya salió en cocina, la comanda aclara de cuál es", async () => {
    const o = await openTable(12);
    await addItem(o.id, ids["Burger Clasica Test"]);
    await sendToKitchen(o.id);
    const first = await getPrintableOrder(o.id);
    await markComandaPrinted(o.id, first.items.map((it) => ({ id: it.id, qty: it.qty })));
    await addItem(o.id, ids["Doble Carne"]);
    await sendToKitchen(o.id);
    const second = await getPrintableOrder(o.id);
    expect(second.items).toHaveLength(1);
    expect(second.items[0]).toMatchObject({ name: "Doble Carne", extra: true, extraOf: "Burger Clasica Test" });
  });
});
