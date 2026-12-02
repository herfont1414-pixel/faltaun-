import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { seedFreshDb, tearDownTestDb } from "./helpers";
import { getPool } from "@/lib/admin/db";
import { createSession, hashPin, SESSION_COOKIE } from "@/lib/admin/auth";
import { addItem, getState, openTable, updateProduct } from "@/lib/admin/store";
import { resetReadCache } from "@/lib/admin/read-cache";
import { GET as ticketGet } from "@/app/api/admin/print/ticket/[orderId]/route";

let dbPath: string;
let mozoId: number;
let productId: number;

beforeAll(async () => {
  dbPath = await seedFreshDb("ticket-once");
  mozoId = Number((await getPool().query("insert into gestion_users (name, pin_hash, role, active) values ('Mozo T', $1, 'mozo', true) returning id", [hashPin("1122")])).rows[0].id);
  productId = Number((await getPool().query("select id from gestion_products where name = 'Papas Fritas'")).rows[0].id);
  await updateProduct(productId, { active: true, inStock: true, stockQty: null });
});
afterAll(() => tearDownTestDb(dbPath));

const orderOf = async (id: string) => {
  resetReadCache();
  return (await getState()).openOrders.find((o) => o.id === id)!;
};

describe("ticket: si ya se imprimió la cuenta, al cobrar no hace falta otra vez", () => {
  it("anota el total al imprimir la cuenta; si después cambia el pedido, se nota", async () => {
    const order = await openTable(3);
    await addItem(order.id, productId);
    expect((await orderOf(order.id)).ticketPrintedTotal).toBeNull();

    const res = await ticketGet(
      new NextRequest(`http://localhost/api/admin/print/ticket/${order.id}`, { headers: { cookie: `${SESSION_COOKIE}=${await createSession(mozoId)}` } }),
      { params: { orderId: order.id } }
    );
    expect(res.status).toBe(200);
    let o = await orderOf(order.id);
    expect(o.ticketPrintedTotal).toBe(o.total);

    // Agregaron algo después de imprimir la cuenta: el total ya no coincide (al cobrar se ofrece imprimir).
    await addItem(order.id, productId);
    o = await orderOf(order.id);
    expect(o.ticketPrintedTotal).not.toBe(o.total);
  });
});
