"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Sidebar } from "@/components/admin/sidebar";
import { AdminHeader } from "@/components/admin/admin-header";
import { OrderPanel } from "@/components/admin/order-panel";
import { DeliveryConvertModal } from "@/components/admin/delivery-convert-modal";
import { DashboardView } from "@/components/admin/dashboard-view";
import { MostradorView } from "@/components/admin/mostrador-view";
import { DeliveryView } from "@/components/admin/delivery-view";
import { DeliveryZonesView } from "@/components/admin/delivery-zones-view";
import { ProductsView } from "@/components/admin/products-view";
import { WebOrdersView } from "@/components/admin/web-orders-view";
import { CajaView } from "@/components/admin/caja-view";
import { ReportsView } from "@/components/admin/reports-view";
import { SalesDayView } from "@/components/admin/sales-day-view";
import { ReservationsView } from "@/components/admin/reservations-view";
import { ExpensesView } from "@/components/admin/expenses-view";
import { ClientesView } from "@/components/admin/clientes-view";
import { FidelidadView } from "@/components/admin/fidelidad-view";
import { ImpresionView } from "@/components/admin/impresion-view";
import { ConfiguracionView } from "@/components/admin/configuracion-view";
import { UsuariosView } from "@/components/admin/usuarios-view";
import { AuditoriaView } from "@/components/admin/auditoria-view";
import { IngredientesView } from "@/components/admin/ingredientes-view";
import { ComprasView } from "@/components/admin/compras-view";
import { TableOpenModal } from "@/components/admin/table-open-modal";
import { MoveTableModal } from "@/components/admin/move-table-modal";
import { OrderCustomerModal } from "@/components/admin/order-customer-modal";
import { StaleOrdersModal } from "@/components/admin/stale-orders-modal";
import { forgetDirectoryCache } from "@/components/admin/customer-name-input";
import { elapsedShort, money } from "@/lib/admin/format";
import { printOrderDocument } from "@/lib/print-client";
import { playBeep } from "@/lib/admin/beep";
import { changeCents, fromCents, toCents } from "@/lib/admin/payments";
import type { NewOrderInput } from "@/components/admin/mostrador-view";
import { orderTitle } from "@/lib/admin/order-labels";
import { isExtraProduct } from "@/lib/extras";
import type { AdminStateResponse, Section } from "@/lib/admin/client-types";
import type { Catalog, Order, OrderPayment, TableRow, Zone } from "@/lib/admin/types";

// Venta de barra común (la del Mostrador Express): sin mesa, sin delivery y sin ser pedido web ni de WhatsApp.
function isBarra(o: Order) {
  return !o.tableNumber && !o.isDelivery && (o.channel ?? "mostrador") === "mostrador";
}

const MESA_STATUS_LABEL: Record<TableRow["status"], string> = {
  libre: "Libre",
  ocupada: "Ocupada",
  atencion: "Pidió cuenta",
  cobrando: "Cobrando",
};

// Si la sesión venció o no existe (por ejemplo, la cookie quedó de cuando esta PC
// usaba otra base de datos), se vuelve al login en vez de romper la pantalla.
function goToLogin() {
  window.location.href = "/admin/login";
}

