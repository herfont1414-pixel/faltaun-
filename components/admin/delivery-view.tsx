"use client";

import { useEffect, useState } from "react";
import { CustomerNameInput, customerSummary } from "@/components/admin/customer-name-input";
import { money } from "@/lib/admin/format";
import type { DeliveryZone, Order } from "@/lib/admin/types";

interface DeliveryViewProps {
  openOrders: Order[];
  closedOrders: Order[];
  onNewOrder: (customer: {
    name: string;
    phone: string;
    address: string;
    zone: string | null;
    shippingCost: number;
    channel: "mostrador" | "whatsapp";
  }) => void;
  onOpenOrder: (orderId: string) => void;
  // Ir a la pantalla de zonas y precios de envío.
  onOpenZones?: () => void;
}

const DELIVERY_STATUS_LABEL: Record<string, string> = {
  preparando: "Preparando",
  en_camino: "En camino",
  entregado: "Entregado",
};

function formatTime(ts: string) {
  return new Date(ts).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
}

function formatDateTime(ts: string) {
  return new Date(ts).toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DeliveryView({ openOrders, closedOrders, onNewOrder, onOpenOrder, onOpenZones }: DeliveryViewProps) {
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [zoneName, setZoneName] = useState("");
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [channel, setChannel] = useState<"mostrador" | "whatsapp">("whatsapp");

  function loadZones() {
    fetch("/api/admin/delivery-zones")
      .then((res) => res.json())
      .then((data: { zones: DeliveryZone[] }) => setZones(data.zones ?? []));
  }

  useEffect(() => {
    loadZones();
  }, []);

  async function lookupPhone(value: string) {
    setPhone(value);
    setLookupMsg(null);
    if (value.trim().length < 6) return;
    const res = await fetch(`/api/admin/delivery-customer/${encodeURIComponent(value.trim())}`);
    const data = await res.json();
    if (data.customer) {
      setName(data.customer.name);
      setAddress(data.customer.address ?? "");
      setLookupMsg("Cliente encontrado · datos cargados");
    }
  }

  const shippingCost = zones.find((z) => z.name === zoneName)?.cost ?? 0;

  function createOrder() {
    if (!name.trim() || !phone.trim() || !address.trim()) {
      setLookupMsg("Completá nombre, teléfono y dirección");
      return;
    }
    onNewOrder({
      name: name.trim(),
      phone: phone.trim(),
      address: address.trim(),
      zone: zoneName || null,
      shippingCost,
      channel,
    });
    setPhone("");
    setName("");
    setAddress("");
    setZoneName("");
    setLookupMsg(null);
  }

  const enCurso = openOrders.filter((order) => order.items.length > 0 || order.isDelivery);

  return (
    <div className="mostrador">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <p className="m-lead">Pedidos con envío a domicilio</p>
        {onOpenZones && (
          <button type="button" className="btn btn-lg" style={{ flex: "none" }} onClick={onOpenZones}>
            Zonas y precios de envío
          </button>
        )}
      </div>

      <div className="m-section">
        <div className="m-section-title">Nuevo pedido delivery / take away</div>
        <div className="caja-card">
          <div style={{ display: "flex", gap: 10 }}>
            <div className="caja-field" style={{ flex: 1 }}>
              <label>Teléfono</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => lookupPhone(e.target.value)}
                className="caja-input"
                placeholder="11 2345 6789"
              />
            </div>
            <div className="caja-field" style={{ flex: 1 }}>
              <label>Nombre</label>
              <CustomerNameInput
                value={name}
                onChange={setName}
                onPick={(c) => {
                  setName(c.name);
                  if (c.phone) setPhone(c.phone);
                  if (c.address) setAddress(c.address);
                  setLookupMsg(`Cliente cargado · ${customerSummary(c)}`);
                }}
                className="caja-input"
                placeholder="Escribí y elegí el cliente"
              />
            </div>
          </div>
          <div className="caja-field">
            <label>Cómo pidió</label>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as "mostrador" | "whatsapp")}
              className="caja-input"
            >
              <option value="whatsapp">WhatsApp / teléfono</option>
              <option value="mostrador">En el local</option>
            </select>
          </div>
          <div className="caja-field">
            <label>Dirección</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="caja-input"
              placeholder="Calle y número (dejar vacío para take away)"
            />
          </div>
          {zones.length > 0 && (
            <div className="caja-field">
              <label>Zona de envío</label>
              <select value={zoneName} onChange={(e) => setZoneName(e.target.value)} className="caja-input">
                <option value="">Sin envío / take away</option>
                {zones.map((z) => (
                  <option key={z.id} value={z.name}>
                    {z.name} · {money(z.cost)}
                  </option>
                ))}
              </select>
            </div>
          )}
          {lookupMsg && <div className="caja-error">{lookupMsg}</div>}
          <button type="button" className="btn btn-primary" onClick={createOrder}>
            Crear pedido
          </button>
        </div>
      </div>

      <div className="m-section">
        <div className="m-section-title">En curso</div>
        <table className="m-table">
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Hora inicio</th>
              <th>Estado</th>
              <th style={{ textAlign: "right" }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {enCurso.length === 0 ? (
              <tr>
                <td colSpan={4} className="m-empty">
                  Sin pedidos delivery en curso.
                </td>
              </tr>
            ) : (
              enCurso.map((order) => (
                <tr
                  key={order.id}
                  className="m-row-strip encurso"
                  style={{ cursor: "pointer" }}
                  onClick={() => onOpenOrder(order.id)}
                >
                  <td>
                    {order.customerName} · {order.customerPhone}
                  </td>
                  <td>{formatTime(order.openedAt)}</td>
                  <td>
                    <span className="pill encurso">
                      {order.deliveryStatus ? DELIVERY_STATUS_LABEL[order.deliveryStatus] : "En curso"}
                    </span>
                  </td>
                  <td className="m-total">{money(order.total)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="m-section">
        <div className="m-section-title">Cerrados (últimos 5)</div>
        <table className="m-table">
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Fecha y hora</th>
              <th>Estado</th>
              <th style={{ textAlign: "right" }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {closedOrders.length === 0 ? (
              <tr>
                <td colSpan={4} className="m-empty">
                  Todavía no hay pedidos delivery cerrados.
                </td>
              </tr>
            ) : (
              closedOrders.map((order) => (
                <tr key={order.id} className="m-row-strip cerrada">
                  <td>
                    {order.customerName} · {order.customerPhone}
                  </td>
                  <td>{formatDateTime(order.closedAt ?? order.openedAt)}</td>
                  <td>
                    <span className="pill cerrada">Entregado</span>
                  </td>
                  <td className="m-total">{money(order.total)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
