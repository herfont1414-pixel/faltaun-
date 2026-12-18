import type { DeliveryZone } from "@/lib/admin/types";

export type AdjustMode = "monto" | "porcentaje";

// Nuevo costo de envío al subir (o bajar) todas las zonas juntas.
// Por porcentaje se redondea a $100 para que no queden precios como $2.310.
export function adjustCost(cost: number, mode: AdjustMode, value: number): number {
  if (!Number.isFinite(value)) return cost;
  const next = mode === "monto" ? cost + value : Math.round((cost * (1 + value / 100)) / 100) * 100;
  return Math.max(0, Math.round(next));
}

// Avisos para que las zonas por distancia no queden mal cargadas.
export function zoneWarnings(zones: DeliveryZone[]): string[] {
  const warnings: string[] = [];
  const byKm = zones.filter((z) => z.maxKm !== null).sort((a, b) => (a.maxKm as number) - (b.maxKm as number));
  for (let i = 1; i < byKm.length; i++) {
    const prev = byKm[i - 1];
    const cur = byKm[i];
    if (cur.maxKm === prev.maxKm) {
      warnings.push(`«${prev.name}» y «${cur.name}» tienen los mismos kilómetros (${cur.maxKm} km).`);
    } else if (cur.cost < prev.cost) {
      warnings.push(`«${cur.name}» queda más lejos que «${prev.name}» pero cobra menos.`);
    }
  }
  return warnings;
}
