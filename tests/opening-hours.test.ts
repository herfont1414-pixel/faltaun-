import { describe, expect, it } from "vitest";
import { deliverySlots, isOpenNow, nextOpeningText, openingHoursText } from "@/lib/opening-hours";

// Hora de Argentina (UTC-3) → instante real.
const ar = (iso: string) => new Date(`${iso}-03:00`);

describe("horario del local", () => {
  it("abierto o cerrado según el día, incluso pasada la medianoche", () => {
    expect(isOpenNow(ar("2026-12-14T21:00:00"))).toBe(false); // lunes: cerrado
    expect(isOpenNow(ar("2026-12-15T18:59:00"))).toBe(false); // martes antes de abrir
    expect(isOpenNow(ar("2026-12-15T19:00:00"))).toBe(true);
    expect(isOpenNow(ar("2026-12-16T00:30:00"))).toBe(false); // martes cierra a las 24
    expect(isOpenNow(ar("2026-12-19T01:30:00"))).toBe(true); // viernes sigue hasta las 2
    expect(isOpenNow(ar("2026-12-20T02:10:00"))).toBe(false);
    expect(isOpenNow(ar("2026-12-21T00:30:00"))).toBe(true); // domingo hasta la 1
  });

  it("cuándo vuelve a abrir", () => {
    expect(nextOpeningText(ar("2026-12-15T12:00:00"))).toBe("hoy a las 19:00"); // martes al mediodía
    expect(nextOpeningText(ar("2026-12-14T12:00:00"))).toBe("mañana a las 19:00"); // lunes
    expect(nextOpeningText(ar("2026-12-13T03:00:00"))).toBe("hoy a las 19:00"); // domingo de madrugada
    expect(nextOpeningText(ar("2026-12-21T02:00:00"))).toBe("mañana a las 19:00"); // lunes de madrugada → martes
  });

  it("horarios de entrega: solo dentro de la franja real (nunca al mediodía)", () => {
    expect(deliverySlots(ar("2026-12-15T12:30:00"))[0].label).toBe("19:30");
    expect(deliverySlots(ar("2026-12-14T21:00:00"))).toEqual([]); // lunes
    const tarde = deliverySlots(ar("2026-12-15T22:50:00")).map((s) => s.label);
    expect(deliverySlots(ar("2026-12-15T23:10:00"))).toEqual([]); // ya no llega antes del cierre
    expect(tarde).toEqual(["23:30"]); // cierra a las 24
    const viernes = deliverySlots(ar("2026-12-19T00:40:00")).map((s) => s.label);
    expect(viernes).toEqual(["01:30"]); // viernes noche hasta las 2
  });

  it("texto del horario", () => {
    expect(openingHoursText()).toEqual(["Lun: cerrado", "Mar a Jue: 19 a 24 h", "Vie y Sáb: 19 a 02 h", "Dom: 19 a 01 h"]);
  });
});
