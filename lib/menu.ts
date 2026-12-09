import { getPool, isDbConfigured } from "@/lib/admin/db";
import type { DbClient } from "@/lib/admin/db";
import { ensureSeeded } from "@/lib/admin/seed";
import { isCloudRole } from "@/lib/admin/role";
import { sampleMenu } from "@/lib/data/sample-menu";
import { isOnlineAvailable } from "@/lib/menu-availability";
import type { MenuItem } from "@/lib/types";

export async function getMenuItems(): Promise<MenuItem[]> {
  if (!isDbConfigured()) {
    return sampleMenu.filter((i) => i.inStock);
  }

  try {
    await ensureSeeded();
    const pool = getPool();
    const { rows } = await pool.query<{
      id: number;
      name: string;
      price: string;
      category_name: string;
      in_stock: boolean;
      stock_qty: number | null;
      show_online: boolean;
      description: string | null;
    }>(`
      select p.id, p.name, p.price, p.in_stock, p.stock_qty, p.show_online, p.description, c.name as category_name
      from gestion_products p
      join gestion_categories c on c.id = p.category_id
      where p.active = true
      order by c.sort_order, p.name
    `);

    // Sin productos cargados todavía: menú de ejemplo. Si hay productos pero ninguno
    // está disponible (todos ocultos o agotados), el menú queda vacío a propósito.
    // (En la nube, antes de que la PC mande el menú, no se muestra uno inventado: queda vacío.)
    if (rows.length === 0) return isCloudRole() ? [] : sampleMenu.filter((i) => i.inStock);

    // Solo se ofrece lo habilitado para el menú online y con existencias; lo demás
    // sigue en el sistema (admin, informes, historial) pero no se muestra.
    return rows
      .filter((r) =>
        isOnlineAvailable({ active: true, showOnline: r.show_online, inStock: r.in_stock, stockQty: r.stock_qty })
      )
      .map((r) => ({
        id: String(r.id),
        name: r.name,
        description: r.description ?? "",
        price: parseFloat(r.price),
        image_url: null,
        category: r.category_name,
        featured: false,
        inStock: true,
      }));
  } catch {
    return isCloudRole() ? [] : sampleMenu.filter((i) => i.inStock);
  }
}

// Nombres de los productos más vendidos (de más a menos), según los últimos pedidos cobrados.
export async function popularProductNames(db: DbClient = getPool()): Promise<string[]> {
  const { rows: sold } = await db.query<{ product_name: string }>(
    `select oi.product_name, sum(oi.qty) as total
     from gestion_order_items oi
     where oi.order_id in (
       select id from gestion_orders where status = 'cerrada' order by closed_at desc limit ${POPULAR_WINDOW}
     )
     group by oi.product_name
     order by sum(oi.qty) desc, oi.product_name
     limit 30`
  );
  return sold.map((r) => r.product_name);
}

async function publishedPopularNames(): Promise<string[]> {
  const { rows } = await getPool().query<{ value: string | null }>("select value from gestion_meta where key = 'menu_popular_names'");
  try {
    const parsed = JSON.parse(rows[0]?.value ?? "[]");
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

// Destacados del menú público. Todo se calcula con datos que ya existen (ventas
// cerradas y la tabla gestion_meta): sin cambios de esquema.
export interface MenuHighlights {
  // Ids de los productos más pedidos, del primero al último.
  popularIds: string[];
  // Especial del día activo (producto + texto breve y, si se cargó para ese producto, su
  // foto), o null si no hay.
  // id2: segundo producto opcional que se muestra junto al primero.
  special: { id: string; id2?: string; text: string; imageUrl?: string } | null;
}

const POPULAR_MAX = 6;
// Con menos productos con ventas que esto, la sección no se muestra: no se inventa un ranking.
const POPULAR_MIN = 3;
// Se mira lo vendido en los últimos pedidos cerrados, así el ranking sigue a la carta actual.
const POPULAR_WINDOW = 500;
// Adicionales (salsa extra, doble carne…): venden mucho pero no son "lo más pedido".
const EXTRA_NAME = /extra|adicional|doble carne/i;

export async function getMenuHighlights(items: MenuItem[]): Promise<MenuHighlights | null> {
  if (!isDbConfigured()) return null;
  try {
    const pool = getPool();
    const byName = new Map(items.map((i) => [i.name, i]));

    // En la PC se calcula con los pedidos cobrados; en la nube no hay pedidos: la PC manda el
    // ranking ya armado (clave menu_popular_names de gestion_meta, ver sync.ts).
    const soldNames = isCloudRole() ? await publishedPopularNames() : await popularProductNames();
    const ranked = soldNames
      .map((name) => byName.get(name))
      .filter((i): i is MenuItem => !!i && i.inStock && !EXTRA_NAME.test(i.name));
    const popularIds = ranked.length >= POPULAR_MIN ? ranked.slice(0, POPULAR_MAX).map((i) => i.id) : [];

    const { rows: meta } = await pool.query<{ key: string; value: string | null }>(
      `select key, value from gestion_meta
       where key in ('menu_special_active', 'menu_special_id', 'menu_special_id2', 'menu_special_text', 'menu_special_image_product', 'menu_special_image_v')`
    );
    const cfg = Object.fromEntries(meta.map((m) => [m.key, m.value ?? ""]));
    const special: MenuHighlights["special"] =
      cfg.menu_special_active === "1" && cfg.menu_special_id && items.some((i) => i.id === cfg.menu_special_id)
        ? { id: cfg.menu_special_id, text: (cfg.menu_special_text ?? "").trim().slice(0, 140) }
        : null;
    if (special && cfg.menu_special_id2 && cfg.menu_special_id2 !== special.id && items.some((i) => i.id === cfg.menu_special_id2)) {
      special.id2 = cfg.menu_special_id2;
    }
    // La foto solo se muestra si se subió para el producto que hoy es el especial.
    if (special && cfg.menu_special_image_v && cfg.menu_special_image_product === special.id) {
      special.imageUrl = `/api/menu-special/image?v=${encodeURIComponent(cfg.menu_special_image_v)}`;
    }

    return { popularIds, special };
  } catch {
    // Los destacados son un extra: si algo falla, el menú se muestra igual, sin ellos.
    return null;
  }
}
