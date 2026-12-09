"use client";

import { useEffect, useState } from "react";
import { findCustomerByPhone } from "@/components/admin/customer-name-input";
import type { DirectoryCustomer } from "@/lib/admin/crm";
import { Trash2 } from "lucide-react";
import { money } from "@/lib/admin/format";
import { changeCents, fromCents, toCents } from "@/lib/admin/payments";
import type { Customer, OrderPayment, PaymentMethod } from "@/lib/admin/types";

interface PaymentPickerProps {
  total: number;
  onCancel: () => void;
  onConfirm: (
    payments: OrderPayment[],
    customerId: number | null,
    loyaltyPhone: string | null,
    printTicket: boolean,
    customerName: string | null
  ) => void;
  // Cliente cargado en el pedido (nombre y teléfono): el teléfono ya viene puesto para registrar
  // la compra y sumar el sello; si no está registrado, se registra con esta compra.
  customer?: { name: string | null; phone: string | null };
  onPartial: () => void;
  // Si ya se imprimió la cuenta de este pedido (y no cambió), al cobrar no se imprime de nuevo.
  alreadyPrinted?: boolean;
  // Lo que el cliente dijo al pedir por la web: precarga el medio y, en efectivo, con cuánto paga.
  hint?: { method: "efectivo" | "transferencia"; cashGiven: number | null } | null;
}

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "efectivo", label: "Efectivo" },
  { value: "transferencia", label: "Transferencia" },
  { value: "cuenta_corriente", label: "Cta. Cte." },
];

interface Line {
  key: string;
  method: PaymentMethod;
  amount: string;
  received: string;
}

const inputStyle: React.CSSProperties = {
  padding: "8px 9px",
  borderRadius: 8,
  border: "1px solid var(--border)",
  fontSize: 14,
  textAlign: "right",
  width: "100%",
};

// Billetes con los que suele pagar la gente: el monto justo y los redondeos para arriba.
function quickCash(amountCents: number): number[] {
  if (amountCents <= 0) return [];
  const out = new Set<number>([amountCents]);
  for (const step of [1000, 5000, 10000, 20000]) {
    const c = Math.ceil(amountCents / (step * 100)) * step * 100;
    if (c > amountCents) out.add(c);
  }
  return Array.from(out).sort((a, b) => a - b).slice(0, 5);
}

function amountToString(cents: number) {
  return cents > 0 ? String(fromCents(cents)) : "";
}

