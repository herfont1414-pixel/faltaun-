// Extras que van "pegados" a otro producto del pedido (doble carne, medallón extra, salsa extra,
// extra combo…): al cargarlos quedan atados a lo último que se cargó, y en el pedido, la comanda
// y el ticket salen justo debajo de ese producto, con un "+".
const EXTRA = /\bextra\b|doble carne|\badicional\b|\bagregado\b/i;

export function isExtraProduct(name: string): boolean {
  return EXTRA.test(name);
}

// Ordena las líneas dejando cada extra justo debajo de su producto (respeta el orden en que se
// cargaron). Un extra cuyo producto ya no está queda como una línea más.
export function nestExtras<T extends { id: string; parentId?: string | null }>(items: T[]): T[] {
  const ids = new Set(items.map((it) => it.id));
  const children = new Map<string, T[]>();
  const top: T[] = [];
  for (const it of items) {
    if (it.parentId && ids.has(it.parentId)) {
      const list = children.get(it.parentId) ?? [];
      list.push(it);
      children.set(it.parentId, list);
    } else {
      top.push(it);
    }
  }
  const out: T[] = [];
  for (const it of top) {
    out.push(it);
    for (const c of children.get(it.id) ?? []) out.push(c);
  }
  return out;
}

// Orden de carga: número creciente aunque se carguen dos cosas en el mismo milisegundo.
let lastSeq = 0;
export function nextItemSeq(): number {
  lastSeq = Math.max(Date.now() * 1000, lastSeq + 1);
  return lastSeq;
}
