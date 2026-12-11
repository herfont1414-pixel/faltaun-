import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anyInStockProduct, seedFreshDb, tearDownTestDb } from "./helpers";
import { getPool } from "@/lib/admin/db";
import { addItem, openTable, sendToKitchen, setItemNote } from "@/lib/admin/store";
import { getPrintableOrder, getPrintableTicket } from "@/lib/admin/print";
import { renderComandaEscPos, renderTicketEscPos } from "@/lib/admin/escpos";
import { renderTicketHtml, toComandaPrintData } from "@/lib/admin/print-templates";
import { getPrintConfig } from "@/lib/admin/print-config";

let dbPath: string;
let product: { id: number; name: string; price: number };

beforeAll(async () => {
  dbPath = await seedFreshDb("ticket-no-notes");
  const p = await anyInStockProduct();
  product = { id: p.id, name: p.name, price: p.price };
});
afterAll(() => tearDownTestDb(dbPath));

describe("la cuenta del cliente no lleva las aclaraciones de cocina", () => {
  it("ticket: solo producto, cantidad y precio (las líneas iguales se juntan); comanda: con la aclaración", async () => {
    const o = await openTable(14);
    await addItem(o.id, product.id);
    await addItem(o.id, product.id);
    const { rows } = await getPool().query("select id from gestion_order_items where order_id = $1", [o.id]);
    await setItemNote(o.id, String(rows[0].id), "con ensalada de rucula y huevo");
    await sendToKitchen(o.id);

    const ticket = await getPrintableTicket(o.id);
    expect(ticket.items).toEqual([{ name: product.name, qty: 2, price: product.price, note: null }]);
    const config = await getPrintConfig();
    expect(renderTicketEscPos(ticket, config).toString("latin1")).not.toContain("rucula");
    expect(renderTicketHtml(ticket, config)).not.toContain("rucula");

    const comanda = renderComandaEscPos(toComandaPrintData(await getPrintableOrder(o.id)), config).toString("latin1");
    expect(comanda).toContain("rucula");
  });
});
