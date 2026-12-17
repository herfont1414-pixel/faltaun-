// Horario de atención del local (hora de Argentina, UTC-3, sin horario de verano).
// Cada día: desde qué hora abre y hasta qué hora (en minutos desde las 0:00 de ESE día; un cierre
// después de medianoche va como 24:00 + lo que pasa, ej. 02:00 = 26 * 60). null = cerrado.
// Domingo = 0 … sábado = 6.
export type DayHours = { open: number; close: number } | null;

const h = (hours: number, minutes = 0) => hours * 60 + minutes;

export const OPENING_HOURS: DayHours[] = [
  { open: h(19), close: h(25) }, // domingo 19 a 01
  null, // lunes cerrado
  { open: h(19), close: h(24) }, // martes 19 a 24
  { open: h(19), close: h(24) }, // miércoles
  { open: h(19), close: h(24) }, // jueves
  { open: h(19), close: h(26) }, // viernes 19 a 02
  { open: h(19), close: h(26) }, // sábado 19 a 02
];

const DAY_NAMES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const AR_OFFSET_MS = 3 * 3600_000;

// Día de la semana y minutos del día en la hora de Argentina.
function arClock(now: Date) {
  const ar = new Date(now.getTime() - AR_OFFSET_MS);
  return { dow: ar.getUTCDay(), minutes: ar.getUTCHours() * 60 + ar.getUTCMinutes() };
}

const hhmm = (minutes: number) => {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

// ¿Está dentro del horario? Mira la franja de hoy y la de ayer que sigue pasada la medianoche.
// Devuelve cuántos minutos faltan para cerrar, o null si está fuera de horario.
export function minutesUntilClose(now: Date = new Date(), hours: DayHours[] = OPENING_HOURS): number | null {
  const { dow, minutes } = arClock(now);
  const today = hours[dow];
  if (today && minutes >= today.open && minutes < today.close) return today.close - minutes;
  const yesterday = hours[(dow + 6) % 7];
  if (yesterday && yesterday.close > 1440 && minutes + 1440 < yesterday.close) return yesterday.close - (minutes + 1440);
  return null;
}

export function isOpenNow(now: Date = new Date(), hours: DayHours[] = OPENING_HOURS): boolean {
  return minutesUntilClose(now, hours) !== null;
}

// Próxima apertura, en palabras: "hoy a las 19:00", "mañana a las 19:00", "el martes a las 19:00".
export function nextOpeningText(now: Date = new Date(), hours: DayHours[] = OPENING_HOURS): string | null {
  const { dow, minutes } = arClock(now);
  for (let i = 0; i < 8; i++) {
    const day = hours[(dow + i) % 7];
    if (!day) continue;
    if (i === 0 && minutes >= day.open) continue;
    const when = i === 0 ? "hoy" : i === 1 ? "mañana" : `el ${DAY_NAMES[(dow + i) % 7]}`;
    return `${when} a las ${hhmm(day.open)}`;
  }
  return null;
}

// Horarios para elegir la entrega o el retiro: cada 30 minutos, desde dentro de media hora (o desde
// que abre, si todavía no abrió hoy) hasta el cierre de esa franja. Fuera de horario y sin
// apertura hoy, ninguno (queda solo "Lo antes posible").
export function deliverySlots(now: Date = new Date(), hours: DayHours[] = OPENING_HOURS, max = 8): { value: string; label: string }[] {
  const { dow, minutes } = arClock(now);
  let start: number;
  let close: number;
  const left = minutesUntilClose(now, hours);
  if (left !== null) {
    start = minutes + 30;
    close = minutes + left;
  } else {
    const today = hours[dow];
    if (!today || minutes >= today.open) return [];
    start = today.open + 30;
    close = today.close;
  }
  const first = Math.ceil(start / 30) * 30;
  const out: { value: string; label: string }[] = [];
  for (let m = first; m <= close - 30 && out.length < max; m += 30) {
    const at = new Date(now.getTime() + (m - minutes) * 60_000);
    at.setUTCSeconds(0, 0);
    out.push({ value: at.toISOString(), label: hhmm(m) });
  }
  return out;
}

// Texto corto del horario para mostrar en la página.
export function openingHoursText(hours: DayHours[] = OPENING_HOURS): string[] {
  const hour = (m: number) => (m === 1440 ? "24" : hhmm(m).replace(":00", ""));
  const label = (d: DayHours) => (d ? `${hour(d.open)} a ${hour(d.close)} h` : "cerrado");
  const short = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const order = [1, 2, 3, 4, 5, 6, 0];
  const groups: { from: number; to: number; text: string }[] = [];
  for (const d of order) {
    const text = label(hours[d]);
    const last = groups[groups.length - 1];
    if (last && last.text === text) last.to = d;
    else groups.push({ from: d, to: d, text });
  }
  return groups.map((g) => {
    const days = g.from === g.to ? short[g.from] : order.indexOf(g.to) - order.indexOf(g.from) === 1 ? `${short[g.from]} y ${short[g.to]}` : `${short[g.from]} a ${short[g.to]}`;
    return `${days}: ${g.text}`;
  });
}
