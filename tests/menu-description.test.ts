import { describe, it, expect } from "vitest";
import { formatIngredients, ingredientsText } from "@/lib/menu-description";

describe("descripción de productos en el menú (estilo D)", () => {
  it("ordena separadores y pone la y antes del último", () => {
    const parts = formatIngredients("pan brioche,medallon de carne, chedar,bacon y salsa madero.");
    expect(ingredientsText(parts)).toBe("pan brioche, medallón de carne, cheddar, bacon y salsa madero");
  });

  it("corrige errores comunes de tipeo, solo palabras completas", () => {
    expect(ingredientsText(formatIngredients("morron asadp + Roqefort / ppas"))).toBe("morrón asado, Roquefort y papas");
    expect(ingredientsText(formatIngredients("Cheddar"))).toBe("Cheddar");
  });

  it("resalta lo de la casa y lo marcado entre asteriscos", () => {
    const parts = formatIngredients("lechuga, tomate, salsa Madero, *alioli*");
    expect(parts.filter((p) => p.special).map((p) => p.text)).toEqual(["salsa Madero", "alioli"]);
  });

  it("sin descripción no muestra nada", () => {
    expect(formatIngredients(null)).toEqual([]);
    expect(formatIngredients("   ")).toEqual([]);
  });
});
