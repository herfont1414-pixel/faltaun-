import { Plus, Star } from "lucide-react";
import { iconFor } from "@/components/menu/category-filter";
import type { MenuItem } from "@/lib/types";

interface MenuRowProps {
  item: MenuItem;
  onSelect: (item: MenuItem) => void;
  // Está entre "Lo más pedido".
  popular?: boolean;
}

// Fila compacta de producto, sin foto: icono de la categoría, nombre, descripción breve,
// precio y botón +. Los agotados se ven apagados, con el precio tachado y la etiqueta
// "Sin stock" en lugar del botón; siguen abriendo el modal (que no deja agregarlos y
// ofrece consultar por WhatsApp).
export function MenuRow({ item, onSelect, popular = false }: MenuRowProps) {
  const Icon = iconFor(item.category);
  const price = `$${item.price.toLocaleString("es-AR")}`;

  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className="flex w-full items-center gap-3 border-b border-dotted border-line-strong py-3 text-left transition last:border-b-0 active:bg-base-card"
    >
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${
          item.inStock ? "bg-base-raised text-ember" : "bg-base-soft text-stone-600"
        }`}
      >
        <Icon className="h-5 w-5" strokeWidth={1.5} />
      </span>

      <div className="min-w-0 flex-1">
        <p
          className={`line-clamp-2 text-[17px] font-semibold leading-snug ${
            item.inStock ? "text-stone-100" : "text-stone-500"
          }`}
        >
          {item.name}
        </p>
        {item.description && (
          <p className={`mt-0.5 line-clamp-2 text-[13px] leading-snug ${item.inStock ? "text-stone-400" : "text-stone-600"}`}>
            {item.description}
          </p>
        )}
        {popular && item.inStock && (
          <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-ember px-1.5 py-0.5 text-[10.5px] font-semibold text-[#17110D]">
            <Star className="h-2.5 w-2.5" fill="currentColor" /> Más pedido
          </span>
        )}
      </div>

      <span
        className={`shrink-0 text-[16px] font-semibold tabular-nums ${
          item.inStock ? "text-stone-100" : "text-stone-600 line-through"
        }`}
      >
        {price}
      </span>

      {item.inStock ? (
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-ember text-ember">
          <Plus className="h-5 w-5" strokeWidth={2.5} />
        </span>
      ) : (
        <span className="shrink-0 rounded-full border border-red-400/30 bg-red-500/10 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-red-300">
          Sin stock
        </span>
      )}
    </button>
  );
}
