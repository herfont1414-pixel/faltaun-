import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedFreshDb, tearDownTestDb } from "./helpers";
import { getPool } from "@/lib/admin/db";
import { createCounterOrder, createDeliveryOrder, getState, openTable, updateOrderCustomer } from "@/lib/admin/store";
import { resetReadCache } from "@/lib/admin/read-cache";

let dbPath: string;
beforeAll(async () => {
  dbPath = await seedFreshDb("order-customer-edit");
});
afterAll(() => tearDownTestDb(dbPath));

const order = async (id: string) => {
  resetReadCache();
  return (await getState()).openOrders.find((o) => o.id === id)!;
};

describe("editar los datos de un pedido de mostrador ya abierto", () => {
  it("se corrige el nombre y el teléfono, y queda en la auditoría", async () => {
    const o = await createCounterOrder("whatsapp");
    await updateOrderCustomer(o.id, { name: "  Rosa   Díaz ", phone: "3755 41-2233" }, null);
    expect(await order(o.id)).toMatchObject({ customerName: "Rosa Díaz", customerPhone: "3755 41-2233" });
    const audit = await getPool().query("select action from gestion_audit_log where action = 'order_customer_edit'");
    expect(audit.rows).toHaveLength(1);
  });

  it("en delivery también la dirección; en mostrador la dirección no se toca", async () => {
    const d = await createDeliveryOrder({ name: "Ana", phone: "3755400001", address: "Calle 1", zone: null, shippingCost: 0 });
    await updateOrderCustomer(d.id, { name: "Ana López", phone: "3755400001", address: "Av. San Martín 1234" }, null);
    expect((await order(d.id)).customerAddress).toBe("Av. San Martín 1234");
  });

  it("no se usa para mesas ni para pedidos cobrados", async () => {
    const m = await openTable(6);
    await expect(updateOrderCustomer(m.id, { name: "X" }, null)).rejects.toThrow("Editar mesa");
    await expect(updateOrderCustomer("00000000-0000-0000-0000-000000000000", { name: "X" }, null)).rejects.toThrow("no existe");
  });
});
