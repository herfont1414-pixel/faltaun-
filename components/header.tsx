"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Receipt, Star } from "lucide-react";
import { OrderHistoryModal } from "@/components/menu/order-history-modal";
import { SoundButtons } from "@/components/menu/sound-buttons";

export function Header() {
  const [showHistory, setShowHistory] = useState(false);
  // En la portada ya está el logo grande: el chico aparece al bajar.
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 180);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/5 bg-base/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-3 max-[379px]:px-3">
          <Image
            src="/logo-dark.png"
            alt="Madero Restó"
            width={480}
            height={231}
            priority
            className={`h-11 w-auto max-[539px]:hidden [clip-path:inset(2%_0_0_0)] transition-opacity duration-200 ${
              scrolled ? "opacity-100" : "opacity-0"
            }`}
          />
          <div className="flex items-center gap-2 max-[379px]:gap-1">
            <SoundButtons />
            <Link
              href="/fidelidad"
              aria-label="Mis sellos (tarjeta de fidelidad)"
              title="Mis sellos"
              className="flex h-8 items-center justify-center gap-1.5 rounded-full border border-white/10 px-2 text-stone-300 transition hover:border-white/25 min-[420px]:px-3"
            >
              <Star className="h-4 w-4" />
              <span className="hidden text-[13px] min-[420px]:inline">Sellos</span>
            </Link>
            <button
              type="button"
              onClick={() => setShowHistory(true)}
              title="Mis pedidos"
              className="flex h-8 items-center justify-center gap-1.5 rounded-full border border-white/10 px-2.5 text-stone-300 transition hover:border-white/25"
            >
              <Receipt className="h-4 w-4" />
              <span className="whitespace-nowrap text-[13px]">Mis pedidos</span>
            </button>
            <a
              href="#reservas"
              className="rounded-full border border-ember/40 px-4 py-1.5 max-[379px]:px-2.5 text-sm max-[379px]:text-[13px] text-ember-soft transition hover:bg-ember/10"
            >
              Reservar
            </a>
          </div>
        </div>
      </header>

      {/* Fuera del <header>: su backdrop-blur-md crea un containing block para
          "position: fixed" y rompía el posicionamiento de este modal. */}
      {showHistory && <OrderHistoryModal onClose={() => setShowHistory(false)} />}
    </>
  );
}
