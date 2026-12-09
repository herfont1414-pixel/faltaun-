"use client";

import { money } from "@/lib/admin/format";
import { orderTitle } from "@/lib/admin/order-labels";
import type { Order } from "@/lib/admin/types";

const when = (iso: string) =>
  new Date(iso).toLocaleString("es-AR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

// Pedidos que quedaron abiertos de días anteriores, con todo lo que tienen cargado: para
// revisarlos uno por uno y cobrarlos (si se cobraron y no se cerraron) o anularlos.
export function StaleOrdersModal({
  orders,
  busy,
  onClose,
  onOpen,
  onCancelOne,
  onCancelAll,
}: {
  orders: Order[];
  busy: boolean;
  onClose: () => void;
  onOpen: (order: Order) => void;
  onCancelOne: (order: Order) => void;
  onCancelAll: () => void;
}) {
  const sorted = [...orders].sort((a, b) => new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime());
  const total = sorted.reduce((s, o) => s + o.total, 0);

  return (
    <div className="modal-backdrop" onClick={busy ? undefined : onClose} style={{ zIndex: 85 }}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640, width: "100%", maxHeight: "90vh", overflowY: "auto" }}>
        <h2 style={{ margin: "0 0 4px" }}>Pedidos abiertos de días anteriores</h2>
        <p style={{ margin: "0 0 12px", fontSize: 13, color: "var(--text-dim)" }}>
          {sorted.length} pedido{sorted.length === 1 ? "" : "s"} · {money(total)}. Si se cobró y quedó sin cerrar, tocá <b>Abrir para cobrar</b>; si no
          se vendió, <b>Anular</b> (queda en Auditoría).
        </p>
        {sorted.length === 0 && <div className="m-empty">No quedan pedidos viejos abiertos. 👌</div>}
        <div style={{ display: "grid", gap: 10 }}>
          {sorted.map((o) => {
            const title = o.tableNumber ? `Mesa ${o.tableNumber}` : orderTitle(o) ?? "Mostrador";
            return (
              <div key={o.id} data-testid="stale-order" style={{ border: "1px solid var(--border)", borderRadius: 12, padding: "10px 12px", background: "#fff" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
                  <div>
                    <b>{title}</b>
                    <span style={{ color: "var(--text-dim)", fontSize: 12.5 }}> · abierto {when(o.openedAt)}</span>
                    {o.waiter && <span style={{ color: "var(--text-dim)", fontSize: 12.5 }}> · mozo {o.waiter}</span>}
                    {o.customerPhone && <span style={{ color: "var(--text-dim)", fontSize: 12.5 }}> · {o.customerPhone}</span>}
                  </div>
                  <b style={{ fontSize: 16 }}>{money(o.total)}</b>
                </div>
                <div style={{ margin: "6px 0 8px", fontSize: 13 }}>
                  {o.items.length === 0 ? (
                    <span style={{ color: "var(--text-faint)" }}>Sin productos (vacío)</span>
                  ) : (
                    o.items.map((it) => (
                      <div key={it.id} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                        <span>
                          {it.qty} × {it.name}
                          {it.note && <em style={{ color: "var(--text-dim)" }}> — {it.note}</em>}
                        </span>
                        <span>{money(it.price * it.qty)}</span>
                      </div>
                    ))
                  )}
                  {o.isDelivery && o.shippingCost > 0 && (
                    <div style={{ display: "flex", justifyContent: "space-between", color: "var(--text-dim)" }}>
                      <span>Envío</span>
                      <span>{money(o.shippingCost)}</span>
                    </div>
                  )}
                  {o.notes && <div style={{ color: "var(--text-dim)", marginTop: 2 }}>📝 {o.notes}</div>}
                </div>
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
                  <button type="button" className="btn" style={{ flex: "none", padding: "6px 12px" }} disabled={busy} onClick={() => onCancelOne(o)}>
                    Anular
                  </button>
                  <button type="button" className="btn btn-primary" style={{ flex: "none", padding: "6px 12px" }} disabled={busy} onClick={() => onOpen(o)}>
                    Abrir para cobrar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <div className="footer-actions" style={{ marginTop: 14 }}>
          {sorted.length > 1 && (
            <button type="button" className="btn btn-danger" onClick={onCancelAll} disabled={busy}>
              Anular todos ({money(total)})
            </button>
          )}
          <button type="button" className="btn" onClick={onClose} disabled={busy}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
