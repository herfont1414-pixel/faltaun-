import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anyInStockProduct, seedFreshDb, tearDownTestDb } from "./helpers";
import { getPool } from "@/lib/admin/db";
import { addItem, getState, moveOrderToTable, openTable, sendToKitchen } from "@/lib/admin/store";
import { resetReadCache } from "@/lib/admin/read-cache";

let dbPath: string;
let productId: number;

beforeAll(async () => {
  dbPath = await seedFreshDb("move-table");
  productId = (await anyInStockProduct()).id;
});
afterAll(() => tearDownTestDb(dbPath));

const tableStatus = async (n: number) => (await getPool().query("select status from gestion_tables where number = $1", [n])).rows[0].status;
const state = async () => {
  resetReadCache();
  return getState();
};

describe("cambiar de mesa y juntar mesas", () => {
  it("a una mesa libre: el pedido se muda entero y la mesa vieja queda libre", async () => {
    const o = await openTable(2, { partySize: 2, waiter: "Pedro" });
    await addItem(o.id, productId);
    await sendToKitchen(o.id);
    const r = await moveOrderToTable(o.id, 5, null);
    expect(r.merged).toBe(false);
    expect(await tableStatus(2)).toBe("libre");
    expect(await tableStatus(5)).toBe("ocupada");
    const moved = (await state()).openOrders.find((x) => x.id === o.id)!;
    expect(moved.tableNumber).toBe(5);
    expect(moved.waiter).toBe("Pedro");
    expect(moved.items[0].sentToKitchen).toBe(true);
  });

  it("a una mesa ocupada: se juntan en esa mesa, se suman personas y la otra se libera", async () => {
    const a = await openTable(7, { partySize: 2 });
    await addItem(a.id, productId);
    const b = await openTable(8, { partySize: 3, waiter: "Ana" });
    await addItem(b.id, productId);
    await addItem(b.id, productId);
    const r = await moveOrderToTable(a.id, 8, null);
    expect(r.merged).toBe(true);
    expect(r.id).toBe(b.id);
    const s = await state();
    expect(s.openOrders.find((x) => x.id === a.id)).toBeUndefined();
    const merged = s.openOrders.find((x) => x.id === b.id)!;
    expect(merged.partySize).toBe(5);
    expect(merged.items.reduce((n, it) => n + it.qty, 0)).toBe(3);
    expect(await tableStatus(7)).toBe("libre");
    const audit = await getPool().query("select action from gestion_audit_log where action in ('table_move', 'table_merge')");
    expect(audit.rows.map((r: any) => r.action).sort()).toEqual(["table_merge", "table_move"]);
  });

  it("no deja mover a la misma mesa ni a una que no existe", async () => {
    const o = await openTable(10);
    await expect(moveOrderToTable(o.id, 10, null)).rejects.toThrow("misma mesa");
    await expect(moveOrderToTable(o.id, 999, null)).rejects.toThrow("no existe");
  });
});
