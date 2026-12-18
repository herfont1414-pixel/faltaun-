"use client";

import { useEffect, useState } from "react";
import { ChevronDown, MapPin, Plus, Trash2, TriangleAlert } from "lucide-react";
import { money } from "@/lib/admin/format";
import { LocationPicker } from "@/components/geo/location-picker";
import type { LatLng } from "@/lib/geo";
import type { DeliveryZone } from "@/lib/admin/types";
import { adjustCost, zoneWarnings, type AdjustMode } from "@/lib/admin/delivery-zones-adjust";

type Field = "name" | "maxKm" | "cost";

// Una zona: se edita ahí mismo (al salir del campo o con Enter se guarda sola).
function ZoneRow({
  zone,
  onSave,
  onRemove,
}: {
  zone: DeliveryZone;
  onSave: (patch: Partial<Pick<DeliveryZone, Field>>) => Promise<string | null>;
  onRemove: () => void;
}) {
  const [name, setName] = useState(zone.name);
  const [km, setKm] = useState(zone.maxKm === null ? "" : String(zone.maxKm));
  const [cost, setCost] = useState(String(zone.cost));
  const [state, setState] = useState<"" | "saving" | "ok">("");
  const [error, setError] = useState("");

  useEffect(() => {
    setName(zone.name);
    setKm(zone.maxKm === null ? "" : String(zone.maxKm));
    setCost(String(zone.cost));
  }, [zone.name, zone.maxKm, zone.cost]);

  async function commit(field: Field) {
    let patch: Partial<Pick<DeliveryZone, Field>> | null = null;
    if (field === "name" && name.trim() !== zone.name) patch = { name: name.trim() };
    if (field === "maxKm") {
      const next = km.trim() === "" ? null : Number(km.replace(",", "."));
      if (next !== zone.maxKm) patch = { maxKm: next };
    }
    if (field === "cost") {
      const next = Number(cost.replace(/[^\d]/g, "")) || 0;
      if (next !== zone.cost) patch = { cost: next };
    }
    if (!patch) return;
    setState("saving");
    setError("");
    const err = await onSave(patch);
    if (err) {
      setError(err);
      setState("");
      setName(zone.name);
      setKm(zone.maxKm === null ? "" : String(zone.maxKm));
      setCost(String(zone.cost));
      return;
    }
    setState("ok");
    setTimeout(() => setState(""), 1500);
  }

  const enter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
  };

  return (
    <div className="zone-row-item">
      <div className="zone-grid">
        <label className="zone-field zone-name">
          <span>Nombre</span>
          <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => commit("name")} onKeyDown={enter} />
        </label>
        <label className="zone-field zone-km">
          <span>Hasta</span>
          <div className="zone-affix">
            <input
              inputMode="decimal"
              value={km}
              placeholder="—"
              onChange={(e) => setKm(e.target.value)}
              onBlur={() => commit("maxKm")}
              onKeyDown={enter}
            />
            <em>km</em>
          </div>
        </label>
        <label className="zone-field zone-cost">
          <span>Envío</span>
          <div className="zone-affix">
            <em>$</em>
            <input
              inputMode="numeric"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              onBlur={() => commit("cost")}
              onKeyDown={enter}
            />
          </div>
        </label>
        <div className="zone-actions">
          <span className={`zone-state ${state}`}>{state === "saving" ? "Guardando…" : state === "ok" ? "✓ Guardado" : ""}</span>
          <button type="button" className="zone-remove" onClick={onRemove} title={`Quitar la zona «${zone.name}»`} aria-label="Quitar zona">
            <Trash2 size={18} />
          </button>
        </div>
      </div>
      {error && <p className="zone-error">{error}</p>}
    </div>
  );
}

