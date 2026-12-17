"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { getSoundState, subscribeSound, toggleSfx } from "@/lib/sound";

// Botoncito del encabezado para silenciar los sonidos de carrito/pedido.
// (El de música ambiente se sacó a pedido del local.)
export function SoundButtons() {
  const [sfx, setSfx] = useState(true);

  useEffect(() => {
    const sync = () => setSfx(getSoundState().sfx);
    sync();
    return subscribeSound(sync);
  }, []);

  return (
    <button
      type="button"
      onClick={toggleSfx}
      aria-label={sfx ? "Silenciar sonidos" : "Activar sonidos"}
      aria-pressed={sfx}
      title={sfx ? "Silenciar sonidos" : "Activar sonidos"}
      className={`flex h-8 w-8 items-center justify-center rounded-full border border-white/10 transition hover:border-white/25 ${
        sfx ? "text-stone-300" : "text-stone-500"
      }`}
    >
      {sfx ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
    </button>
  );
}
