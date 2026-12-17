interface BrandLogoProps {
  className?: string;
}

// Logo del panel: "MADERO" crema + "SYS" naranja, con la letra de títulos (Big Shoulders).
export function BrandLogo({ className }: BrandLogoProps) {
  return (
    <div
      className={`select-none text-[30px] font-extrabold uppercase leading-none tracking-[0.01em] ${className ?? ""}`}
      style={{ fontFamily: "var(--font-title, var(--font-display))" }}
    >
      <span className="text-[#EFE3D0]">Madero</span>
      <span className="text-[#F07A2B]">Sys</span>
    </div>
  );
}
