import type { AdminState } from "@/lib/admin/types";

export type AdminStateResponse = AdminState;

export type Section =
  | "inicio"
  | "mesas"
  | "mostrador"
  | "pedidos-web"
  | "productos"
  | "caja"
  | "reportes"
  | "ventas"
  | "gastos"
  | "delivery"
  | "zonas"
  | "express"
  | "reservas"
  | "clientes"
  | "fidelidad"
  | "impresion"
  | "configuracion"
  | "usuarios"
  | "auditoria"
  | "ingredientes"
  | "compras";