async function readJson(res: Response) {
  if (res.status === 401) {
    goToLogin();
    throw new Error("La sesión venció. Volvé a entrar con tu PIN.");
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Error inesperado");
  return data;
}

// Mensaje del sello en el aviso de "Cobrado" (lo que respondió el servidor, no lo que se pidió).
function loyaltyNote(loyalty: { awarded: boolean; reason?: string } | null | undefined) {
  if (!loyalty) return null;
  if (loyalty.awarded) return "+1 sello de fidelidad";
  if (loyalty.reason === "daily_cap") return "Sin sello: ese teléfono ya sumó su sello de hoy";
  return null;
}

async function postJson(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  return readJson(res);
}

async function patchJson(url: string, body?: unknown) {
  const res = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  return readJson(res);
}

export function AdminApp() {
  const [data, setData] = useState<AdminStateResponse | null>(null);
  const [notConfigured, setNotConfigured] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [section, setSection] = useState<Section>("inicio");
  const [zone, setZone] = useState<Zone>("salon");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedTableNumber, setSelectedTableNumber] = useState<number | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>("");
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingTable, setPendingTable] = useState<TableRow | null>(null);
  const [openingTable, setOpeningTable] = useState(false);
  const [editingTable, setEditingTable] = useState(false);
  const [movingTable, setMovingTable] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [showStale, setShowStale] = useState(false);
  const [staleBusy, setStaleBusy] = useState(false);
  // Se cortó la conexión con la PC de la caja (wifi, PC apagada o MaderoSys cerrado).
  const [offline, setOffline] = useState(false);
  const [convertingDelivery, setConvertingDelivery] = useState(false);
  const [convertBusy, setConvertBusy] = useState(false);
  // Pedidos web pendientes (para el aviso y el contador del menú lateral, en cualquier pantalla).
  const [pendingWeb, setPendingWeb] = useState(0);
  const [webAlert, setWebAlert] = useState<string | null>(null);
  // Anular pedidos es solo para admin y encargado (el servidor también lo exige).
  const [canCancel, setCanCancel] = useState(false);
  useEffect(() => {
    fetch("/api/admin/me")
      .then((res) => res.json())
      .then((d: { user?: { role?: string } | null }) => setCanCancel(d.user?.role === "admin" || d.user?.role === "encargado"))
      .catch(() => setCanCancel(false));
  }, []);
  const seenWebIds = useRef<Set<string> | null>(null);
  const sectionRef = useRef<Section>("inicio");
  // Cada cambio hecho desde esta pantalla sube la versión: así una actualización automática
  // que salió antes de ese cambio no lo pisa con datos viejos.
  const stateVersion = useRef(0);
  const busy = useRef(0);

  useEffect(() => {
    sectionRef.current = section;
    if (section === "pedidos-web") setWebAlert(null);
  }, [section]);

  useEffect(() => {
    fetch("/api/admin/state")
      .then(async (res) => {
        if (res.status === 401) {
          goToLogin();
          return null;
        }
        return (await res.json()) as AdminStateResponse & { notConfigured?: boolean; error?: string };
      })
      .then((state) => {
        if (!state) return;
        if (state.notConfigured) {
          setNotConfigured(true);
          return;
        }
        if (!state.catalog) {
          setLoadError(state.error ?? "No se pudo cargar el panel");
          return;
        }
        setData(state);
        setActiveCategory(Object.keys(state.catalog)[0] ?? "");
      })
      .catch(() => setLoadError("No se pudo conectar con el servidor"));
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    // Los avisos largos (por ejemplo, por qué no imprimió) quedan más tiempo para poder leerlos.
    setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), Math.max(2200, msg.length * 60));
  }, []);

  // Pedidos que siguen abiertos desde antes de la jornada actual (que arranca a las 6:00).
  const jornadaStartMs = (() => {
    const day = new Date(Date.now() - 9 * 3600_000).toISOString().slice(0, 10); // hora AR − 6 h
    return new Date(`${day}T09:00:00.000Z`).getTime();
  })();
  const staleOrders = (data?.openOrders ?? []).filter((o) => new Date(o.openedAt).getTime() < jornadaStartMs);

  function applyState(state: AdminStateResponse) {
    stateVersion.current += 1;
    setData(state);
  }

  async function safeCall<T>(fn: () => Promise<T>) {
    busy.current += 1;
    try {
      return await fn();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Error inesperado";
      // Sin red (wifi cortado, la PC de la caja apagada…): el navegador da un error en inglés.
      showToast(
        /failed to fetch|networkerror|load failed|network request failed/i.test(message)
          ? "Sin conexión con la caja: revisá el wifi y probá de nuevo"
          : message
      );
      return null;
    } finally {
      busy.current -= 1;
    }
  }

  // Actualización automática (solo con la pestaña visible): trae mesas, pedidos y los pedidos
  // web pendientes, así lo que entra desde el celular o desde otra PC aparece sin refrescar la
  // página. No interrumpe una acción en curso ni pisa un cambio recién hecho.
  // Con la base en la PC (red del local) consultar es barato: cada 3 s mientras hay movimiento,
  // así lo que carga un mozo en su celular aparece enseguida en la caja y en los otros celulares;
  // si la pantalla no cambia, se espacia hasta 10 s. Si se corta la conexión, se avisa arriba.
  useEffect(() => {
    let cancelled = false;
    let running = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let unchanged = 0;
    let lastSignature = "";
    let lastVersion = stateVersion.current;
    let failures = 0;
    const nextDelay = () => (failures > 0 ? 3_000 : unchanged >= 20 ? 10_000 : unchanged >= 6 ? 6_000 : 3_000);

    async function tick() {
      if (running || document.visibilityState !== "visible") return;
      running = true;
      try {
        const version = stateVersion.current;
        const [stateRes, webRes] = await Promise.all([
          busy.current === 0 ? fetch("/api/admin/state", { cache: "no-store" }) : Promise.resolve(null),
          fetch("/api/admin/web-orders?status=pendiente", { cache: "no-store" }),
        ]);
        if (cancelled) return;
        if (stateRes?.status === 401 || webRes.status === 401) {
          goToLogin();
          return;
        }
        let signature = "";
        if (stateRes?.ok) {
          const text = await stateRes.text();
          signature += text;
          const state = JSON.parse(text) as AdminStateResponse;
          if (!cancelled && state?.catalog && busy.current === 0 && version === stateVersion.current) setData(state);
        }
        if (webRes.ok) {
          const { orders = [] } = (await webRes.json()) as { orders?: { id: string; customerName: string }[] };
          if (cancelled) return;
          signature += "|" + orders.map((o) => o.id).join(",");
          setPendingWeb(orders.length);
          const seen = seenWebIds.current;
          const fresh = seen ? orders.find((o) => !seen.has(o.id)) : undefined;
          // La pantalla "Pedidos web" ya avisa con su propio sonido.
          if (fresh && sectionRef.current !== "pedidos-web") {
            playBeep();
            setWebAlert(`Nuevo pedido web de ${fresh.customerName}`);
          }
          seenWebIds.current = new Set(orders.map((o) => o.id));
        }
        // ¿Hubo movimiento? (algo cambió en el servidor o el usuario hizo algo en la pantalla)
        if (signature !== lastSignature || stateVersion.current !== lastVersion) unchanged = 0;
        else unchanged += 1;
        lastSignature = signature;
        lastVersion = stateVersion.current;
        if (stateRes && !stateRes.ok && stateRes.status >= 500) throw new Error("server");
        if (failures >= 2) showToast("✅ Volvió la conexión con la caja");
        failures = 0;
        setOffline(false);
      } catch {
        // Sin conexión: se reintenta cada 3 s; a la segunda falla seguida se avisa arriba.
        failures += 1;
        if (failures >= 2) setOffline(true);
      } finally {
        running = false;
      }
    }

    async function loop() {
      await tick();
      if (!cancelled) timer = setTimeout(loop, nextDelay());
    }
    loop();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      // Al volver a la pestaña se actualiza enseguida y se retoma el ritmo normal.
      unchanged = 0;
      if (timer) clearTimeout(timer);
      loop();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  function openTable(table: TableRow) {
    if (table.orderId) {
      setSelectedOrderId(table.orderId);
      setSelectedTableNumber(table.number);
      return;
    }
    setPendingTable(table);
  }

  async function confirmOpenTable(details: {
    partySize: number;
    customerName: string;
    waiter: string;
    notes: string;
  }) {
    if (!pendingTable) return;
    setOpeningTable(true);
    const state = await safeCall(() =>
      postJson("/api/admin/open-table", {
        tableNumber: pendingTable.number,
        partySize: details.partySize,
        customerName: details.customerName,
        waiter: details.waiter,
        notes: details.notes,
      })
    );
    setOpeningTable(false);
    if (!state) return;
    applyState(state);
    setSelectedOrderId(state.result.id);
    setSelectedTableNumber(pendingTable.number);
    setPendingTable(null);
  }

  async function confirmEditTable(details: { partySize: number; customerName: string; waiter: string }) {
    if (!selectedOrderId) return;
    setOpeningTable(true);
    const state = await safeCall(() =>
      postJson("/api/admin/table-details", {
        orderId: selectedOrderId,
        partySize: details.partySize,
        customerName: details.customerName,
        waiter: details.waiter,
      })
    );
    setOpeningTable(false);
    if (!state) return;
    applyState(state);
    setEditingTable(false);
    showToast("Mesa actualizada");
  }

  async function saveOrderCustomer(details: { name: string; phone: string; address: string }) {
    if (!selectedOrderId) return;
    setOpeningTable(true);
    const state = await safeCall(() => postJson("/api/admin/order-customer", { orderId: selectedOrderId, ...details }));
    setOpeningTable(false);
    if (!state) return;
    applyState(state);
    setEditingCustomer(false);
    showToast("Datos del pedido actualizados");
  }

  // Cambiar de mesa (destino libre) o juntar mesas (destino ocupado): el panel sigue en la mesa nueva.
  async function moveTable(target: number) {
    if (!selectedOrderId || !selectedTableNumber) return;
    const from = selectedTableNumber;
    setOpeningTable(true);
    const state = await safeCall(() => postJson("/api/admin/move-table", { orderId: selectedOrderId, tableNumber: target }));
    setOpeningTable(false);
    if (!state) return;
    applyState(state);
    setMovingTable(false);
    setSelectedOrderId(state.result.id);
    setSelectedTableNumber(target);
    showToast(state.result.merged ? `Mesa ${from} juntada con la Mesa ${target}` : `Pedido pasado de la Mesa ${from} a la Mesa ${target}`);
  }

  function closePanel() {
    setSelectedOrderId(null);
    setSelectedTableNumber(null);
  }

  // Cargar un producto: se ve en el pedido al instante (suma una unidad a su línea o agrega
  // una línea provisoria) y el servidor confirma después; si lo rechaza (sin stock, sin
  // conexión…) se vuelve a lo guardado.
  async function addProduct(productId: number) {
    if (!selectedOrderId || !data) return;
    const orderId = selectedOrderId;
    const product = Object.values(data.catalog).flat().find((p) => p.id === productId);
    if (product) {
      patchOrderLocally(orderId, (o) => {
        // Un extra (doble carne…) va pegado al último producto cargado: en pantalla se agrega
        // al final y el servidor lo ubica debajo de su producto.
        const line = isExtraProduct(product.name) ? undefined : o.items.find((it) => it.name === product.name && !it.parentId);
        const items = line
          ? o.items.map((it) => (it === line ? { ...it, qty: it.qty + 1 } : it))
          : [
              ...o.items,
              { id: `tmp-${productId}`, name: product.name, price: product.price, qty: 1, sentToKitchen: false, comandaPrintedQty: 0, note: null },
            ];
        return withTotal({ ...o, items });
      });
    }
    qtyPending.current += 1;
    const state = await safeCall(() => postJson("/api/admin/add-item", { orderId, productId }));
    qtyPending.current -= 1;
    if (qtyPending.current > 0) return;
    if (state) applyState(state);
    else reloadState();
    if (state) flushTmpDeltas(orderId, state);
  }

  // "−" tocado sobre una línea recién agregada (todavía sin confirmar): se muestra al instante y
  // se manda al servidor apenas la línea existe de verdad.
  const tmpDeltas = useRef(new Map<number, number>());
  function flushTmpDeltas(orderId: string, state: AdminStateResponse) {
    if (tmpDeltas.current.size === 0) return;
    const order = state.openOrders.find((o) => o.id === orderId);
    const catalogItems = Object.values(state.catalog).flat();
    const pending = Array.from(tmpDeltas.current.entries());
    tmpDeltas.current.clear();
    for (const [productId, delta] of pending) {
      const name = catalogItems.find((p) => p.id === productId)?.name;
      const line = order?.items.find((it) => it.name === name);
      if (line && delta !== 0) void changeQty(line.id, delta);
    }
  }

  // Cambia el pedido en pantalla al instante (sin esperar al servidor, que con la base en
  // la nube tarda): si el servidor lo rechaza (por ejemplo, sin stock) se vuelve a lo real.
  function patchOrderLocally(orderId: string, update: (order: Order) => Order) {
    stateVersion.current += 1; // que una actualización automática vieja no lo pise
    setData((prev) =>
      prev ? { ...prev, openOrders: prev.openOrders.map((o) => (o.id === orderId ? update(o) : o)) } : prev
    );
  }
  const withTotal = (order: Order): Order => ({
    ...order,
    total: order.items.reduce((sum, it) => sum + it.price * it.qty, 0) + (order.isDelivery ? order.shippingCost : 0),
  });

  async function reloadState() {
    try {
      const res = await fetch("/api/admin/state", { cache: "no-store" });
      if (res.ok) applyState((await res.json()) as AdminStateResponse);
    } catch {
      // la actualización automática lo corrige en unos segundos
    }
  }

  // Varios toques seguidos en +/−: cada uno va al servidor, pero la pantalla solo toma la
  // respuesta del último (las anteriores ya están reflejadas y podrían llegar desordenadas).
  const qtyPending = useRef(0);
  async function changeQty(itemId: string, delta: number) {
    if (!selectedOrderId || delta === 0) return;
    const orderId = selectedOrderId;
    // Línea recién agregada que el servidor todavía no confirmó: "+" se carga igual (sumar una
    // unidad es volver a agregar el producto) y "−" se aplica en cuanto el servidor la confirma.
    if (itemId.startsWith("tmp-")) {
      const productId = Number(itemId.slice(4));
      if (delta > 0) {
        for (let i = 0; i < delta; i++) void addProduct(productId);
        return;
      }
      patchOrderLocally(orderId, (o) =>
        withTotal({
          ...o,
          items: o.items.map((it) => (it.id === itemId ? { ...it, qty: it.qty + delta } : it)).filter((it) => it.qty > 0),
        })
      );
      tmpDeltas.current.set(productId, (tmpDeltas.current.get(productId) ?? 0) + delta);
      return;
    }
    patchOrderLocally(orderId, (o) =>
      withTotal({
        ...o,
        items: o.items.map((it) => (it.id === itemId ? { ...it, qty: it.qty + delta } : it)).filter((it) => it.qty > 0),
      })
    );
    qtyPending.current += 1;
    const state = await safeCall(() => postJson("/api/admin/set-qty", { orderId, itemId, delta }));
    qtyPending.current -= 1;
    if (qtyPending.current > 0) return;
    if (state) applyState(state);
    else reloadState(); // falló (sin stock, sin conexión…): se muestra lo que quedó guardado
  }

  // Anular un pedido abierto (nunca cobrado): se borra, libera la mesa y queda en Auditoría.
  async function cancelOrder() {
    if (!selectedOrderId) return;
    const orderId = selectedOrderId;
    const order = data?.openOrders.find((o) => o.id === orderId);
    const label = order?.tableNumber ? `la mesa ${order.tableNumber}` : "este pedido";
    if (!window.confirm(`¿Anular ${label}${order ? ` (${money(order.total)})` : ""}? Se borra sin cobrarse y queda registrado en Auditoría.`)) return;
    const state = await safeCall(() => postJson("/api/admin/cancel-order", { orderId }));
    if (!state) return;
    applyState(state);
    closePanel();
    showToast(order?.tableNumber ? `Mesa ${order.tableNumber} anulada y liberada` : "Pedido anulado");
  }

  // Pedido de mostrador que pasa a delivery: mismos productos, con datos y costo de envío.
  async function convertToDelivery(details: { name: string; phone: string; address: string; zone: string | null }) {
    if (!selectedOrderId) return;
    setConvertBusy(true);
    const state = await safeCall(() => postJson("/api/admin/order-to-delivery", { orderId: selectedOrderId, ...details }));
    setConvertBusy(false);
    if (!state) return;
    applyState(state);
    setConvertingDelivery(false);
    showToast("Pedido pasado a delivery: también lo ves en la pantalla Delivery");
  }

  async function cancelStaleOrders() {
    const total = staleOrders.reduce((sum, o) => sum + o.total, 0);
    if (
      !window.confirm(
        `¿Anular ${staleOrders.length} pedido(s) que quedaron abiertos de días anteriores (${money(total)})? Se borran sin cobrarse, se liberan las mesas y queda registrado en Auditoría.`
      )
    )
      return;
    const state = await safeCall(() => postJson("/api/admin/cancel-stale-orders"));
    if (!state) return;
    applyState(state);
    closePanel();
    showToast(`Se anularon ${state.result?.count ?? staleOrders.length} pedido(s) de días anteriores`);
  }

  async function changeShipping(cost: number) {
    if (!selectedOrderId) return;
    const orderId = selectedOrderId;
    patchOrderLocally(orderId, (o) => withTotal({ ...o, shippingCost: cost }));
    const state = await safeCall(() => postJson("/api/admin/set-shipping", { orderId, shippingCost: cost }));
    if (state) applyState(state);
    else reloadState();
  }

  async function sendKitchen() {
    if (!selectedOrderId) return;
    const order = data?.openOrders.find((o) => o.id === selectedOrderId);
    if (!order || order.items.length === 0) {
      showToast("Agregá productos antes de enviar");
      return;
    }
    // La comanda lleva solo lo nuevo; si todo ya salió impreso no se repite.
    if (!order.items.some((it) => it.qty > it.comandaPrintedQty)) {
      showToast("No hay productos nuevos desde la última comanda. Para sacarla completa tocá «Reimprimir comanda completa».");
      return;
    }
    const orderId = selectedOrderId;
    const state = await safeCall(() => postJson("/api/admin/send-kitchen", { orderId }));
    if (!state) return;
    applyState(state);
    try {
      const result = await printOrderDocument("comanda", orderId);
      showToast(result === "printed" ? "Comanda enviada a cocina (solo lo nuevo)" : "No hay productos nuevos para imprimir");
    } catch (error) {
      showToast(error instanceof Error && error.message ? error.message : "No se pudo imprimir la comanda");
    }
    reloadState(); // trae la marca de "ya impreso" de cada producto
  }

  // Saca de nuevo la comanda con TODO lo que ya se envió a cocina (por si se perdió o falló).
  async function reprintComanda() {
    if (!selectedOrderId) return;
    const order = data?.openOrders.find((o) => o.id === selectedOrderId);
    if (!order?.items.some((it) => it.sentToKitchen)) {
      showToast("Todavía no se envió nada a cocina");
      return;
    }
    try {
      await printOrderDocument("comanda", selectedOrderId, { all: true });
      showToast("Comanda completa reimpresa");
    } catch (error) {
      showToast(error instanceof Error && error.message ? error.message : "No se pudo imprimir la comanda");
    }
  }

  async function printTicket(orderId: string): Promise<boolean> {
    try {
      await printOrderDocument("ticket", orderId);
      // Que la pantalla sepa enseguida que la cuenta ya salió (al cobrar no se vuelve a imprimir).
      void reloadState();
      return true;
    } catch (error) {
      showToast(error instanceof Error && error.message ? error.message : "No se pudo imprimir el ticket");
      return false;
    }
  }

  async function changeNotes(notes: string) {
    if (!selectedOrderId) return;
    const state = await safeCall(() => postJson("/api/admin/set-notes", { orderId: selectedOrderId, notes }));
    if (state) applyState(state);
  }

  async function changeItemNote(itemId: string, note: string) {
    if (!selectedOrderId) return;
    const state = await safeCall(() =>
      postJson("/api/admin/set-item-note", { orderId: selectedOrderId, itemId, note })
    );
    if (state) applyState(state);
  }

  async function requestBill() {
    if (!selectedTableNumber) return;
    const state = await safeCall(() =>
      postJson("/api/admin/request-bill", { tableNumber: selectedTableNumber })
    );
    if (!state) return;
    applyState(state);
    showToast(`Mesa ${selectedTableNumber} pidió la cuenta`);
  }

  async function finalizeOrder(
    payments: OrderPayment[],
    customerId: number | null,
    loyaltyPhone: string | null,
    print = true,
    customerName: string | null = null
  ) {
    if (!selectedOrderId) return;
    const orderId = selectedOrderId;
    const order = data?.openOrders.find((o) => o.id === orderId);
    if (!order || order.items.length === 0) {
      showToast("El pedido no tiene productos para cobrar");
      return;
    }
    const state = await safeCall(() =>
      postJson("/api/admin/finalize-order", {
        orderId,
        payments,
        customerId,
        loyaltyPhone,
        customerName,
      })
    );
    if (!state) return;
    applyState(state);
    if (loyaltyPhone) forgetDirectoryCache(); // si era un cliente nuevo, ya aparece en el buscador
    if (print) printTicket(orderId);
    const changeToGive = payments.reduce(
      (sum, p) => sum + (p.received != null ? changeCents(toCents(p.amount), toCents(p.received)) : 0),
      0
    );
    showToast(
      [
        `Cobrado · ${money(order.total)}`,
        changeToGive > 0 ? `Vuelto ${money(fromCents(changeToGive))}` : null,
        loyaltyNote(state.result?.loyalty),
      ]
        .filter(Boolean)
        .join(" · ")
    );
    closePanel();
  }

  async function newCounterOrder(
    channel: "mostrador" | "whatsapp" = "mostrador",
    customer?: { name: string; phone: string }
  ) {
    const state = await safeCall(() =>
      postJson("/api/admin/counter-order", {
        channel,
        customerName: customer?.name ?? null,
        customerPhone: customer?.phone ?? null,
      })
    );
    if (!state) return;
    applyState(state);
    setSelectedOrderId(state.result.id);
    setSelectedTableNumber(null);
  }

  function openExistingOrder(orderId: string) {
    const order = data?.openOrders.find((o) => o.id === orderId);
    setSelectedOrderId(orderId);
    setSelectedTableNumber(order?.tableNumber ?? null);
  }

  async function newDeliveryOrder(customer: {
    name: string;
    phone: string;
    address: string;
    zone: string | null;
    shippingCost: number;
    channel?: "mostrador" | "whatsapp";
  }) {
    const state = await safeCall(() => postJson("/api/admin/delivery-order", customer));
    if (!state) return;
    applyState(state);
    setSelectedOrderId(state.result.id);
    setSelectedTableNumber(null);
  }

  // Abre en el panel (Delivery o Mostrador) el pedido real de un pedido web
  // aceptado, para marcarlo en camino/entregado, cobrarlo y cerrarlo.
  async function openWebOrder(webOrderId: string) {
    const state = await safeCall(() => postJson(`/api/admin/web-orders/${webOrderId}/order`));
    if (!state) return;
    applyState(state);
    const order = (state.openOrders as Order[]).find((o) => o.id === state.result.orderId);
    if (!order) {
      showToast("Este pedido ya fue cobrado");
      return;
    }
    // Todo lo que no es de mesa (web, WhatsApp, delivery, barra) se atiende desde Mostrador.
    setSection("mostrador");
    setSelectedOrderId(order.id);
    setSelectedTableNumber(null);
  }

  // "Nuevo pedido" de Mostrador: retira (pedido común) o delivery (con su zona), en el canal elegido.
  async function createMostradorOrder(input: NewOrderInput) {
    if (input.delivery) {
      await newDeliveryOrder({
        name: input.name,
        phone: input.phone ?? "",
        address: input.address,
        zone: input.zone,
        shippingCost: 0,
        channel: input.channel,
      });
    } else {
      await newCounterOrder(input.channel, { name: input.name, phone: input.phone ?? "" });
    }
  }

  async function changeDeliveryStatus(status: "preparando" | "en_camino" | "entregado") {
    if (!selectedOrderId) return;
    const state = await safeCall(() => patchJson(`/api/admin/delivery-order/${selectedOrderId}`, { status }));
    if (state) applyState(state);
  }

  if (loadError) {
    return (
      <div className="admin-root">
        <div className="placeholder-view">
          <div className="pv-title">No se pudo abrir el panel</div>
          <div className="pv-sub">
            {loadError.includes("límite")
              ? `${loadError}.`
              : `${loadError}. Actualizá la página; si sigue igual, revisá la conexión a internet.`}
          </div>
        </div>
      </div>
    );
  }

  if (notConfigured) {
    return (
      <div className="admin-root">
        <div className="placeholder-view">
          <div className="pv-title">Falta conectar la base de datos</div>
          <div className="pv-sub">
            Configurá la variable de entorno DATABASE_URL y corré `npm run seed:admin` para cargar
            productos, mesas y clientes.
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="admin-root">
        <div className="empty-hint" style={{ width: "100%" }}>
          Cargando…
        </div>
      </div>
    );
  }

  const currentOrder = selectedOrderId
    ? data.openOrders.find((o) => o.id === selectedOrderId) ?? null
    : null;

  const visibleTables = data.tables.filter((t) => t.zone === zone);
  const showMainWrap =
    section === "mesas" || section === "mostrador" || section === "delivery" || section === "express";

  const expressCatalog: Catalog = { Todos: Object.values(data.catalog).flat() };

  return (
    <div className="admin-root">
      <Sidebar
        activeSection={section}
        onNavigate={setSection}
        mobileOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        badges={{ "pedidos-web": pendingWeb }}
      />

      <div className="admin-main">
        <AdminHeader
          section={section}
          onOpenMenu={() => setSidebarOpen(true)}
          center={
            section === "mesas" ? (
              <div className="seg" role="tablist" aria-label="Zona">
                {(["salon", "terraza"] as const).map((z) => (
                  <button
                    key={z}
                    type="button"
                    role="tab"
                    aria-selected={zone === z}
                    className={`seg-btn ${zone === z ? "active" : ""}`}
                    onClick={() => setZone(z)}
                  >
                    {z === "salon" ? "Salón" : "Terraza"}
                  </button>
                ))}
              </div>
            ) : null
          }
        />

        {canCancel && staleOrders.length > 0 && ["inicio", "mesas", "mostrador", "delivery", "express"].includes(section) && (
          <div className="stale-banner">
            <span>
              Hay <strong>{staleOrders.length}</strong> pedido{staleOrders.length === 1 ? "" : "s"} abierto
              {staleOrders.length === 1 ? "" : "s"} de días anteriores ({money(staleOrders.reduce((sum, o) => sum + o.total, 0))}).
            </span>
            <button type="button" className="btn" style={{ flex: "none" }} onClick={() => setShowStale(true)}>
              Ver cuáles son
            </button>
          </div>
        )}

        {section === "inicio" ? (
        <DashboardView
          tables={data.tables}
          onGoTo={(target) => setSection(target)}
        />
      ) : showMainWrap ? (
        <div className="main-wrap">
          {section === "mesas" ? (
            <div className="floor">
              <div className="mesas-legend">
                <span>
                  <i style={{ background: "var(--green-dark)" }} />
                  Libres {visibleTables.filter((t) => t.status === "libre").length}
                </span>
                <span>
                  <i style={{ background: "var(--accent)" }} />
                  Ocupadas {visibleTables.filter((t) => t.status === "ocupada").length}
                </span>
                <span>
                  <i style={{ background: "var(--amber)" }} />
                  Pidieron cuenta {visibleTables.filter((t) => t.status === "atencion" || t.status === "cobrando").length}
                </span>
              </div>
              <div className="mesas-grid">
                {visibleTables.map((table) => {
                  const order = table.orderId
                    ? data.openOrders.find((o) => o.id === table.orderId)
                    : null;
                  const who =
                    order?.customerName ||
                    [order?.partySize ? `${order.partySize} pers.` : "", order?.waiter ?? ""].filter(Boolean).join(" · ");
                  return (
                    <div
                      key={table.number}
                      className={`mesa-tile ${table.status} ${
                        currentOrder && table.orderId === currentOrder.id ? "selected" : ""
                      }`}
                      onClick={() => openTable(table)}
                    >
                      <span className="mesa-num">{table.number}</span>
                      <span className="mesa-label">{MESA_STATUS_LABEL[table.status]}</span>
                      {order && (
                        <span className="mesa-detail">
                          {order.total > 0 ? `${money(order.total)} · ` : ""}
                          {elapsedShort(order.openedAt)}
                        </span>
                      )}
                      {order && who && <span className="mesa-who">{who}</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : section === "delivery" ? (
            <DeliveryView
              onOpenZones={() => setSection("zonas")}
              openOrders={data.openOrders.filter((o) => o.isDelivery)}
              closedOrders={data.closedOrders.filter((o) => o.isDelivery)}
              onNewOrder={newDeliveryOrder}
              onOpenOrder={openExistingOrder}
            />
          ) : section === "express" ? (
            <MostradorView
              openOrders={data.openOrders.filter((o) => isBarra(o))}
              closedOrders={data.closedOrders.filter((o) => isBarra(o))}
              onNewOrder={() => newCounterOrder("mostrador")}
              onOpenOrder={openExistingOrder}
              title="Mostrador Express"
              newLabel="+ Venta rápida"
              simple
              selectedId={selectedOrderId}
            />
          ) : (
            <MostradorView
              openOrders={data.openOrders.filter((o) => !o.tableNumber)}
              closedOrders={data.closedOrders.filter((o) => !o.tableNumber)}
              onNewOrder={createMostradorOrder}
              onOpenOrder={openExistingOrder}
              onSeeAllClosed={() => setSection("ventas")}
              selectedId={selectedOrderId}
            />
          )}

          <OrderPanel
            order={currentOrder}
            tableNumber={selectedTableNumber}
            titleOverride={currentOrder ? orderTitle(currentOrder) : null}
            catalog={section === "express" ? expressCatalog : data.catalog}
            activeCategory={section === "express" ? "Todos" : activeCategory}
            onChangeCategory={setActiveCategory}
            onAddProduct={addProduct}
            onChangeQty={changeQty}
            onChangeShipping={changeShipping}
            onClose={closePanel}
            onSendKitchen={sendKitchen}
            onRequestBill={requestBill}
            onFinalize={finalizeOrder}
            onChangeDeliveryStatus={currentOrder?.isDelivery ? changeDeliveryStatus : undefined}
            onChangeNotes={changeNotes}
            onChangeItemNote={changeItemNote}
            onPrintTicket={() =>
              currentOrder && void printTicket(currentOrder.id).then((ok) => ok && showToast("🖨️ Ticket enviado a la impresora"))
            }
            onEditTable={() => setEditingTable(true)}
            onMoveTable={() => setMovingTable(true)}
            onEditCustomer={() => setEditingCustomer(true)}
            onCancelOrder={canCancel ? cancelOrder : undefined}
            onReprintComanda={reprintComanda}
            onConvertToDelivery={() => setConvertingDelivery(true)}
          />
        </div>
      ) : section === "productos" ? (
        <ProductsView />
      ) : section === "pedidos-web" ? (
        <WebOrdersView onOpenOrder={openWebOrder} />
      ) : section === "caja" ? (
        <CajaView />
      ) : section === "reportes" ? (
        <ReportsView />
      ) : section === "ventas" ? (
        <SalesDayView />
      ) : section === "reservas" ? (
        <ReservationsView tables={data.tables} />
      ) : section === "gastos" ? (
        <ExpensesView />
      ) : section === "clientes" ? (
        <ClientesView />
      ) : section === "fidelidad" ? (
        <FidelidadView />
      ) : section === "zonas" ? (
        <DeliveryZonesView />
      ) : section === "impresion" ? (
        <ImpresionView />
      ) : section === "configuracion" ? (
        <ConfiguracionView onGoTo={setSection} />
      ) : section === "usuarios" ? (
        <UsuariosView />
      ) : section === "auditoria" ? (
        <AuditoriaView />
      ) : section === "ingredientes" ? (
        <IngredientesView />
      ) : section === "compras" ? (
        <ComprasView />
      ) : null}
      </div>

      {webAlert && (
        <div
          style={{ position: "fixed", top: 70, left: "50%", transform: "translateX(-50%)", zIndex: 75, display: "flex", gap: 10, alignItems: "center", background: "#2c2c2a", color: "#fff", padding: "12px 16px", borderRadius: 12, boxShadow: "0 8px 24px rgba(0,0,0,0.3)" }}
        >
          <span>🔔 {webAlert}</span>
          <button type="button" className="btn btn-primary" style={{ flex: "none", padding: "6px 12px" }} onClick={() => { setWebAlert(null); setSection("pedidos-web"); }}>
            Ver
          </button>
          <button type="button" aria-label="Cerrar aviso" onClick={() => setWebAlert(null)} style={{ background: "transparent", border: 0, color: "#bbb", cursor: "pointer", fontSize: 16 }}>
            ✕
          </button>
        </div>
      )}

      {offline && (
        <div className="offline-banner" role="alert">
          ⚠️ Sin conexión con la caja. Revisá el wifi (y que la PC esté prendida con MaderoSys abierto) — reintentando…
        </div>
      )}

      {toastMsg && (
        <div className="toast-wrap">
          <div className="toast">{toastMsg}</div>
        </div>
      )}

      {showStale && (
        <StaleOrdersModal
          orders={staleOrders}
          busy={staleBusy}
          onClose={() => setShowStale(false)}
          onOpen={(o) => {
            setShowStale(false);
            setSection(o.tableNumber ? "mesas" : "mostrador");
            setSelectedOrderId(o.id);
            setSelectedTableNumber(o.tableNumber ?? null);
          }}
          onCancelOne={async (o) => {
            const label = o.tableNumber ? `la Mesa ${o.tableNumber}` : `el pedido de ${o.customerName ?? "mostrador"}`;
            if (!window.confirm(`¿Anular ${label} (${money(o.total)})? Se borra sin cobrarse y queda en Auditoría.`)) return;
            setStaleBusy(true);
            const state = await safeCall(() => postJson("/api/admin/cancel-order", { orderId: o.id, reason: "Pedido viejo sin cobrar" }));
            setStaleBusy(false);
            if (state) {
              applyState(state);
              if (selectedOrderId === o.id) closePanel();
              showToast("Pedido anulado");
            }
          }}
          onCancelAll={async () => {
            setStaleBusy(true);
            await cancelStaleOrders();
            setStaleBusy(false);
          }}
        />
      )}

      {editingCustomer && currentOrder && (
        <OrderCustomerModal
          initial={{ name: currentOrder.customerName, phone: currentOrder.customerPhone, address: currentOrder.customerAddress }}
          isDelivery={currentOrder.isDelivery}
          busy={openingTable}
          onCancel={() => setEditingCustomer(false)}
          onConfirm={saveOrderCustomer}
        />
      )}

      {movingTable && currentOrder && selectedTableNumber && data && (
        <MoveTableModal
          fromTable={selectedTableNumber}
          tables={data.tables}
          busy={openingTable}
          onCancel={() => setMovingTable(false)}
          onConfirm={moveTable}
        />
      )}

      {editingTable && currentOrder && selectedTableNumber && (
        <TableOpenModal
          mode="edit"
          tableNumber={selectedTableNumber}
          busy={openingTable}
          initial={{ partySize: currentOrder.partySize, customerName: currentOrder.customerName, waiter: currentOrder.waiter }}
          onCancel={() => setEditingTable(false)}
          onConfirm={confirmEditTable}
        />
      )}

      {convertingDelivery && currentOrder && (
        <DeliveryConvertModal
          busy={convertBusy}
          initial={{ name: currentOrder.customerName, phone: currentOrder.customerPhone }}
          onCancel={() => setConvertingDelivery(false)}
          onConfirm={convertToDelivery}
        />
      )}

      {pendingTable && (
        <TableOpenModal
          tableNumber={pendingTable.number}
          busy={openingTable}
          onCancel={() => setPendingTable(null)}
          onConfirm={confirmOpenTable}
        />
      )}
    </div>
  );
}
