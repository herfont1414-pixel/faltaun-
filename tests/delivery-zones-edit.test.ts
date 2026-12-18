import { beforeAll, afterAll, describe, it, expect } from "vitest";
import { seedFreshDb, tearDownTestDb } from "./helpers";
import { adjustDeliveryZones, listDeliveryZones, updateDeliveryZone, upsertDeliveryZone } from "@/lib/admin/store";
import { adjustCost, zoneWarnings } from "@/lib/admin/delivery-zones-adjust";

let dbPath: string;

beforeAll(async () => {
  dbPath = await seedFreshDb("delivery-zones-edit");
  await upsertDeliveryZone("Hasta 2 km", 1500, 2);
  await upsertDeliveryZone("Hasta 5 km", 2500, 5);
  await upsertDeliveryZone("Oberá centro", 2000, null);
});

afterAll(() => {
  tearDownTestDb(dbPath);
});

const byName = async (name: string) => (await listDeliveryZones()).find((z) => z.name === name)!;

describe("zonas de delivery: editar sin borrar y subir todas", () => {
  it("cambia el precio de una zona sin tocar las demás", async () => {
    const z = await byName("Hasta 2 km");
    await updateDeliveryZone(z.id, { cost: 1800 });
    expect((await byName("Hasta 2 km")).cost).toBe(1800);
    expect((await byName("Hasta 2 km")).maxKm).toBe(2);
    expect((await byName("Hasta 5 km")).cost).toBe(2500);
  });

  it("cambia nombre y kilómetros, y no deja repetir nombres ni km inválidos", async () => {
    const z = await byName("Hasta 5 km");
    await updateDeliveryZone(z.id, { name: "Hasta 6 km", maxKm: 6 });
    const edited = await byName("Hasta 6 km");
    expect(edited.maxKm).toBe(6);
    expect(edited.cost).toBe(2500);
    await expect(updateDeliveryZone(z.id, { name: "Hasta 2 km" })).rejects.toThrow(/Ya hay otra zona/);
    await expect(updateDeliveryZone(z.id, { maxKm: 500 })).rejects.toThrow(/kilómetros/);
    await expect(updateDeliveryZone(z.id, { cost: -5 })).rejects.toThrow(/costo/);
  });

  it("una zona por distancia puede pasar a ser por nombre", async () => {
    const z = await byName("Hasta 6 km");
    await updateDeliveryZone(z.id, { maxKm: null });
    expect((await byName("Hasta 6 km")).maxKm).toBeNull();
    await updateDeliveryZone(z.id, { maxKm: 6 });
  });

  it("sube todas las zonas un monto fijo", async () => {
    await adjustDeliveryZones("monto", 500);
    expect((await byName("Hasta 2 km")).cost).toBe(2300);
    expect((await byName("Hasta 6 km")).cost).toBe(3000);
    expect((await byName("Oberá centro")).cost).toBe(2500);
  });

  it("sube todas un porcentaje, redondeando a $100", async () => {
    await adjustDeliveryZones("porcentaje", 10);
    expect((await byName("Hasta 2 km")).cost).toBe(2500); // 2530 → 2500
    expect((await byName("Hasta 6 km")).cost).toBe(3300);
    await expect(adjustDeliveryZones("monto", 0)).rejects.toThrow();
  });

  it("calcula los costos nuevos y avisa zonas mal cargadas", () => {
    expect(adjustCost(2310, "porcentaje", 10)).toBe(2500);
    expect(adjustCost(1000, "monto", -2000)).toBe(0);
    const warnings = zoneWarnings([
      { id: 1, name: "A", cost: 2000, maxKm: 2 },
      { id: 2, name: "B", cost: 1500, maxKm: 5 },
      { id: 3, name: "C", cost: 3000, maxKm: 5 },
      { id: 4, name: "D", cost: 100, maxKm: null },
    ]);
    expect(warnings.some((w) => w.includes("«B» queda más lejos"))).toBe(true);
    expect(warnings.some((w) => w.includes("mismos kilómetros"))).toBe(true);
    expect(warnings).toHaveLength(2);
  });
});
