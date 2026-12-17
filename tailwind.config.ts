import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Estilo "Brasa" del menú online (el panel admin usa admin.css, no estos colores).
        base: {
          DEFAULT: "#17110D",
          soft: "#1D1510",
          card: "#221912",
          raised: "#2A1C12",
        },
        ember: {
          DEFAULT: "#F07A2B",
          soft: "#F4924F",
          deep: "#C45F1D",
        },
        line: {
          DEFAULT: "#2E241C",
          strong: "#3A2E24",
          ember: "#5A3418",
        },
        // Grises cálidos: texto #EFE3D0 y secundario #A8957F.
        stone: {
          50: "#F7EEE2",
          100: "#EFE3D0",
          200: "#E2D3BD",
          300: "#C9B79F",
          400: "#A8957F",
          500: "#8A7864",
          600: "#6B5B4A",
          700: "#4A3E33",
          800: "#2E241C",
          900: "#221912",
          950: "#17110D",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "serif"],
        sans: ["var(--font-sans)", "sans-serif"],
      },
      borderRadius: {
        xl2: "1.25rem",
      },
    },
  },
  plugins: [],
};

export default config;