export function PaymentPicker({ total, onCancel, onConfirm, onPartial, hint, alreadyPrinted = false, customer }: PaymentPickerProps) {
  const [printTicket, setPrintTicket] = useState(!alreadyPrinted);
  const [lines, setLines] = useState<Line[]>([
    {
      key: "0",
      method: hint?.method ?? "efectivo",
      amount: amountToString(toCents(total)),
      // "Con cuánto paga" solo se precarga si alcanza para el total actual.
      received:
        hint?.method === "efectivo" && hint.cashGiven !== null && toCents(hint.cashGiven) >= toCents(total)
          ? String(hint.cashGiven)
          : "",
    },
  ]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Customer[]>([]);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [searching, setSearching] = useState(false);
  const [loyaltyPhone, setLoyaltyPhone] = useState(customer?.phone ?? "");
  const [clientName, setClientName] = useState(customer?.name ?? "");
  // undefined: todavía no se buscó; null: no está registrado.
  const [known, setKnown] = useState<DirectoryCustomer | null | undefined>(undefined);
  const phoneDigits = loyaltyPhone.replace(/\D/g, "").length;
  useEffect(() => {
    let cancelled = false;
    setKnown(undefined);
    if (phoneDigits < 8) return;
    const t = setTimeout(() => {
      findCustomerByPhone(loyaltyPhone).then((c) => {
        if (!cancelled) setKnown(c);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [loyaltyPhone, phoneDigits]);
  const [partial, setPartial] = useState(false);

  async function search(value: string) {
    setQuery(value);
    setSelected(null);
    if (value.trim().length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    const res = await fetch(`/api/admin/customers?q=${encodeURIComponent(value)}`);
    const data = await res.json();
    setResults(data.customers ?? []);
    setSearching(false);
  }

  function updateLine(key: string, patch: Partial<Line>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function setMethod(key: string, method: PaymentMethod) {
    // "Recibido" solo existe para efectivo.
    updateLine(key, method === "efectivo" ? { method } : { method, received: "" });
  }

  const totalCents = toCents(total);
  const lineInfo = lines.map((l) => {
    const amountCents = toCents(Number(l.amount) || 0);
    const receivedFilled = l.method === "efectivo" && l.received.trim() !== "";
    const receivedCents = receivedFilled ? toCents(Number(l.received) || 0) : null;
    return {
      amountCents,
      amountOk: amountCents > 0,
      receivedFilled,
      receivedOk: !receivedFilled || (receivedCents !== null && receivedCents >= amountCents),
      changeCents: changeCents(amountCents, receivedCents),
    };
  });

  const paidCents = lineInfo.reduce((s, i) => s + i.amountCents, 0);
  const remainingCents = totalCents - paidCents;
  const covered = remainingCents === 0;
  const needsCustomer = lines.some((l) => l.method === "cuenta_corriente");
  const canConfirm =
    covered &&
    lineInfo.every((i) => i.amountOk && i.receivedOk) &&
    (!needsCustomer || Boolean(selected));

  function addLine() {
    // La línea nueva arranca con lo que falta cubrir y con un medio que todavía
    // no se usó (lo más común es efectivo + transferencia).
    const used = new Set(lines.map((l) => l.method));
    const method = METHODS.find((m) => !used.has(m.value))?.value ?? "transferencia";
    setLines((prev) => [
      ...prev,
      { key: `${Date.now()}`, method, amount: amountToString(Math.max(0, remainingCents)), received: "" },
    ]);
  }

  function removeLine(key: string) {
    setLines((prev) => {
      if (prev.length <= 1) return prev;
      const rest = prev.filter((l) => l.key !== key);
      // Si queda un solo medio de pago, paga todo: el monto vuelve a ser el total.
      return rest.length === 1 ? [{ ...rest[0], amount: amountToString(toCents(total)) }] : rest;
    });
  }

  function handleConfirm() {
    const payments: OrderPayment[] = lines.map((l, i) => ({
      method: l.method,
      amount: fromCents(lineInfo[i].amountCents),
      ...(lineInfo[i].receivedFilled ? { received: Number(l.received) } : {}),
    }));
    // El nombre solo se manda para un cliente nuevo: a uno ya registrado no se le cambia.
    onConfirm(payments, selected?.id ?? null, loyaltyPhone.trim() || null, printTicket, known === null ? clientName.trim() || null : null);
  }

  const summaryColor = covered ? "var(--green-dark)" : "var(--red)";

  return (
    <div style={{ padding: "12px 18px", borderTop: "1px solid var(--border)", maxHeight: "65vh", overflowY: "auto" }}>
      <div className="ticket-title">Medios de pago</div>
      {hint && (
        <div
          data-testid="pay-hint"
          style={{
            margin: "6px 0 10px",
            padding: "8px 10px",
            borderRadius: 10,
            background: "#fff7ed",
            border: "1px solid #fed7aa",
            fontSize: 12.5,
          }}
        >
          {hint.method === "transferencia"
            ? "El cliente dijo que paga por transferencia: verificá el comprobante antes de cobrar."
            : hint.cashGiven !== null
              ? `El cliente dijo que paga en efectivo con ${money(hint.cashGiven)}.`
              : "El cliente dijo que paga en efectivo."}
        </div>
      )}

      {!partial && lines.length === 1 && (
        <div
          data-testid="pay-total"
          style={{ margin: "4px 0 10px", padding: "10px 12px", borderRadius: 12, background: "#18181b", color: "#fff", display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}
        >
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", opacity: 0.8 }}>TOTAL A COBRAR</span>
          <span style={{ fontSize: 28, fontWeight: 800 }}>{money(total)}</span>
        </div>
      )}

      {!partial && (
        <>
          {lines.length > 1 && (
          <div
            data-testid="pay-summary"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: 6,
              marginBottom: 10,
              padding: "8px 10px",
              borderRadius: 10,
              border: "1px solid var(--border)",
              textAlign: "center",
            }}
          >
            <div>
              <div style={{ fontSize: 11, color: "var(--text-dim)" }}>Total</div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{money(total)}</div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: "var(--text-dim)" }}>Pagado</div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{money(fromCents(paidCents))}</div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: "var(--text-dim)" }}>{remainingCents < 0 ? "Sobran" : "Restante"}</div>
              <div style={{ fontSize: 15, fontWeight: 700, color: summaryColor }}>
                {money(fromCents(Math.abs(remainingCents)))}
              </div>
            </div>
          </div>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 8 }}>
            {lines.map((line, idx) => {
              const info = lineInfo[idx];
              return (
                <div
                  key={line.key}
                  data-testid="pay-line"
                  style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 8 }}
                >
                  <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 8 }}>
                    <div style={{ display: "flex", gap: 6, flex: 1 }}>
                      {METHODS.map((m) => (
                        <button
                          key={m.value}
                          type="button"
                          className={`btn ${line.method === m.value ? "btn-primary" : ""}`}
                          style={{ flex: 1, padding: "9px 4px", fontSize: 12.5 }}
                          aria-pressed={line.method === m.value}
                          onClick={() => setMethod(line.key, m.value)}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        aria-label="Quitar medio de pago"
                        style={{
                          flexShrink: 0,
                          width: 30,
                          height: 30,
                          border: "none",
                          background: "transparent",
                          color: "var(--text-faint)",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {/* Con un solo medio de pago el monto es siempre el total: no hace falta escribirlo. */}
                    {lines.length > 1 && (
                      <label style={{ flex: "1 1 120px", fontSize: 11.5, color: "var(--text-dim)" }}>
                        Monto
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          value={line.amount}
                          onChange={(e) => updateLine(line.key, { amount: e.target.value })}
                          placeholder="0"
                          aria-label="Monto"
                          style={inputStyle}
                        />
                      </label>
                    )}
                    {line.method === "efectivo" && (
                      <label style={{ flex: "1 1 160px", fontSize: 12, fontWeight: 700, color: "var(--text-dim)" }}>
                        ¿Con cuánto paga? <span style={{ fontWeight: 400 }}>(opcional, para el vuelto)</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          value={line.received}
                          onChange={(e) => updateLine(line.key, { received: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && canConfirm) handleConfirm();
                          }}
                          placeholder="Ej: 40000"
                          aria-label="Recibido"
                          style={{ ...inputStyle, fontSize: 18, fontWeight: 700 }}
                        />
                      </label>
                    )}
                  </div>
                  {line.method === "efectivo" && (
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                      {quickCash(info.amountCents).map((cents) => (
                        <button
                          key={cents}
                          type="button"
                          className="btn"
                          style={{ flex: "none", padding: "5px 10px", fontSize: 12.5 }}
                          onClick={() => updateLine(line.key, { received: String(fromCents(cents)) })}
                        >
                          {cents === info.amountCents ? "Justo" : money(fromCents(cents))}
                        </button>
                      ))}
                    </div>
                  )}

                  {line.method === "efectivo" && info.receivedFilled && (
                    <div
                      data-testid="pay-change"
                      style={{
                        marginTop: 6,
                        fontSize: 20,
                        fontWeight: 800,
                        textAlign: "right",
                        color: info.receivedOk ? "var(--green-dark)" : "var(--red)",
                      }}
                    >
                      {info.receivedOk ? `Vuelto: ${money(fromCents(info.changeCents))}` : "El recibido no alcanza"}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button type="button" className="btn" style={{ marginBottom: 8, width: "100%" }} onClick={addLine}>
            + Agregar medio de pago
          </button>

          {needsCustomer && (
            <div style={{ marginBottom: 8 }}>
              <input
                value={query}
                onChange={(e) => search(e.target.value)}
                placeholder="Cuenta corriente: buscar cliente por nombre..."
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                  fontSize: 13,
                  marginBottom: 6,
                }}
              />
              {selected ? (
                <div style={{ fontSize: 12.5 }}>
                  Cliente: <strong>{selected.name}</strong> · Saldo actual: {money(selected.balance)}
                </div>
              ) : (
                <div style={{ maxHeight: 140, overflowY: "auto" }}>
                  {searching && <div className="ticket-empty">Buscando...</div>}
                  {!searching &&
                    results.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="product-btn"
                        style={{ width: "100%", marginBottom: 4 }}
                        onClick={() => {
                          setSelected(c);
                          setResults([]);
                        }}
                      >
                        <div className="p-name">{c.name}</div>
                        <div className="p-price">Saldo: {money(c.balance)}</div>
                      </button>
                    ))}
                </div>
              )}
            </div>
          )}

          <div style={{ marginBottom: 10 }}>
            <input
              value={loyaltyPhone}
              onChange={(e) => setLoyaltyPhone(e.target.value)}
              placeholder="📱 Teléfono del cliente (registra la compra y suma sello) — opcional"
              inputMode="tel"
              aria-label="Teléfono del cliente"
              style={{
                width: "100%",
                padding: "8px 10px",
                borderRadius: 8,
                border: "1px solid var(--border)",
                fontSize: 13,
              }}
            />
            {phoneDigits >= 8 && known && (
              <div data-testid="pay-customer" style={{ fontSize: 12.5, color: "#15803d", marginTop: 4 }}>
                ✅ {known.name} · {known.orders} compra{known.orders === 1 ? "" : "s"}
                {known.stamps > 0 ? ` · ${known.stamps} sello${known.stamps === 1 ? "" : "s"}` : ""} — se suma esta compra
              </div>
            )}
            {phoneDigits >= 8 && known === null && (
              <div data-testid="pay-new-customer" style={{ marginTop: 6, padding: "8px 10px", borderRadius: 8, background: "#f0fdf4", border: "1px solid #bbf7d0" }}>
                <div style={{ fontSize: 12.5, fontWeight: 700, color: "#15803d", marginBottom: 4 }}>
                  🆕 Cliente nuevo: queda registrado con esta compra
                </div>
                <input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Nombre del cliente"
                  aria-label="Nombre del cliente nuevo"
                  style={{ width: "100%", padding: "7px 9px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13 }}
                />
              </div>
            )}
          </div>
        </>
      )}

      {!partial && (
        <label
          style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 600, marginBottom: 6, cursor: "pointer" }}
        >
          <input type="checkbox" checked={printTicket} onChange={(e) => setPrintTicket(e.target.checked)} />
          🖨️ Imprimir ticket al cobrar
          {alreadyPrinted && (
            <span style={{ fontWeight: 400, fontSize: 12, color: "var(--text-dim)" }}>(la cuenta ya se imprimió)</span>
          )}
        </label>
      )}

      <label
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontSize: 12.5,
          color: "var(--text-dim)",
          marginBottom: 10,
          cursor: "pointer",
        }}
      >
        <input type="checkbox" checked={partial} onChange={(e) => setPartial(e.target.checked)} />
        Cierre parcial — imprime la cuenta para el cliente sin cerrar la venta todavía
      </label>

      <div
        className="footer-actions"
        style={{ position: "sticky", bottom: 0, background: "var(--card)", paddingTop: 8, paddingBottom: 2 }}
      >
        <button type="button" className="btn" onClick={onCancel}>
          Cancelar
        </button>
        {partial ? (
          <button type="button" className="btn btn-primary" onClick={onPartial}>
            Imprimir cuenta · {money(total)}
          </button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={!canConfirm} onClick={handleConfirm}>
            Confirmar cobro · {money(total)}
          </button>
        )}
      </div>
    </div>
  );
}
