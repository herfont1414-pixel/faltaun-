import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anyInStockProduct, seedFreshDb, tearDownTestDb } from "./helpers";
import { getPool } from "@/lib/admin/db";
import { listAllProducts, updateProduct } from "@/lib/admin/store";
import { getMenuItems } from "@/lib/menu";
import { importDescriptions } from "@/lib/admin/product-descriptions";
import { readPublishable } from "@/lib/admin/sync";

let dbPath: string;
let product: { id: number; name: string };

beforeAll(async () => {
  dbPath = await seedFreshDb("product-description");
  const p = await anyInStockProduct();
  product = { id: p.id, name: p.name };
  await updateProduct(p.id, { showOnline: true });
});
afterAll(() => tearDownTestDb(dbPath));

describe("descripción de los productos (qué lleva)", () => {
  it("se guarda limpia, se ve en el panel y en el menú online", async () => {
    await updateProduct(product.id, { description: "  Medallón de carne,   cheddar y panceta  " });
    expect((await listAllProducts()).find((p) => p.id === product.id)!.description).toBe("Medallón de carne, cheddar y panceta");
    const item = (await getMenuItems()).find((i) => i.id === String(product.id))!;
    expect(item.description).toBe("Medallón de carne, cheddar y panceta");
    await expect(updateProduct(product.id, { description: "x".repeat(301) })).rejects.toThrow("300");
  });

  it("viaja a la nube con el producto", async () => {
    const pub = await readPublishable(getPool(), []);
    const row = pub.gestion_products.find((r) => Number(r.id) === product.id)!;
    expect(row.description).toBe("Medallón de carne, cheddar y panceta");
  });

  it("carga de varias: busca el nombre sin tildes ni mayúsculas, revisa antes y avisa lo que no encuentra", async () => {
    const text = `${product.name.toUpperCase()}: Doble carne y cheddar\nProducto Que No Existe: algo`;
    const preview = await importDescriptions(text, null, { dryRun: true });
    expect(preview.rows.map((r) => r.status)).toEqual(["actualiza", "no_encontrado"]);
    expect((await listAllProducts()).find((p) => p.id === product.id)!.description).toBe("Medallón de carne, cheddar y panceta");

    await importDescriptions(text, null);
    expect((await listAllProducts()).find((p) => p.id === product.id)!.description).toBe("Doble carne y cheddar");
    expect((await importDescriptions("sin dos puntos", null)).errors[0]).toMatch(/«:»/);
  });
});
