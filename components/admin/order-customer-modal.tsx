"use client";

import { useState } from "react";
import { CustomerNameInput } from "@/components/admin/customer-name-input";

// Corregir los datos del cliente de un pedido ya abierto (mostrador, WhatsApp o delivery).
export function OrderCustomerModal({
  initial,
  isDelivery,
  busy,
  onCancel,
  onConfirm,
}: {
  initial: { name: string | null; phone: string | null; address: string | null };
  isDelivery: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (details: { name: string; phone: string; address: string }) => void;
}) {
  const [name, setName] = useState(initial.name ?? "");
  const [phone, setPhone] = useState(initial.phone ?? "");
  const [address, setAddress] = useState(initial.address ?? "");

  return (
    <div className="modal-backdrop" onClick={busy ? undefined : onCancel} style={{ zIndex: 85 }}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
        <h2 style={{ margin: "0 0 12px" }}>Datos del pedido</h2>
        <div className="res-form">
          <label className="caja-field">
            <span>Nombre del cliente</span>
            <CustomerNameInput
              value={name}
              onChange={setName}
              onPick={(c) => {
                setName(c.name);
                if (c.phone) setPhone(c.phone);
                if (isDelivery && c.address && !address.trim()) setAddress(c.address);
              }}
              className="caja-input"
              placeholder="Escribí y elegí, o un nombre nuevo"
              autoFocus
            />
          </label>
          <label className="caja-field">
            <span>Teléfono</span>
            <input className="caja-input" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Ej: 3755 41-2233" />
          </label>
          {isDelivery && (
            <label className="caja-field">
              <span>Dirección</span>
              <input className="caja-input" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle y número" />
            </label>
          )}
          <p style={{ fontSize: 12, color: "var(--text-dim)", margin: 0 }}>Para aclaraciones del pedido usá «+ Agregar nota al pedido».</p>
        </div>
        <div className="footer-actions" style={{ marginTop: 14 }}>
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => onConfirm({ name, phone, address })}>
            {busy ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
