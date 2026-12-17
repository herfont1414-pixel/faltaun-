import { describe, it, expect, beforeAll } from "vitest";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Vitest compila el JSX del componente en modo clásico (necesita React en el ámbito).
(globalThis as unknown as { React: typeof React }).React = React;

describe("contacto al final del menú", () => {
  let html = "";
  beforeAll(async () => {
    const { ContactFooter } = await import("@/components/menu/contact-footer");
    html = renderToStaticMarkup(createElement(ContactFooter));
  });

  it("Instagram abre el perfil oficial en una pestaña nueva", () => {
    expect(html).toContain('href="https://www.instagram.com/madero_resto/"');
    expect(html).toContain("@madero_resto");
    expect(html).toContain("Seguir en Instagram");
  });

  it("WhatsApp: mientras no carga el número de Configuración, abre una conversación con el de respaldo, sin mensaje predefinido", () => {
    expect(html).toContain('href="https://wa.me/5493755300822"');
    expect(html).not.toContain("?text=");
    expect(html).toContain("+54 3755 300822");
    expect(html).toContain("Hablar por WhatsApp");
  });

  it("los enlaces son externos y seguros, y el pie dice Madero Restó", () => {
    expect(html.match(/target="_blank"/g)).toHaveLength(3);
    expect(html.match(/rel="noopener noreferrer"/g)).toHaveLength(3);
    expect(html).toContain("Madero Restó");
    expect(html).toContain("Buena comida, mejores momentos");
  });

  it("muestra los horarios reales del local y el link a la ubicación en Google Maps", () => {
    expect(html).toContain("Horarios");
    expect(html).toContain("Lun: cerrado");
    expect(html).toContain("Vie y Sáb: 19 a 02 h");
    expect(html).toContain("Dónde estamos");
    expect(html).toContain("query=-27.3740768,-54.7444737");
    expect(html).toContain("Cómo llegar");
    expect(html.match(/href="/g)).toHaveLength(3);
  });
});
