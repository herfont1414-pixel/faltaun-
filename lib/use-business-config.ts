"use client";

import { useEffect, useState } from "react";

export interface PublicBusinessConfig {
  name: string;
  address: string;
  hours: string;
  whatsappNumber: string;
  transferAlias: string;
  transferHolder: string;
  // false = el local no está recibiendo pedidos web (en la nube, cuando la PC no está conectada).
  ordersOpen?: boolean;
}

// Una sola consulta por visita aunque varias partes de la página la usen (encabezado, aviso de
// cerrado, carrito, pie): cada consulta en la nube cuenta en el plan de la base.
let shared: Promise<PublicBusinessConfig | null> | null = null;

export function useBusinessConfig() {
  const [config, setConfig] = useState<PublicBusinessConfig | null>(null);

  useEffect(() => {
    if (!shared) {
      shared = fetch("/api/business-config")
        .then((res) => res.json())
        .then((data: { config: PublicBusinessConfig }) => data.config ?? null)
        .catch(() => {
          // sin config cargada, los links de WhatsApp caen al número por
          // variable de entorno (ver lib/whatsapp.ts).
          shared = null;
          return null;
        });
    }
    let alive = true;
    shared.then((c) => alive && setConfig(c));
    return () => {
      alive = false;
    };
  }, []);

  return config;
}
