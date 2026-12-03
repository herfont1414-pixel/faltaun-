import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { seedFreshDb, tearDownTestDb } from "./helpers";
import { getPool } from "@/lib/admin/db";
import { createSession, hashPin, SESSION_COOKIE } from "@/lib/admin/auth";
import { addStamp, listGrantsForPhone, redeemGrant } from "@/lib/admin/loyalty";
import { createCounterOrder } from "@/lib/admin/store";
import { POST as redeemPost } from "@/app/api/admin/loyalty/redeem/route";

let dbPath: string;
let adminId: number;
let encargadoId: number;
const day = 86_400_000;

// 5 compras que terminan AYER: tiene el premio, pero hoy todavía no compró.
async function customerWithReward(phone: string) {
  for (let i = 5; i >= 1; i--) await addStamp(phone, `${phone}-${i}`, { orderTotal: 9000, name: "Cliente", now: new Date(Date.now() - i * day) });
  return (await listGrantsForPhone(phone)).find((g) => g.status === "disponible")!.id;
}

beforeAll(async () => {
  dbPath = await seedFreshDb("loyalty-redeem-pickup");
  const mk = async (name: string, role: string) =>
    Number((await getPool().query("insert into gestion_users (name, pin_hash, role, active) values ($1, $2, $3, true) returning id", [name, hashPin("7788"), role])).rows[0].id);
  adminId = await mk("Admin R", "admin");
  encargadoId = await mk("Encargado R", "encargado");
});
afterAll(() => tearDownTestDb(dbPath));

describe("canjear un premio cuando el cliente retira hoy", () => {
  it("sin compra de hoy no se puede", async () => {
    const grantId = await customerWithReward("3755470001");
    await expect(redeemGrant({ grantId, userId: adminId })).rejects.toThrow(/tiene que comprar hoy/);
  });

  it("con un pedido de hoy en curso (sin cobrar) con su teléfono, sí", async () => {
    const grantId = await customerWithReward("3755470002");
    await createCounterOrder("mostrador", { name: "Cliente", phone: "+54 9 3755 47-0002" });
    const g = await redeemGrant({ grantId, userId: adminId });
    expect(g.status).toBe("canjeado");
  });

  it("el administrador lo puede autorizar a mano; el encargado no", async () => {
    const grantId = await customerWithReward("3755470003");
    const req = async (userId: number, body: unknown) =>
      new NextRequest("http://localhost/api/admin/loyalty/redeem", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${await createSession(userId)}` },
        body: JSON.stringify(body),
      });
    expect((await redeemPost(await req(encargadoId, { grantId, override: true }))).status).toBe(403);
    expect((await redeemPost(await req(adminId, { grantId }))).status).toBe(400);
    const ok = await redeemPost(await req(adminId, { grantId, override: true }));
    expect(ok.status).toBe(200);
    const audit = await getPool().query("select new_value from gestion_audit_log where action = 'loyalty_redeem' order by id desc limit 1");
    expect(String(audit.rows[0].new_value)).toContain("autorizadoSinCompraDeHoy");
  });
});
