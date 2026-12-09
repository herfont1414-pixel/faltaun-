import { money } from "@/lib/admin/format";
import type { PrintConfig } from "@/lib/admin/types";
import type { PrintableOrder } from "@/lib/admin/print";

export function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Tamaños pensados para impresoras térmicas de ticket (58/80mm), que suelen
// quedar diminutos si se usan los px "de pantalla" típicos de una web. El
// cuerpo arranca en 16px (~12pt) y el encabezado bien grande para que se lea
// de lejos; "pequeña" achica pero sin bajar de un piso legible en papel.
function fontPx(size: "normal" | "pequena", normal: number, pequena: number) {
  return size === "pequena" ? pequena : normal;
}

function baseStyles(config: PrintConfig) {
  return `
    @page { size: ${config.paperWidthMm}mm auto; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body {
      width: ${config.paperWidthMm}mm;
      max-width: ${config.paperWidthMm}mm;
      padding: 8px 8px 16px;
      font-family: "Courier New", monospace;
      color: #000;
      background: #fff;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .row { display: flex; justify-content: space-between; gap: 8px; page-break-inside: avoid; }
    hr { border: none; border-top: 1px dashed #000; margin: 8px 0; }
    .header-text { font-size: ${fontPx(config.fontSizeHeader, 22, 18)}px; line-height: 1.3; }
    .body-text { font-size: ${fontPx(config.fontSizeBody, 16, 13)}px; line-height: 1.4; }
    .footer-text { font-size: ${fontPx(config.fontSizeFooter, 13, 11)}px; line-height: 1.3; }
    .area-block { margin-top: 10px; page-break-inside: avoid; }
    /* Nota de ítem en el ticket del cliente: chica y discreta. En la
       comanda de cocina se usa .comanda-item-note, bien destacada, más
       abajo — son casos distintos a propósito. */
    .item-note { font-size: ${fontPx(config.fontSizeBody, 16, 13) - 2}px; color: #333; margin: 1px 0 2px 10px; }
    .logo-img { display: block; margin: 0 auto 6px; max-width: 70%; max-height: 90px; object-fit: contain; }
    /* Comanda de cocina: el título de mesa/origen va en negrita a tamaño
       normal (no gigante), y el detalle de platos se destaca más grande
       y en negrita para leerse rápido desde lejos. */
    .comanda-origin { font-size: ${fontPx(config.fontSizeHeader, 22, 18)}px; font-weight: 700; line-height: 1.3; }
    .comanda-item { font-size: ${fontPx(config.fontSizeBody, 18, 15)}px; font-weight: 700; line-height: 1.4; }
    .comanda-item-note { font-size: ${fontPx(config.fontSizeBody, 16, 13)}px; font-weight: 700; margin: 0 0 4px 12px; }
  `;
}

// Modo ahorro de papel: junta las líneas del mismo producto CON la misma aclaración
// (una burger "sin tomate" nunca se mezcla con una normal).
function groupForPrint<T extends { name: string; qty: number; note?: string | null; extra?: boolean }>(items: T[], paperSaving: boolean): T[] {
  // Con extras pegados a un producto no se junta nada: el orden "producto + su extra" importa más.
  if (!paperSaving || items.some((it) => it.extra)) return items;
  const order: string[] = [];
  const map = new Map<string, T>();
  for (const item of items) {
    const key = `${item.name}\u0000${item.note ?? ""}`;
    const existing = map.get(key);
    if (existing) {
      existing.qty += item.qty;
    } else {
      map.set(key, { ...item });
      order.push(key);
    }
  }
  return order.map((key) => map.get(key)!);
}

// Notas que van a la cocina: solo lo que escribió el cliente o el mozo. Los datos de cobro
// que el sistema agrega al pedido web ("Pedido web", "Paga: transferencia…", "con $…,
// vuelto $…") no le sirven a la cocina y se sacan de la comanda.
export function kitchenNotes(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const kept = notes
    .split(" · ")
    .map((part) => part.trim())
    .filter((part) => part && !/^pedido web$/i.test(part) && !/^paga:/i.test(part) && !/^con \$[\d.,]+, vuelto/i.test(part));
  return kept.length ? kept.join(" · ") : null;
}

