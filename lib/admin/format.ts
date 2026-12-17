export function money(amount: number) {
  return `$${amount.toLocaleString("es-AR")}`;
}

// Hora de apertura y tiempo transcurrido de una mesa: "20:15 (35 min)" o "18:40 (1 h 20 min)".
// Tiempo desde que se abrió, corto para la tarjeta de la mesa: "35 min", "1 h 10".
export function elapsedShort(iso: string, now: number = Date.now()) {
  const opened = new Date(iso);
  if (Number.isNaN(opened.getTime())) return "";
  const mins = Math.max(0, Math.floor((now - opened.getTime()) / 60000));
  if (mins < 60) return `${mins} min`;
  const rest = mins % 60;
  return `${Math.floor(mins / 60)} h${rest ? ` ${String(rest).padStart(2, "0")}` : ""}`;
}

export function openedSince(iso: string, now: number = Date.now()) {
  const opened = new Date(iso);
  if (Number.isNaN(opened.getTime())) return "";
  const hour = opened.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
  const mins = Math.max(0, Math.floor((now - opened.getTime()) / 60000));
  const elapsed = mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h${mins % 60 ? ` ${mins % 60} min` : ""}`;
  return `${hour} (${elapsed})`;
}
