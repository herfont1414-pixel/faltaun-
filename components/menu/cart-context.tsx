"use client";

import { createContext, useContext, useMemo, useState } from "react";

// Aclaración por producto ("sin tomate", "bien cocida"…). Mismo límite que en el servidor.
export const ITEM_NOTE_MAX = 120;

export interface CartItem {
  // Identifica la línea: mismo producto con distinta aclaración = líneas distintas
  // (ej.: una burger "sin tomate" y otra normal).
  key: string;
  name: string;
  price: number;
  qty: number;
  note: string;
  // Extra elegido para otra línea (doble carne de una burger): la clave de esa línea. Va debajo de
  // ella, sigue su cantidad y se borra con ella.
  parentKey?: string;
}

export type Fulfillment = "delivery" | "retiro";

interface CartContextValue {
  items: CartItem[];
  addItem: (name: string, price: number, qty?: number, note?: string, parentKey?: string) => string;
  changeQty: (key: string, delta: number) => void;
  setNote: (key: string, note: string) => void;
  clear: () => void;
  total: number;
  count: number;
  fulfillment: Fulfillment;
  setFulfillment: (value: Fulfillment) => void;
  scheduledTime: string;
  setScheduledTime: (value: string) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function cleanNote(note: string | undefined | null) {
  return (note ?? "").replace(/\s+/g, " ").trim().slice(0, ITEM_NOTE_MAX);
}
const lineKey = (name: string, note: string) => `${name}\u0000${note.toLowerCase()}`;

// Si dos líneas quedaron con la misma clave, se juntan sumando cantidades.
function mergeSameKey(list: CartItem[]): CartItem[] {
  const out: CartItem[] = [];
  for (const it of list) {
    const same = out.find((o) => o.key === it.key);
    if (same) same.qty += it.qty;
    else out.push({ ...it });
  }
  return out;
}

// Líneas en el orden en que se muestran y se mandan: cada producto seguido de sus extras.
export function orderedCartItems(items: CartItem[]): CartItem[] {
  const out: CartItem[] = [];
  for (const it of items) {
    if (it.parentKey && items.some((p) => p.key === it.parentKey)) continue;
    out.push(it);
    for (const child of items) if (child.parentKey === it.key) out.push(child);
  }
  return out;
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [fulfillment, setFulfillment] = useState<Fulfillment>("delivery");
  const [scheduledTime, setScheduledTime] = useState("lo_antes_posible");

  // Devuelve la clave de la línea (para colgarle extras).
  function addItem(name: string, price: number, qty = 1, rawNote = "", parentKey?: string) {
    const note = parentKey ? "" : cleanNote(rawNote);
    const key = parentKey ? `${parentKey}\u0001${name}` : lineKey(name, note);
    setItems((prev) => {
      const existing = prev.find((it) => it.key === key);
      if (existing) {
        return prev.map((it) => (it.key === key ? { ...it, qty: it.qty + qty } : it));
      }
      return [...prev, { key, name, price, qty, note, ...(parentKey ? { parentKey } : {}) }];
    });
    return key;
  }

  // Cambiar la cantidad de un producto cambia igual la de sus extras (son "por unidad"); si el
  // producto se saca del carrito, sus extras también.
  function changeQty(key: string, delta: number) {
    setItems((prev) =>
      prev
        .map((it) => (it.key === key || it.parentKey === key ? { ...it, qty: it.qty + delta } : it))
        .filter((it) => it.qty > 0 && (!it.parentKey || prev.some((p) => p.key === it.parentKey && p.qty + (p.key === key ? delta : 0) > 0)))
    );
  }

  // Cambiar la aclaración de una línea. Si queda igual a otra línea del mismo producto,
  // se juntan en una sola (se suman las cantidades).
  function setNote(key: string, rawNote: string) {
    const note = cleanNote(rawNote);
    setItems((prev) => {
      const line = prev.find((it) => it.key === key);
      if (!line) return prev;
      const newKey = lineKey(line.name, note);
      if (line.parentKey) return prev; // los extras no llevan aclaración
      if (newKey === key) return prev.map((it) => (it.key === key ? { ...it, note } : it));
      // Los extras de esta línea pasan a colgar de la clave nueva.
      const relink = (list: CartItem[]) =>
        mergeSameKey(list.map((it) => (it.parentKey === key ? { ...it, parentKey: newKey, key: `${newKey}\u0001${it.name}` } : it)));
      const twin = prev.find((it) => it.key === newKey);
      if (twin) {
        return relink(prev
          .filter((it) => it.key !== key)
          .map((it) => (it.key === newKey ? { ...it, qty: it.qty + line.qty } : it)));
      }
      return relink(prev.map((it) => (it.key === key ? { ...it, key: newKey, note } : it)));
    });
  }

  function clear() {
    setItems([]);
  }

  const total = useMemo(() => items.reduce((sum, it) => sum + it.price * it.qty, 0), [items]);
  const count = useMemo(() => items.reduce((sum, it) => sum + it.qty, 0), [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        changeQty,
        setNote,
        clear,
        total,
        count,
        fulfillment,
        setFulfillment,
        scheduledTime,
        setScheduledTime,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart debe usarse dentro de CartProvider");
  return ctx;
}
