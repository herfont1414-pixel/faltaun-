"use client";

import { useEffect, useState } from "react";
import {
  Tv,
  Smartphone,
  Home,
  LayoutGrid,
  Store,
  Truck,
  Zap,
  Globe,
  CalendarCheck,
  Package,
  Users,
  Wallet,
  BarChart3,
  Receipt,
  Monitor,
  Settings,
  Printer,
  UserCog,
  History,
  Star,
  Carrot,
  ShoppingCart,
  ClipboardList,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/admin/brand-logo";
import { PhoneAccessModal } from "@/components/admin/phone-access-modal";
import { TvManagerModal } from "@/components/admin/tv-manager-modal";
import type { Section } from "@/lib/admin/client-types";

interface ConnectionStatus {
  sync: { enabled: boolean; lastOkAt: number | null; lastError: string | null };
  backup: { enabled: boolean; lastAt: number | null; lastError: string | null; extraError: string | null };
}

const ago = (ms: number | null) => {
  if (!ms) return "nunca";
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 90) return "recién";
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86_400) return `hace ${Math.round(s / 3600)} h`;
  return `hace ${Math.round(s / 86_400)} días`;
};

// Estado de la conexión con la nube y de las copias de seguridad (solo si están activadas en esta PC).
function ConnectionInfo() {
  const [status, setStatus] = useState<ConnectionStatus | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      document.visibilityState === "visible" &&
      fetch("/api/admin/sync-status", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && d && setStatus(d))
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  if (!status || (!status.sync.enabled && !status.backup.enabled)) return null;
  const syncBad = status.sync.enabled && (status.sync.lastError || !status.sync.lastOkAt);
  const backupBad = status.backup.enabled && (status.backup.lastError || status.backup.extraError);
  return (
    <div className="px-4 pt-2 text-[11px] leading-relaxed text-[#8A7864]">
      {status.sync.enabled && (
        <div title={status.sync.lastError ?? "El menú online está al día con este sistema"}>
          <span className={syncBad ? "text-amber-400" : "text-emerald-400"}>●</span> Menú online:{" "}
          {syncBad ? "sin conexión" : `al día (${ago(status.sync.lastOkAt)})`}
        </div>
      )}
      {status.backup.enabled && (
        <div title={status.backup.lastError ?? status.backup.extraError ?? "Copia de seguridad automática de los datos"}>
          <span className={backupBad ? "text-amber-400" : "text-emerald-400"}>●</span> Copia de seguridad: {ago(status.backup.lastAt)}
        </div>
      )}
    </div>
  );
}

interface NavItem {
  label: string;
  Icon: typeof Home;
  section?: Section;
  action?: "kds" | "tv" | "phone";
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Operación",
    items: [
      { label: "Inicio", Icon: Home, section: "inicio" },
      { label: "Mesas", Icon: LayoutGrid, section: "mesas" },
      { label: "Mostrador", Icon: Store, section: "mostrador" },
      { label: "Delivery", Icon: Truck, section: "delivery" },
      { label: "Mostrador express", Icon: Zap, section: "express" },
      { label: "Pedidos web", Icon: Globe, section: "pedidos-web" },
      { label: "Reservas", Icon: CalendarCheck, section: "reservas" },
    ],
  },
  {
    title: "Gestión",
    items: [
      { label: "Productos", Icon: Package, section: "productos" },
      { label: "Ingredientes", Icon: Carrot, section: "ingredientes" },
      { label: "Compras", Icon: ShoppingCart, section: "compras" },
      { label: "Clientes", Icon: Users, section: "clientes" },
      { label: "Fidelidad", Icon: Star, section: "fidelidad" },
      { label: "Ventas", Icon: ClipboardList, section: "ventas" },
      { label: "Caja", Icon: Wallet, section: "caja" },
      { label: "Reportes", Icon: BarChart3, section: "reportes" },
      { label: "Gastos", Icon: Receipt, section: "gastos" },
    ],
  },
  {
    title: "Más",
    items: [
      { label: "Cocina (KDS)", Icon: Monitor, action: "kds" },
      { label: "Madero TV", Icon: Tv, action: "tv" },
      { label: "Usar en el celular", Icon: Smartphone, action: "phone" },
      { label: "Impresión", Icon: Printer, section: "impresion" },
      { label: "Usuarios", Icon: UserCog, section: "usuarios" },
      { label: "Auditoría", Icon: History, section: "auditoria" },
      { label: "Configuración", Icon: Settings, section: "configuracion" },
    ],
  },
];

interface SidebarProps {
  activeSection: Section;
  onNavigate: (section: Section) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  // Contador opcional al lado de una sección (ej.: pedidos web pendientes).
  badges?: Partial<Record<Section, number>>;
}

export function Sidebar({ activeSection, onNavigate, mobileOpen, onCloseMobile, badges }: SidebarProps) {
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [tvOpen, setTvOpen] = useState(false);
  function handleClick(item: NavItem) {
    onCloseMobile();
    if (item.section) {
      onNavigate(item.section);
      return;
    }
    if (item.action === "kds") {
      window.open("/admin/kds", "_blank");
    }
    // Madero TV: manejar los flyers y abrir la pantalla de la tele.
    if (item.action === "tv") setTvOpen(true);
    if (item.action === "phone") setPhoneOpen(true);
  }

  return (
    <>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={onCloseMobile} />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-full w-64 shrink-0 flex-col overflow-y-auto bg-[#17110D] py-5 transition-transform duration-200 ease-out lg:static lg:z-auto lg:w-60 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between px-6 pb-6 pt-1">
          <BrandLogo />
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Cerrar menú"
            className="rounded-lg p-1 text-[#A8957F] hover:bg-white/5 hover:text-white lg:hidden"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-5 px-3.5">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8A7864]">
                {group.title}
              </div>
              <div className="flex flex-col gap-1">
                {group.items.map((item) => {
                  const isActive = item.section && (item.section === activeSection || (activeSection === "zonas" && item.section === "delivery"));
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => handleClick(item)}
                      className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[14.5px] transition ${
                        isActive
                          ? "bg-[#F07A2B] font-semibold text-[#1A0F08]"
                          : "font-medium text-[#EFE3D0] hover:bg-white/[0.06] hover:text-white"
                      }`}
                    >
                      <item.Icon size={18} strokeWidth={isActive ? 2.2 : 1.8} className="shrink-0" />
                      <span className="truncate">{item.label}</span>
                      {item.section && (badges?.[item.section] ?? 0) > 0 && (
                        <span className={`ml-auto min-w-[22px] rounded-full px-1.5 text-center text-[12px] font-bold leading-[22px] ${
                            isActive ? "bg-[#1A0F08] text-[#F07A2B]" : "bg-[#F07A2B] text-[#1A0F08]"
                          }`}>
                          {badges![item.section]}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <ConnectionInfo />
        <div suppressHydrationWarning className="px-4 pb-4 pt-2 text-[11px] text-[#8A7864]" title="Si la PC y la página muestran versiones distintas, la PC no se actualizó">
          Versión {process.env.NEXT_PUBLIC_APP_VERSION ?? "local"}
          {process.env.NEXT_PUBLIC_BUILD_TIME
            ? ` · ${new Date(process.env.NEXT_PUBLIC_BUILD_TIME).toLocaleString("es-AR", {
                day: "2-digit",
                month: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "America/Argentina/Buenos_Aires",
              })}`
            : ""}
        </div>
      </aside>
      {phoneOpen && <PhoneAccessModal onClose={() => setPhoneOpen(false)} />}
      {tvOpen && <TvManagerModal onClose={() => setTvOpen(false)} />}
    </>
  );
}