export function wrap(config: PrintConfig, body: string) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Impresión</title>
<style>${baseStyles(config)}</style>
</head>
<body data-paper-mm="${config.paperWidthMm}">
${body}
</body>
</html>`;
}

export interface ComandaPrintData {
  orderId: string;
  tableNumber: number | null;
  origin: "mesa" | "mostrador" | "delivery";
  customerName: string | null;
  partySize: number | null;
  waiter?: string | null;
  takeAway?: boolean;
  openedAt: string;
  notes: string | null;
  // Comanda de lo agregado a un pedido que ya había salido antes: lleva el rótulo AGREGADO.
  addition?: boolean;
  areas: { name: string; items: { name: string; qty: number; note: string | null; extra?: boolean; extraOf?: string | null }[] }[];
}

// Arma los datos de impresión de la comanda a partir de lo que devuelve
// getPrintableOrder, agrupando por área. La usan tanto la ruta HTML
// (navegador) como la ruta ESC/POS (impresión directa), para no repetir
// este mapeo en los dos lugares.
export function toComandaPrintData(order: PrintableOrder): ComandaPrintData {
  return {
    orderId: order.orderId,
    tableNumber: order.tableNumber,
    origin: order.origin,
    customerName: order.customerName,
    partySize: order.partySize,
    waiter: order.waiter,
    takeAway: order.takeAway,
    openedAt: order.openedAt,
    notes: kitchenNotes(order.notes),
    addition: order.addition,
    areas: order.areas.map((name) => ({
      name,
      items: order.items
        .filter((it) => it.area === name)
        .map((it) => ({ name: it.name, qty: it.qty, note: it.note, extra: it.extra, extraOf: it.extraOf })),
    })),
  };
}

// Datos de la comanda que comparten la versión HTML y la ESC/POS.
export function comandaHeader(data: ComandaPrintData) {
  const origin =
    data.origin === "delivery" ? "DELIVERY" : data.tableNumber ? `MESA ${data.tableNumber}` : "MOSTRADOR";
  const time = new Date(data.openedAt).toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const lines = [`Venta: # ${data.orderId.slice(0, 8).toUpperCase()}`, time];
  if (data.customerName) lines.push(`Cliente: ${data.customerName}`);
  if (data.partySize) lines.push(`Personas: ${data.partySize}`);
  if (data.waiter) lines.push(`Mozo: ${data.waiter}`);
  if (data.takeAway) lines.push("Para llevar");
  return { origin, lines };
}

// Comanda de cocina, al estilo de la que ya usaba el local: origen bien grande, los datos
// del pedido abajo y cada producto en letra grande con la cantidad adelante; la aclaración
// de cada producto ("sin tomate", "doble") va justo debajo de ese producto. Sin precios ni
// forma de pago, que a la cocina no le sirven.
export function renderComandaHtml(data: ComandaPrintData, config: PrintConfig): string {
  const { origin, lines } = comandaHeader(data);
  const big = fontPx(config.fontSizeBody, 26, 22);
  const noteSize = fontPx(config.fontSizeBody, 19, 16);

  const areasHtml = data.areas
    .map((area) => {
      const items = groupForPrint(area.items, config.paperSavingMode);
      if (items.length === 0) return "";
      return `
        <div class="area-block">
          <div class="bold" style="font-size:${noteSize}px">${escapeHtml(area.name.toUpperCase())}</div>
          ${items
            .map(
              (item) => `
            <div style="font-size:${big}px;font-weight:800;line-height:1.15;margin-top:${item.extra ? 2 : 8}px;${item.extra ? "margin-left:18px;" : ""}page-break-inside:avoid">
              ${item.extra ? "+ " : ""}${item.qty} ${escapeHtml(item.name.toUpperCase())}${item.extraOf ? ` <span style="font-size:${noteSize}px">(para ${escapeHtml(item.extraOf.toUpperCase())})</span>` : ""}
            </div>
            ${item.note ? `<div style="font-size:${noteSize}px;font-weight:700;margin:2px 0 0 14px">&gt; ${escapeHtml(item.note)}</div>` : ""}`
            )
            .join("")}
        </div>`;
    })
    .join("");

  const body = `
    <div class="center" style="font-size:${fontPx(config.fontSizeHeader, 28, 24)}px;font-weight:800;line-height:1.2">${escapeHtml(origin)}</div>
    ${data.addition ? `<div class="center" style="font-size:${noteSize}px;font-weight:800;margin-top:4px">** AGREGADO **</div>` : ""}
    <div class="body-text" style="margin-top:6px">${lines.map(escapeHtml).join("<br />")}</div>
    <hr />
    ${areasHtml || `<div class="center body-text">Sin productos enviados</div>`}
    ${data.notes ? `<hr /><div class="bold" style="font-size:${noteSize}px">NOTAS:</div><div class="bold" style="font-size:${noteSize}px">${escapeHtml(data.notes)}</div>` : ""}
  `;

  return wrap(config, body);
}