export function DeliveryZonesView() {
  const [zones, setZones] = useState<DeliveryZone[] | null>(null);
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("");
  const [newKm, setNewKm] = useState("");
  const [newCost, setNewCost] = useState("");
  const [mode, setMode] = useState<AdjustMode>("monto");
  const [amount, setAmount] = useState("");
  const [adjusting, setAdjusting] = useState(false);
  const [adjustMsg, setAdjustMsg] = useState("");
  const [originOpen, setOriginOpen] = useState(false);
  const [originAddress, setOriginAddress] = useState("");
  const [originPoint, setOriginPoint] = useState<LatLng | null>(null);
  const [originSaved, setOriginSaved] = useState<LatLng | null>(null);
  const [originMsg, setOriginMsg] = useState("");

  function load() {
    fetch("/api/admin/delivery-zones")
      .then((res) => res.json())
      .then((data: { zones?: DeliveryZone[] }) => setZones(data.zones ?? []))
      .catch(() => setZones([]));
  }

  useEffect(() => {
    load();
    fetch("/api/admin/delivery-origin")
      .then((res) => res.json())
      .then((data: { location: LatLng | null; address: string }) => {
        setOriginSaved(data.location ?? null);
        setOriginPoint(data.location ?? null);
        setOriginAddress(data.address || "");
        if (!data.location) setOriginOpen(true);
      })
      .catch(() => {});
  }, []);

  async function call(url: string, method: string, body?: unknown): Promise<string | null> {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as { zones?: DeliveryZone[]; error?: string };
    if (!res.ok) return data.error ?? "No se pudo guardar";
    if (data.zones) setZones(data.zones);
    return null;
  }

  async function addZone() {
    setError("");
    if (!newName.trim()) {
      setError("Poné un nombre para la zona (ej.: Hasta 3 km)");
      return;
    }
    const err = await call("/api/admin/delivery-zones", "POST", {
      name: newName.trim(),
      cost: Number(newCost.replace(/[^\d]/g, "")) || 0,
      maxKm: newKm.trim() ? Number(newKm.replace(",", ".")) : null,
    });
    if (err) {
      setError(err);
      return;
    }
    setNewName("");
    setNewKm("");
    setNewCost("");
  }

  async function removeZone(z: DeliveryZone) {
    if (!window.confirm(`¿Quitar la zona «${z.name}» (${money(z.cost)})?`)) return;
    const err = await call(`/api/admin/delivery-zones/${z.id}`, "DELETE");
    if (err) setError(err);
  }

  const value = Number(amount.replace(",", ".").replace(/[^\d.-]/g, ""));
  const validAdjust = Number.isFinite(value) && value !== 0 && amount.trim() !== "";

  async function applyAdjust() {
    if (!validAdjust || !zones) return;
    const label = mode === "monto" ? `${value > 0 ? "+" : ""}${money(value)}` : `${value > 0 ? "+" : ""}${value} %`;
    if (!window.confirm(`¿Cambiar el envío de las ${zones.length} zonas (${label})?`)) return;
    setAdjusting(true);
    setAdjustMsg("");
    const err = await call("/api/admin/delivery-zones/ajustar", "POST", { mode, value });
    setAdjusting(false);
    if (err) {
      setAdjustMsg(err);
      return;
    }
    setAmount("");
    setAdjustMsg("✓ Listo, precios actualizados");
    setTimeout(() => setAdjustMsg(""), 2500);
  }

  async function saveOrigin() {
    if (!originPoint) return;
    setOriginMsg("");
    const res = await fetch("/api/admin/delivery-origin", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(originPoint),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setOriginMsg(data.error ?? "No se pudo guardar la ubicación");
      return;
    }
    setOriginSaved(originPoint);
    setOriginMsg("✓ Ubicación del local guardada");
  }

  if (!zones) return <div className="mostrador">Cargando zonas…</div>;

  const byKm = zones.filter((z) => z.maxKm !== null);
  const byName = zones.filter((z) => z.maxKm === null);
  const warnings = zoneWarnings(zones);

  return (
    <div className="mostrador zones-view">
      <p className="m-lead">Lo que se cobra de envío. Tocá un precio, cambialo y listo: se guarda solo.</p>

      <div className="zones-layout">
        <div className="zones-main">
          {warnings.length > 0 && (
            <div className="zone-warn">
              <TriangleAlert size={18} />
              <div>
                {warnings.map((w) => (
                  <div key={w}>{w}</div>
                ))}
              </div>
            </div>
          )}

          <div className="m-section-title">
            Por distancia desde el local <span className="m-count">{byKm.length}</span>
          </div>
          <div className="zone-card">
            {byKm.length === 0 ? (
              <p className="zone-empty">Todavía no hay zonas por distancia. Agregá una abajo, ej.: «Hasta 2 km».</p>
            ) : (
              byKm.map((z) => (
                <ZoneRow key={z.id} zone={z} onSave={(p) => call(`/api/admin/delivery-zones/${z.id}`, "PATCH", p)} onRemove={() => removeZone(z)} />
              ))
            )}
          </div>

          {byName.length > 0 && (
            <>
              <div className="m-section-title" style={{ marginTop: 18 }}>
                Por nombre (barrios) <span className="m-count">{byName.length}</span>
              </div>
              <div className="zone-card">
                {byName.map((z) => (
                  <ZoneRow key={z.id} zone={z} onSave={(p) => call(`/api/admin/delivery-zones/${z.id}`, "PATCH", p)} onRemove={() => removeZone(z)} />
                ))}
              </div>
            </>
          )}

          <div className="m-section-title" style={{ marginTop: 18 }}>
            Agregar zona
          </div>
          <div className="zone-card zone-add">
            <div className="zone-grid">
              <label className="zone-field zone-name">
                <span>Nombre</span>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Ej.: Hasta 3 km" />
              </label>
              <label className="zone-field zone-km">
                <span>Hasta</span>
                <div className="zone-affix">
                  <input inputMode="decimal" value={newKm} onChange={(e) => setNewKm(e.target.value)} placeholder="—" />
                  <em>km</em>
                </div>
              </label>
              <label className="zone-field zone-cost">
                <span>Envío</span>
                <div className="zone-affix">
                  <em>$</em>
                  <input
                    inputMode="numeric"
                    value={newCost}
                    onChange={(e) => setNewCost(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addZone()}
                    placeholder="0"
                  />
                </div>
              </label>
              <div className="zone-actions">
                <button type="button" className="btn btn-primary btn-lg" onClick={addZone}>
                  <Plus size={18} /> Agregar
                </button>
              </div>
            </div>
            <p className="zone-help">Con kilómetros se cobra por distancia (en línea recta desde el local). Sin kilómetros es una zona por nombre.</p>
            {error && <p className="zone-error">{error}</p>}
          </div>
        </div>

        <div className="zones-side">
          <div className="zone-card zone-adjust">
            <div className="zone-card-title">Subir todas juntas</div>
            <div className="zone-adjust-row">
              <div className="seg">
                <button type="button" className={`seg-btn ${mode === "monto" ? "active" : ""}`} onClick={() => setMode("monto")}>
                  $ Monto
                </button>
                <button type="button" className={`seg-btn ${mode === "porcentaje" ? "active" : ""}`} onClick={() => setMode("porcentaje")}>
                  % Porcentaje
                </button>
              </div>
              <div className="zone-affix zone-adjust-input">
                <em>{mode === "monto" ? "+ $" : "+"}</em>
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={mode === "monto" ? "500" : "10"}
                  aria-label={mode === "monto" ? "Cuánto sumar a cada zona" : "Porcentaje a subir"}
                />
                {mode === "porcentaje" && <em>%</em>}
              </div>
            </div>
            {validAdjust && zones.length > 0 && (
              <ul className="zone-preview">
                {zones.map((z) => (
                  <li key={z.id}>
                    <span>{z.name}</span>
                    <span>
                      <s>{money(z.cost)}</s> → <b>{money(adjustCost(z.cost, mode, value))}</b>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {mode === "porcentaje" && <p className="zone-help">Se redondea a $100. Para bajar, poné el número con «-».</p>}
            <button
              type="button"
              className="btn btn-primary btn-lg"
              style={{ width: "100%", marginTop: 10 }}
              disabled={!validAdjust || adjusting || zones.length === 0}
              onClick={applyAdjust}
            >
              {adjusting ? "Guardando…" : `Aplicar a las ${zones.length} zonas`}
            </button>
            {adjustMsg && <p className="zone-help" style={{ marginTop: 8 }}>{adjustMsg}</p>}
          </div>

          <div className="zone-card">
            <div className="zone-card-title">Mapa de las zonas</div>
            {originSaved ? (
              <LocationPicker
                key={`${originSaved.lat},${originSaved.lng}`}
                query=""
                value={null}
                onChange={() => {}}
                origin={originSaved}
                rings={byKm.map((z) => z.maxKm as number)}
                ringLabels={byKm.map((z) => `${z.maxKm} km · ${money(z.cost)}`)}
                readOnly
                height={300}
              />
            ) : (
              <p className="zone-help">Marcá dónde está el local (abajo) para ver los círculos de cada zona.</p>
            )}
          </div>

          <div className="zone-card">
            <button type="button" className="zone-fold" onClick={() => setOriginOpen((v) => !v)} aria-expanded={originOpen}>
              <MapPin size={18} />
              <span>Ubicación del local</span>
              <small>{originSaved ? "guardada" : "falta marcarla"}</small>
              <ChevronDown size={18} className={originOpen ? "rotate-180" : ""} />
            </button>
            {originOpen && (
              <div style={{ marginTop: 12 }}>
                <p className="zone-help">Es el punto desde donde se mide la distancia. Se configura una sola vez.</p>
                <div className="caja-field">
                  <label>Dirección del local</label>
                  <input
                    type="text"
                    value={originAddress}
                    onChange={(e) => setOriginAddress(e.target.value)}
                    className="caja-input"
                    placeholder="Calle, número y ciudad"
                  />
                </div>
                <LocationPicker
                  query={originAddress}
                  value={originPoint}
                  onChange={setOriginPoint}
                  searchLabel="Ubicar el local en el mapa"
                  buttonClassName="btn"
                  hintClassName="deliv-hint"
                  listClassName="deliv-list"
                  itemClassName="deliv-item"
                />
                <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: "none", padding: "10px 16px" }}
                    disabled={!originPoint || (originSaved?.lat === originPoint.lat && originSaved?.lng === originPoint.lng)}
                    onClick={saveOrigin}
                  >
                    Guardar ubicación del local
                  </button>
                  {originMsg && <span className="zone-help">{originMsg}</span>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
