import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { anyInStockProduct, seedFreshDb, tearDownTestDb } from "./helpers";
import { getPool } from "@/lib/admin/db";
import { createSession, hashPin, SESSION_COOKIE } from "@/lib/admin/auth";
import { addItem, createCounterOrder } from "@/lib/admin/store";
import { listCustomerDirectory } from "@/lib/admin/crm";
import { POST as finalizePost } from "@/app/api/admin/finalize-order/route";

let dbPath: string;
let adminId: number;
let product: { id: number; price: number };

beforeAll(async () => {
  dbPath = await seedFreshDb("register-customer");
  adminId = Number((await getPool().query("insert into gestion_users (name, pin_hash, role, active) values ('Caja', $1, 'admin', true) returning id", [hashPin("2580")])).rows[0].id);
  const p = await anyInStockProduct();
  product = { id: p.id, price: p.price };
});
afterAll(() => tearDownTestDb(dbPath));

const cobrar = async (orderId: string, extra: Record<string, unknown>) =>
  finalizePost(
    new NextRequest("http://localhost/api/admin/finalize-order", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${await createSession(adminId)}` },
      body: JSON.stringify({ orderId, payments: [{ method: "efectivo", amount: product.price }], customerId: null, ...extra }),
    })
  );
const account = async (phone: string) =>
  (await getPool().query("select name, order_count, total_spent from gestion_loyalty_accounts where phone = $1", [phone])).rows[0];

describe("registrar al cliente con su compra al cobrar", () => {
  it("cliente nuevo: queda registrado con su nombre y esta compra, y aparece en el buscador", async () => {
    const o = await createCounterOrder("whatsapp", { name: "Rosa", phone: "3755412233" });
    await addItem(o.id, product.id);
    const res = await cobrar(o.id, { loyaltyPhone: "3755412233", customerName: "Rosa Díaz" });
    expect(res.status).toBe(200);
    expect(await account("3755412233")).toMatchObject({ name: "Rosa Díaz", order_count: 1 });
    expect(Number((await account("3755412233")).total_spent)).toBe(product.price);
    expect((await listCustomerDirectory()).some((c) => c.name === "Rosa Díaz" && c.phone === "3755412233")).toBe(true);
  });

  it("sin nombre escrito en el cobro usa el del pedido, pero a un cliente que ya existe no le cambia el nombre", async () => {
    const nuevo = await createCounterOrder("mostrador", { name: "Juan Pérez", phone: "3755413344" });
    await addItem(nuevo.id, product.id);
    await cobrar(nuevo.id, { loyaltyPhone: "3755413344" });
    expect((await account("3755413344")).name).toBe("Juan Pérez");

    const otra = await createCounterOrder("mostrador", { name: "Juancito", phone: "3755413344" });
    await addItem(otra.id, product.id);
    await cobrar(otra.id, { loyaltyPhone: "3755413344" });
    expect((await account("3755413344")).name).toBe("Juan Pérez");
  });
});