export interface TicketPrintData {
  orderId: string;
  tableNumber: number | null;
  origin: "mesa" | "mostrador";
  isDelivery: boolean;
  status: "abierta" | "cerrada";
  customerName: string | null;
  customerPhone: string | null;
  customerAddress: string | null;
  openedAt: string;
  items: { name: string; qty: number; price: number; note: string | null }[];
  shippingCost: number;
  total: number;
  paymentMethod: string | null;
  payments: { method: string; amount: number; receivedAmount?: number | null; changeAmount?: number | null }[];
  logoUrl?: string | null;
}

const PAYMENT_LABELS: Record<string, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  cuenta_corriente: "Cta. Cte.",
};

export function renderTicketHtml(data: TicketPrintData, config: PrintConfig): string {
  const originLabel = data.isDelivery
    ? "Delivery"
    : data.tableNumber
      ? `Mesa ${data.tableNumber}`
      : "Mostrador";
  const time = new Date(data.openedAt).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" });
  const shortId = data.orderId.slice(0, 8).toUpperCase();
  const items = groupForPrint(data.items, config.paperSavingMode);

  const itemsHtml = items
    .map(
      (item) => `
      <div class="row body-text">
        <span>${item.qty}x ${escapeHtml(item.name)}</span>
        <span>${money(item.price * item.qty)}</span>
      </div>
      ${item.note ? `<div class="item-note">- ${escapeHtml(item.note)}</div>` : ""}`
    )
    .join("");

  const paymentLine =
    data.status === "cerrada"
      ? data.payments.length > 1
        ? data.payments
            .map(
              (p) =>
                `<div class="row body-text"><span>${escapeHtml(PAYMENT_LABELS[p.method] ?? p.method)}</span><span>${money(p.amount)}</span></div>`
            )
            .join("")
        : `<div class="row body-text bold"><span>Medio de pago</span><span>${
            data.paymentMethod ? PAYMENT_LABELS[data.paymentMethod] ?? data.paymentMethod : "—"
          }</span></div>`
      : `<div class="row body-text"><span>Estado</span><span>Precuenta (sin cobrar)</span></div>`;

  // Efectivo con "recibido" cargado: se muestra lo que entregó el cliente y el
  // vuelto. Es informativo; el total y la caja son siempre el importe aplicado.
  const cashDetailHtml =
    data.status === "cerrada"
      ? data.payments
          .filter((p) => p.receivedAmount != null)
          .map(
            (p) =>
              `<div class="row body-text"><span>Recibido</span><span>${money(p.receivedAmount ?? 0)}</span></div>` +
              `<div class="row body-text bold"><span>Vuelto</span><span>${money(p.changeAmount ?? 0)}</span></div>`
          )
          .join("")
      : "";

  const customerHtml =
    data.customerName || data.customerPhone || data.customerAddress
      ? `
        <hr />
        ${data.customerName ? `<div class="body-text">${escapeHtml(data.customerName)}</div>` : ""}
        ${data.customerPhone ? `<div class="body-text">${escapeHtml(data.customerPhone)}</div>` : ""}
        ${data.customerAddress ? `<div class="body-text">${escapeHtml(data.customerAddress)}</div>` : ""}
      `
      : "";

  const body = `
    ${data.logoUrl ? `<img class="logo-img" src="${escapeHtml(data.logoUrl)}" alt="" />` : ""}
    ${config.headerText ? `<div class="center bold header-text">${escapeHtml(config.headerText)}</div>` : ""}
    <div class="center bold header-text" style="margin-top: 4px">${escapeHtml(originLabel)}</div>
    <div class="center body-text">Pedido #${shortId} · ${time}</div>
    ${customerHtml}
    <hr />
    ${itemsHtml || `<div class="center body-text">Sin productos</div>`}
    ${
      data.isDelivery && data.shippingCost > 0
        ? `<div class="row body-text"><span>Envío</span><span>${money(data.shippingCost)}</span></div>`
        : ""
    }
    <hr />
    <div class="row bold header-text"><span>TOTAL</span><span>${money(data.total)}</span></div>
    ${paymentLine}
    ${cashDetailHtml}
    ${config.footerText ? `<hr /><div class="center footer-text">${escapeHtml(config.footerText)}</div>` : ""}
  `;

  return wrap(config, body);
}
