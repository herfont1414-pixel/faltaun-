"use client";

import { useEffect, useState } from "react";
import { useBusinessConfig } from "@/lib/use-business-config";
import { isOpenNow, nextOpeningText } from "@/lib/opening-hours";

// Aviso arriba de todo cuando el local no está tomando pedidos, así el cliente lo sabe antes
// de armar el pedido (y no recién al final del carrito).
export function ClosedBanner() {
  const config = useBusinessConfig();
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    if (config?.ordersOpen !== false) {
      setText(null);
      return;
    }
    const next = nextOpeningText();
    setText(
      isOpenNow()
        ? "En este momento no estamos tomando pedidos online. Probá en unos minutos o escribinos por WhatsApp."
        : `Ahora estamos cerrados${next ? ` · abrimos ${next}` : ""}. Podés ver el menú y reservar.`
    );
  }, [config?.ordersOpen]);

  if (!text) return null;
  return (
    <div role="status" className="mx-auto max-w-3xl px-5 pt-3">
      <p className="flex items-start gap-2.5 rounded-xl border border-line-ember bg-base-raised px-3.5 py-2.5 text-[13px] font-medium leading-snug text-stone-100">
        <span className="mt-[5px] h-2 w-2 shrink-0 rounded-full bg-ember shadow-[0_0_8px_#F07A2B]" aria-hidden="true" />
        {text}
      </p>
    </div>
  );
}
