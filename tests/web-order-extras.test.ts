import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedFreshDb, tearDownTestDb } from "./helpers";
import { getPool } from "@/lib/admin/db";
import { createWebOrder, respondWebOrder } from "@/lib/admin/web-orders";
import { getState, updateProduct } from "@/lib/admin/store";
import { resetReadCache } from "@/lib/admin/read-cache";
import { orderedCartItems, type CartItem } from "@/components/menu/cart-context";

let dbPath: string;

beforeAll(async () => {
  dbPath = await seedFreshDb("web-order-extras");
  for (const name of ["Burger Clasica", "Burger Madero", "Doble Carne"]) {
    const id = Number((await getPool().query("select id from gestion_products where name = $1", [name])).rows[0].id);
    await updateProduct(id, { active: true, inStock: true, stockQty: null, showOnline: true });
  }
});
afterAll(() => tearDownTestDb(dbPath));

describe("extras elegidos en el menú online", () => {
  it("el carrito manda cada producto seguido de sus extras", () => {
    const line = (key: string, name: string, parentKey?: string): CartItem => ({ key, name, price: 1, qty: 1, note: "", ...(parentKey ? { parentKey } : {}) });
    const items = [line("a", "Burger Clasica"), line("b", "Burger Madero"), line("a+dc", "Doble Carne", "a")];
    expect(orderedCartItems(items).map((i) => i.name)).toEqual(["Burger Clasica", "Doble Carne", "Burger Madero"]);
  });

  it("al aceptar el pedido web, el extra queda pegado a su burger en la caja", async () => {
    const web = await createWebOrder({
      customerName: "Lu",
      customerPhone: "3755412000",
      notes: null,
      items: [
        { name: "Burger Clasica", qty: 2 },
        { name: "Doble Carne", qty: 2 },
        { name: "Burger Madero", qty: 1 },
      ],
      fulfillment: "retiro",
      customerAddress: null,
      deliveryZone: null,
    });
    const { orderId } = await respondWebOrder(web.id, "confirmado", 20);
    resetReadCache();
    const order = (await getState()).openOrders.find((o) => o.id === orderId)!;
    const clasica = order.items.find((i) => i.name === "Burger Clasica")!;
    expect(order.items.map((i) => [i.name, i.qty, i.parentId === clasica.id])).toEqual([
      ["Burger Clasica", 2, false],
      ["Doble Carne", 2, true],
      ["Burger Madero", 1, false],
    ]);
  });
});
