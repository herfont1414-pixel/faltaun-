"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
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
    <div role="status" className="border-b border-amber-500/30 bg-amber-500/15">
      <p className="mx-auto flex max-w-3xl items-center gap-2 px-5 py-2.5 text-[13px] font-medium text-amber-100">
        <Clock className="h-4 w-4 shrink-0 text-amber-300" strokeWidth={2} />
        {text}
      </p>
    </div>
  );
}
