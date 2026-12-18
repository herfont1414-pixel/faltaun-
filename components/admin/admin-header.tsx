"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Menu } from "lucide-react";
import type { Section } from "@/lib/admin/client-types";

const SECTION_LABEL: Record<Section, string> = {
  inicio: "Inicio",
  mesas: "Mesas",
  mostrador: "Mostrador",
  "pedidos-web": "Pedidos web",
  productos: "Productos",
  caja: "Caja",
  reportes: "Reportes",
  ventas: "Ventas",
  gastos: "Gastos",
  delivery: "Delivery",
  zonas: "Zonas de delivery",
  express: "Mostrador express",
  reservas: "Reservas",
  clientes: "Clientes",
  impresion: "Impresión",
  configuracion: "Configuración",
  usuarios: "Usuarios",
  auditoria: "Auditoría",
  fidelidad: "Fidelidad",
  ingredientes: "Ingredientes",
  compras: "Compras",
};

const ROLE_LABEL: Record<string, string> = {
  admin: "Administrador",
  encargado: "Encargado",
  mozo: "Mozo",
  cocina: "Cocina",
};

function fmtDateTime(d: Date) {
  const date = d.toLocaleDateString("es-AR", { weekday: "short", day: "2-digit", month: "short" });
  const time = d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  return `${date} · ${time}`;
}

export function AdminHeader({
  section,
  onOpenMenu,
  center,
}: {
  section: Section;
  onOpenMenu: () => void;
  // Controles propios de la sección, al lado del título (ej.: Salón / Terraza en Mesas).
  center?: ReactNode;
}) {
  const router = useRouter();
  const [now, setNow] = useState<Date | null>(null);
  const [user, setUser] = useState<{ name: string; role: string } | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    fetch("/api/admin/me")
      .then((res) => res.json())
      .then((data) => setUser(data.user ?? null))
      .catch(() => setUser(null));
  }, []);

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  const initials = user ? user.name.slice(0, 2).toUpperCase() : "MR";

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#E8DED2] bg-white px-3 sm:px-4 lg:h-[72px] lg:px-6">
      <div className="flex min-w-0 items-center gap-3 lg:gap-5">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Abrir menú"
          className="-ml-1 rounded-lg p-1.5 text-[#7A6A5A] hover:bg-[#F6F1EA] lg:hidden"
        >
          <Menu size={22} />
        </button>
        <h1
          className={`truncate text-[26px] font-extrabold uppercase leading-none text-[#1F1712] lg:text-[34px] ${
            center ? "hidden sm:block" : ""
          }`}
          style={{ fontFamily: "var(--font-title)" }}
        >
          {SECTION_LABEL[section] ?? section}
        </h1>
        {center}
      </div>

      <div className="flex shrink-0 items-center gap-4">
        {now && (
          <span className="hidden whitespace-nowrap text-[14px] capitalize text-[#7A6A5A] md:inline">
            {fmtDateTime(now)}
          </span>
        )}
        <div className="flex items-center gap-2.5 lg:border-l lg:border-[#E8DED2] lg:pl-4">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#17110D] text-[13px] font-bold text-white"
            title={user ? `${user.name} · ${ROLE_LABEL[user.role] ?? user.role}` : undefined}
          >
            {initials}
          </div>
          <div className="hidden leading-tight xl:block">
            <div className="text-[13px] font-semibold text-[#1F1712]">{user?.name ?? "Madero Restó"}</div>
            <div className="text-[11.5px] text-[#7A6A5A]">
              {user ? ROLE_LABEL[user.role] ?? user.role : "gestión interna"}
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            aria-label="Cerrar sesión"
            title="Cerrar sesión"
            className="rounded-lg p-2 text-[#A8957F] hover:bg-[#F6F1EA] hover:text-[#1F1712]"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </header>
  );
}
