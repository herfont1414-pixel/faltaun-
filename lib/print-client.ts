interface DirectPrintResponse {
  ok: boolean;
  reason?: "not_configured" | "unsupported_platform" | "print_failed" | "unauthorized" | "bad_request" | "nothing_new";
  detail?: string;
}

// Intenta imprimir directo en la impresora térmica vía el agente local
// ESC/POS (ver /api/admin/print-direct): sin diálogo de impresión. Solo
// funciona cuando la página se abre desde la instancia local de Windows
// (localhost) con la impresión directa activada en Impresión; contra el
// deploy de Vercel el endpoint contesta unsupported_platform.
// Devuelve el motivo del fallo en vez de tragárselo, para poder decidir qué
// hacer: ver printOrderDocument.
async function printDirect(type: "comanda" | "ticket", orderId: string, all: boolean): Promise<DirectPrintResponse> {
  try {
    const res = await fetch("/api/admin/print-direct", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, orderId, all }),
    });
    const data = (await res.json().catch(() => null)) as DirectPrintResponse | null;
    if (data && typeof data.ok === "boolean") return data;
    return { ok: false, reason: res.status === 401 ? "unauthorized" : "bad_request" };
  } catch {
    return { ok: false, reason: "bad_request" };
  }
}

// Imprime la comanda o el ticket de un pedido:
// 1. Impresión directa ESC/POS (sin diálogo).
// 2. Si no está disponible (no configurada, o la página no corre en el
//    servidor local de Windows), cae al navegador como siempre.
// 3. Si SÍ estaba configurada y disponible pero Windows/la impresora fallaron
//    (apagada, sin papel, nombre mal escrito), no se abre el diálogo del
//    navegador por sorpresa en medio del servicio: se muestra el motivo y se
//    pregunta si se quiere imprimir con el navegador.
//
// La comanda imprime solo lo que todavía no salió ("Enviar a cocina" de nuevo no repite lo
// anterior); con { all: true } se reimprime completa. Devuelve "nothing_new" si no había
// productos nuevos (no se imprimió nada).
// ¿La página está abierta en la PC de la caja (la que tiene la impresora)? Desde un celular o
// desde otra PC, imprimir "con el navegador" abriría el diálogo de impresión de ESE equipo, que
// no tiene la térmica: ahí no sirve, así que se avisa qué pasó.
function onCajaPc() {
  return typeof window !== "undefined" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname);
}

function remoteFailure(direct: DirectPrintResponse): Error {
  if (direct.reason === "print_failed") {
    return new Error(`La impresora de la caja no respondió${direct.detail ? `: ${direct.detail}` : ""}. Fijate que esté prendida y con papel.`);
  }
  if (direct.reason === "not_configured") {
    return new Error("Para imprimir desde el celular, activá la «Impresión directa» en Impresión (en la PC de la caja).");
  }
  return new Error("No se pudo imprimir en la impresora de la caja.");
}

export async function printOrderDocument(
  type: "comanda" | "ticket",
  orderId: string,
  options: { all?: boolean } = {}
): Promise<"printed" | "nothing_new"> {
  const all = options.all === true;
  const direct = await printDirect(type, orderId, all);
  if (direct.ok) return "printed";
  if (direct.reason === "nothing_new") return "nothing_new";
  if (!onCajaPc()) throw remoteFailure(direct);

  if (direct.reason === "print_failed") {
    const motivo = direct.detail ? `\n\nMotivo: ${direct.detail}` : "";
    const useBrowser = window.confirm(
      `No se pudo imprimir directo en la impresora.${motivo}\n\n¿Querés imprimir con el navegador?`
    );
    if (!useBrowser) return "printed";
  }

  const printed = await printUrl(`/api/admin/print/${type}/${orderId}${type === "comanda" && all ? "?all=1" : ""}`);
  return printed ? "printed" : "nothing_new";
}

// Comanda o ticket de un premio de fidelidad canjeado: mismo criterio que printOrderDocument
// (directo a la térmica; si no está activada, con el navegador).
export async function printRewardDocument(doc: "comanda" | "ticket", grantId: string): Promise<void> {
  let direct: DirectPrintResponse = { ok: false, reason: "bad_request" };
  try {
    const res = await fetch("/api/admin/loyalty/print-direct", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ doc, grantId }),
    });
    const data = (await res.json().catch(() => null)) as DirectPrintResponse | null;
    if (data && typeof data.ok === "boolean") direct = data;
  } catch {
    // sin conexión: se intenta con el navegador
  }
  if (direct.ok) return;
  if (!onCajaPc()) throw remoteFailure(direct);
  if (direct.reason === "print_failed") {
    const motivo = direct.detail ? `\n\nMotivo: ${direct.detail}` : "";
    if (!window.confirm(`No se pudo imprimir directo en la impresora.${motivo}\n\n¿Querés imprimir con el navegador?`)) return;
  }
  await printUrl(`/api/admin/loyalty/print/${grantId}?doc=${doc}`);
}

// Imprime una URL (que devuelve HTML listo para imprimir) con window.print()
// sobre un iframe oculto, sin pestañas ni pop-ups. El HTML se carga con
// srcdoc y no con document.write: con document.write el navegador dispara
// el evento load dos veces (una sobre el iframe todavía vacío y otra con el
// contenido), lo que abría dos diálogos de impresión seguidos, el primero
// en blanco.
// Devuelve false si no había nada para imprimir (respuesta vacía, 204).
export async function printUrl(url: string): Promise<boolean> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("No se pudo generar la impresión");
  if (res.status === 204) return false;
  const html = await res.text();

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.setAttribute("aria-hidden", "true");

  const cleanup = () => {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };

  let printed = false;
  iframe.onload = () => {
    if (printed) return;
    printed = true;
    try {
      fitPageToContent(iframe.contentDocument);
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(cleanup, 1500);
    }
  };

  iframe.srcdoc = html;
  document.body.appendChild(iframe);
  return true;
}

// "@page { size: 58mm auto }" no lo entiende Chrome, que entonces usa la hoja de largo fijo
// del driver de la térmica: la comanda salía arriba y el resto de la hoja en blanco (que
// después quedaba encima de la comanda siguiente). Acá se mide lo impreso y se pide una
// hoja exactamente de ese largo.
export function pageSizeCss(widthMm: number, contentHeightPx: number) {
  const heightMm = Math.max(30, Math.ceil((contentHeightPx * 25.4) / 96) + 2);
  return `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }`;
}

function fitPageToContent(doc: Document | null) {
  const body = doc?.body;
  const widthMm = Number(body?.dataset.paperMm);
  if (!doc || !body || !widthMm) return;
  const style = doc.createElement("style");
  style.textContent = pageSizeCss(widthMm, body.getBoundingClientRect().height);
  doc.head.appendChild(style);
}
