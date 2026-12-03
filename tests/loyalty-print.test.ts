import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { seedFreshDb, tearDownTestDb } from "./helpers";
import { getPool } from "@/lib/admin/db";
import { createSession, hashPin, SESSION_COOKIE } from "@/lib/admin/auth";
import { addStamp, listGrantsForPhone, redeemGrant } from "@/lib/admin/loyalty";
import { getRewardPrintData, renderRewardEscPos, renderRewardHtml } from "@/lib/admin/loyalty-print";
import { getPrintConfig } from "@/lib/admin/print-config";
import { GET as htmlGet } from "@/app/api/admin/loyalty/print/[grantId]/route";
import { POST as directPost } from "@/app/api/admin/loyalty/print-direct/route";

let dbPath: string;
let adminId: number;
let mozoId: number;
let grantId: string;
const phone = "3755401234";

beforeAll(async () => {
  dbPath = await seedFreshDb("loyalty-print");
  const mk = async (name: string, role: string) =>
    Number((await getPool().query("insert into gestion_users (name, pin_hash, role, active) values ($1, $2, $3, true) returning id", [name, hashPin("5566"), role])).rows[0].id);
  adminId = await mk("Admin P", "admin");
  mozoId = await mk("Mozo P", "mozo");
  // 5 compras en días distintos: gana las papas (la última es hoy, así se puede canjear).
  const day = 86_400_000;
  for (let i = 4; i >= 0; i--) await addStamp(phone, `p-${i}`, { orderTotal: 9000, name: "Lucía Gómez", now: new Date(Date.now() - i * day) });
  grantId = (await listGrantsForPhone(phone)).find((g) => g.status === "disponible")!.id;
  await redeemGrant({ grantId, userId: adminId });
});
afterAll(() => tearDownTestDb(dbPath));

const ascii = (b: Buffer) => b.toString("latin1");

describe("papeles del canje de un premio", () => {
  it("datos: premio, producto para la cocina, cliente y cuánto falta para el próximo", async () => {
    const d = await getRewardPrintData(grantId);
    expect(d.customerName).toBe("Lucía Gómez");
    expect(d.milestone).toBe(5);
    expect(d.rewardName).toMatch(/papas/i);
    expect(d.item).toMatch(/papas/i);
    expect(d.next?.remaining).toBe(10);
    await expect(getRewardPrintData("no-existe")).rejects.toThrow("no existe");
  });

  it("comanda: PREMIO sin cargo con el producto en letra grande; ticket: felicitaciones al cliente", async () => {
    const [d, config] = [await getRewardPrintData(grantId), await getPrintConfig()];
    const comanda = ascii(renderRewardEscPos("comanda", d, config));
    expect(comanda).toContain("PREMIO");
    expect(comanda).toContain("SIN CARGO");
    expect(comanda).toMatch(/1 PAPAS/);
    const ticket = ascii(renderRewardEscPos("ticket", d, config));
    expect(ticket).toContain("FELICITACIONES!");
    expect(ticket).toContain("LUCIA");
    expect(ticket).toContain("Ganaste tu premio:");
    expect(ticket).toMatch(/Te faltan 10 sellos/);
    expect(ticket).not.toContain("3755401234");
    expect(renderRewardHtml("ticket", d, config)).toContain("FELICITACIONES");
  });

  it("solo admin o encargado; sin impresora configurada, el navegador recibe el HTML", async () => {
    const req = async (userId: number, url: string, init: RequestInit = {}) =>
      new NextRequest(`http://localhost${url}`, { ...init, headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${await createSession(userId)}` } } as any);
    const denied = await directPost(await req(mozoId, "/api/admin/loyalty/print-direct", { method: "POST", body: JSON.stringify({ grantId, doc: "ticket" }) }));
    expect(denied.status).toBe(401);
    const direct = await directPost(await req(adminId, "/api/admin/loyalty/print-direct", { method: "POST", body: JSON.stringify({ grantId, doc: "ticket" }) }));
    expect(await direct.json()).toMatchObject({ ok: false, reason: "not_configured" });
    const html = await htmlGet(await req(adminId, `/api/admin/loyalty/print/${grantId}?doc=comanda`), { params: { grantId } });
    expect(html.status).toBe(200);
    expect(await html.text()).toContain("SIN CARGO");
  });
});
