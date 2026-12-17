import { formatIngredients } from "@/lib/menu-description";

// Lo que lleva el producto, estilo D: mayúsculas chicas, "y" antes del último y lo de la
// casa en naranja.
export function Ingredients({ text, muted = false, className = "" }: { text: string | null | undefined; muted?: boolean; className?: string }) {
  const parts = formatIngredients(text);
  if (!parts.length) return null;
  return (
    <p
      className={`text-[11.5px] font-medium uppercase leading-[1.45] tracking-[0.08em] ${
        muted ? "text-stone-600" : "text-stone-300"
      } ${className}`}
    >
      {parts.map((part, i) => (
        <span key={i}>
          {i > 0 && (i === parts.length - 1 ? " y " : ", ")}
          {part.special && !muted ? <span className="font-semibold text-ember">{part.text}</span> : part.text}
        </span>
      ))}
    </p>
  );
}
