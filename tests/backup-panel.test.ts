import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { seedFreshDb, tearDownTestDb } from "./helpers";
import { getPool } from "@/lib/admin/db";
import { createSession, hashPin, SESSION_COOKIE } from "@/lib/admin/auth";
import { GET, POST, PUT } from "@/app/api/admin/backup/route";

let dbPath: string;
let adminId: number;
let encargadoId: number;
const home = mkdtempSync(path.join(os.tmpdir(), "copias-pc-"));
const pendrive = mkdtempSync(path.join(os.tmpdir(), "copias-pendrive-"));

beforeAll(async () => {
  process.env.MADERO_COPIAS_DIR = home;
  dbPath = await seedFreshDb("backup-panel");
  const mk = async (name: string, role: string) =>
    Number((await getPool().query("insert into gestion_users (name, pin_hash, role, active) values ($1, $2, $3, true) returning id", [name, hashPin("3344"), role])).rows[0].id);
  adminId = await mk("Admin C", "admin");
  encargadoId = await mk("Encargado C", "encargado");
});
afterAll(() => {
  tearDownTestDb(dbPath);
  delete process.env.MADERO_COPIAS_DIR;
  rmSync(home, { recursive: true, force: true });
  rmSync(pendrive, { recursive: true, force: true });
});

const req = async (userId: number, method: string, body?: unknown) =>
  new NextRequest("http://localhost/api/admin/backup", {
    method,
    headers: { "content-type": "application/json", cookie: `${SESSION_COOKIE}=${await createSession(userId)}` },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

describe("copias de seguridad desde el panel", () => {
  it("solo el administrador", async () => {
    expect((await GET(await req(encargadoId, "GET"))).status).toBe(401);
    expect((await GET(await req(adminId, "GET"))).status).toBe(200);
  });

  it("elegir una carpeta fuera de la PC y hacer la copia ahora: queda en las dos", async () => {
    const saved = await PUT(await req(adminId, "PUT", { extraDir: path.join(pendrive, "MaderoSys-Copias") }));
    expect(saved.status).toBe(200);
    expect((await saved.json()).extraDir).toBe(path.join(pendrive, "MaderoSys-Copias"));

    const res = await POST(await req(adminId, "POST"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.lastAt).toBeTruthy();
    expect(data.extraLastAt).toBeTruthy();
    expect(readdirSync(home).some((n) => n.endsWith(".db.gz"))).toBe(true);
    expect(readdirSync(path.join(pendrive, "MaderoSys-Copias")).some((n) => n.endsWith(".db.gz"))).toBe(true);
  });

  it("una carpeta relativa o donde no se puede escribir se rechaza", async () => {
    expect((await PUT(await req(adminId, "PUT", { extraDir: "copias" }))).status).toBe(400);
    // Debajo de un ARCHIVO no se puede crear una carpeta (como un pendrive que ya no está).
    const file = path.join(home, "no-es-carpeta.txt");
    writeFileSync(file, "x");
    expect((await PUT(await req(adminId, "PUT", { extraDir: path.join(file, "MaderoSys") }))).status).toBe(400);
  });
});
