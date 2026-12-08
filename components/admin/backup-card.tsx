"use client";

import { useEffect, useState } from "react";

interface BackupInfo {
  dir: string;
  lastAt: number | null;
  lastError: string | null;
  extraDir: string | null;
  extraLastAt: number | null;
  extraError: string | null;
  suggestions: { label: string; path: string }[];
}

const when = (ms: number | null) =>
  ms ? new Date(ms).toLocaleString("es-AR", { weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "nunca";

// Copias de seguridad (solo administrador). La copia automática queda en la PC cada 6 horas;
// acá se elige una segunda carpeta FUERA de la PC (pendrive, Google Drive u OneDrive), así si
// la PC se rompe o se pierde, los datos siguen a salvo.
export function BackupCard() {
  const [info, setInfo] = useState<BackupInfo | null>(null);
  const [hidden, setHidden] = useState(false);
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  async function call(method: "GET" | "POST" | "PUT", body?: unknown) {
    const res = await fetch("/api/admin/backup", {
      method,
      cache: "no-store",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error ?? "No se pudo completar"), { status: res.status });
    return data as BackupInfo;
  }

  useEffect(() => {
    call("GET")
      .then((d) => {
        setInfo(d);
        setExtra(d.extraDir ?? "");
      })
      .catch(() => setHidden(true)); // no es administrador o no es la PC de la caja
  }, []);

  async function run(action: () => Promise<BackupInfo>, okMessage: string) {
    setBusy(true);
    setMsg("");
    setError("");
    try {
      const d = await action();
      setInfo(d);
      setExtra(d.extraDir ?? "");
      setMsg(okMessage);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (hidden) return null;
  const extraOk = !!info?.extraDir && !info.extraError;

  return (
    <div className="m-section">
      <div className="m-section-title">Copias de seguridad</div>
      <div className="caja-card" style={{ display: "flex", flexDirection: "column", gap: 12, fontSize: 13 }}>
        {!info ? (
          <div>Cargando…</div>
        ) : (
          <>
            <div>
              <div style={{ fontWeight: 700 }}>
                {info.lastError ? "⚠️" : "✅"} Última copia en esta PC: {when(info.lastAt)}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-faint)" }}>
                Se hace sola cada 6 horas, en {info.dir}. Se guardan los últimos 30 días.
              </div>
              {info.lastError && <div style={{ color: "#b91c1c", fontSize: 12 }}>Falló la última: {info.lastError}</div>}
            </div>

            <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
              <div style={{ fontWeight: 700 }}>
                {info.extraDir ? (extraOk ? "✅" : "⚠️") : "❗"} Copia fuera de la PC (pendrive o Google Drive):{" "}
                {info.extraDir ? (info.extraLastAt ? when(info.extraLastAt) : "elegida") : "sin configurar"}
              </div>
              <div style={{ fontSize: 11.5, color: "var(--text-faint)", marginBottom: 8 }}>
                Si la PC se rompe o se la roban, la copia de la PC se pierde con ella. Elegí un pendrive que quede enchufado o la carpeta de
                Google Drive (instalando «Google Drive para escritorio» en la PC, todo lo que se guarda ahí sube solo a tu cuenta).
              </div>
              {info.extraError && <div style={{ color: "#b91c1c", fontSize: 12, marginBottom: 6 }}>No se pudo copiar ahí: {info.extraError}</div>}
              {info.suggestions.length > 0 && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                  {info.suggestions.map((s) => (
                    <button key={s.path} type="button" className="btn" style={{ flex: "none", padding: "6px 10px", fontSize: 12 }} onClick={() => setExtra(s.path)}>
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  className="caja-input"
                  value={extra}
                  onChange={(e) => setExtra(e.target.value)}
                  placeholder="Ej: E:\MaderoSys-Copias"
                  style={{ flex: "1 1 240px" }}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: "none" }}
                  disabled={busy || extra.trim() === (info.extraDir ?? "")}
                  onClick={() => run(() => call("PUT", { extraDir: extra }), extra.trim() ? "Carpeta guardada: desde ahora cada copia también va ahí." : "Copia extra desactivada.")}
                >
                  Guardar carpeta
                </button>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <button type="button" className="btn" style={{ flex: "none" }} disabled={busy} onClick={() => run(() => call("POST"), "Copia hecha ✓")}>
                {busy ? "Copiando…" : "💾 Hacer copia ahora"}
              </button>
              {msg && <span style={{ color: "var(--green-dark, #15803d)", fontWeight: 600 }}>{msg}</span>}
              {error && <span style={{ color: "#b91c1c" }}>{error}</span>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
