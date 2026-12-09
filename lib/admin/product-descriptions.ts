import { getPool } from "@/lib/admin/db";
import { recordAudit } from "@/lib/admin/auth";
import { cleanDescription } from "@/lib/admin/store";

// Carga de descripciones de varios productos de una vez: se pega una lista, una línea por
// producto, «Nombre: lo que lleva». El nombre se busca sin importar mayúsculas ni tildes.
// Primero se revisa (no guarda nada) y después se confirma.

export interface DescriptionImportRow {
  line: number;
  name: string;
  productId: number | null;
  productName: string | null;
  description: string;
  status: "actualiza" | "igual" | "no_encontrado";
}

const norm = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export async function importDescriptions(
  text: string,
  userId: number | null,
  options: { dryRun?: boolean } = {}
): Promise<{ rows: DescriptionImportRow[]; errors: string[] }> {
  const errors: string[] = [];
  const parsed: { line: number; name: string; description: string }[] = [];
  String(text ?? "")
    .split(/\r?\n/)
    .forEach((raw, i) => {
      if (!raw.trim()) return;
      const at = raw.indexOf(":");
      if (at <= 0) {
        errors.push(`Línea ${i + 1}: falta el «:» entre el producto y la descripción.`);
        return;
      }
      try {
        const description = cleanDescription(raw.slice(at + 1)) ?? "";
        parsed.push({ line: i + 1, name: raw.slice(0, at).trim(), description });
      } catch (error) {
        errors.push(`Línea ${i + 1}: ${(error as Error).message}`);
      }
    });
  if (errors.length) return { rows: [], errors };
  if (!parsed.length) return { rows: [], errors: ["La lista está vacía."] };

  const pool = getPool();
  const { rows: products } = await pool.query<{ id: number; name: string; description: string | null }>(
    "select id, name, description from gestion_products where active = true"
  );
  const byName = new Map(products.map((p) => [norm(p.name), p]));
  const rows: DescriptionImportRow[] = parsed.map((r) => {
    const p = byName.get(norm(r.name));
    if (!p) return { ...r, productId: null, productName: null, status: "no_encontrado" };
    return {
      ...r,
      productId: Number(p.id),
      productName: p.name,
      status: (p.description ?? "") === r.description ? "igual" : "actualiza",
    };
  });

  if (!options.dryRun) {
    const changed = rows.filter((r) => r.status === "actualiza");
    for (const r of changed) {
      await pool.query("update gestion_products set description = $2 where id = $1", [r.productId, r.description || null]);
    }
    if (changed.length) {
      await recordAudit({
        userId,
        action: "product_descriptions",
        entity: "gestion_products",
        newValue: changed.map((r) => ({ producto: r.productName, descripcion: r.description })),
      });
    }
  }
  return { rows, errors: [] };
}
