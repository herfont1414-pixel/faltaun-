// Cómo se muestra "lo que lleva" cada producto en el menú online (estilo D): la lista de
// ingredientes prolija —comas con su espacio, "y" antes del último, errores comunes
// corregidos— y lo especial de la casa resaltado. Solo cambia cómo se VE: lo guardado en
// Productos queda igual (la comanda y la caja siguen usando el texto original).

export interface IngredientPart {
  text: string;
  special: boolean;
}

// Errores de tipeo que aparecen en la carta. Palabra completa, sin importar mayúsculas.
const FIXES: Record<string, string> = {
  chedar: "cheddar",
  chedard: "cheddar",
  roqefort: "roquefort",
  roquefor: "roquefort",
  medallon: "medallón",
  morron: "morrón",
  asadp: "asado",
  jamon: "jamón",
  palmitoo: "palmito",
  ppas: "papas",
  salchicas: "salchichas",
  reeduccion: "reducción",
  reduccion: "reducción",
  limon: "limón",
  champinon: "champiñón",
  champinones: "champiñones",
  muzarella: "muzzarella",
  mozarella: "mozzarella",
  cebola: "cebolla",
  lechga: "lechuga",
  tomte: "tomate",
};

// Lo "de la casa": se resalta en naranja. También se puede marcar a mano en Productos
// escribiéndolo entre asteriscos: *salsa de la casa*.
const SPECIAL = /\b(madero|casera|casero|de la casa|especial|secreta|ahumad[oa]s?)\b/i;

function fixWords(text: string): string {
  return text.replace(/[\p{L}]+/gu, (word) => {
    const fixed = FIXES[word.toLowerCase()];
    if (!fixed) return word;
    // Respeta la mayúscula inicial: "Roqefort" → "Roquefort".
    return word[0] === word[0].toUpperCase() ? fixed[0].toUpperCase() + fixed.slice(1) : fixed;
  });
}

export function formatIngredients(raw: string | null | undefined): IngredientPart[] {
  const text = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!text) return [];
  const pieces = text
    .replace(/[.;]+$/g, "")
    // Separadores que se usan al cargar: coma, punto y coma, " + ", " - ", " / ", " y ".
    .split(/\s*[,;]\s*|\s+[+\-/·]\s+|\s+y\s+/i)
    .map((p) => p.trim())
    .filter(Boolean);
  return pieces.map((piece) => {
    const marked = /^\*.*\*$/.test(piece);
    const clean = fixWords(piece.replace(/^\*+|\*+$/g, "").trim());
    return { text: clean, special: marked || SPECIAL.test(clean) };
  });
}

// Texto plano (para tests y lectores de pantalla): "a, b y c".
export function ingredientsText(parts: IngredientPart[]): string {
  const names = parts.map((p) => p.text);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}
