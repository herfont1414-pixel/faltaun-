"use client";

import { useState } from "react";
import type { TableRow } from "@/lib/admin/types";

// Cambiar de mesa o juntar mesas: se toca la mesa de destino. Libre (verde): el pedido se muda.
// Ocupada (naranja): se juntan, y los productos pasan a esa mesa.
export function MoveTableModal({
  fromTable,
  tables,
  busy,
  onCancel,
  onConfirm,
}: {
  fromTable: number;
  tables: TableRow[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: (tableNumber: number) => void;
}) {
  const [picked, setPicked] = useState<TableRow | null>(null);
  const others = tables.filter((t) => t.number !== fromTable).sort((a, b) => a.number - b.number);
  const occupied = (t: TableRow) => t.status !== "libre";

  return (
    <div
      style={{ position: "fixed", inset: 0, zIndex: 85, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 14 }}
      onClick={busy ? undefined : onCancel}
    >
      <div
        style={{ background: "#fff", borderRadius: 16, padding: 20, width: 520, maxWidth: "100%", maxHeight: "90vh", overflowY: "auto" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ fontWeight: 800, fontSize: 17, marginBottom: 4 }}>Cambiar o juntar la Mesa {fromTable}</div>
        <div style={{ fontSize: 12.5, color: "var(--text-dim)", marginBottom: 12 }}>
          Tocá la mesa de destino. <b style={{ color: "#15803d" }}>Libre</b>: el pedido se pasa ahí. <b style={{ color: "#c2410c" }}>Ocupada</b>: se juntan las dos
          mesas en una.
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(62px, 1fr))", gap: 8, marginBottom: 14 }}>
          {others.map((t) => {
            const busyTable = occupied(t);
            const isPicked = picked?.number === t.number;
            return (
              <button
                key={t.number}
                type="button"
                onClick={() => setPicked(t)}
                disabled={busy}
                style={{
                  padding: "12px 0",
                  borderRadius: 10,
                  fontWeight: 800,
                  fontSize: 16,
                  cursor: "pointer",
                  border: isPicked ? "3px solid #18181b" : `2px solid ${busyTable ? "#fdba74" : "#86efac"}`,
                  background: busyTable ? "#fff7ed" : "#f0fdf4",
                  color: busyTable ? "#c2410c" : "#15803d",
                }}
              >
                {t.number}
              </button>
            );
          })}
        </div>
        {picked && (
          <div style={{ fontSize: 14, fontWeight: 600, background: "#f6f4ef", borderRadius: 10, padding: "9px 12px", marginBottom: 12 }}>
            {occupied(picked)
              ? `Juntar la Mesa ${fromTable} con la Mesa ${picked.number}: todo queda en la Mesa ${picked.number} y la ${fromTable} se libera.`
              : `Pasar el pedido de la Mesa ${fromTable} a la Mesa ${picked.number}.`}
          </div>
        )}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" className="btn" style={{ flex: "none" }} onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary" style={{ flex: "none" }} disabled={busy || !picked} onClick={() => picked && onConfirm(picked.number)}>
            {busy ? "Moviendo…" : picked && occupied(picked) ? "Juntar mesas" : "Cambiar de mesa"}
          </button>
        </div>
      </div>
    </div>
  );
}
