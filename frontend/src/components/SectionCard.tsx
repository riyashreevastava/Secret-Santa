import type { ReactNode } from "react";

interface SectionCardProps {
  title?: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Reusable card surface styled with SantaSync cream and gold accents.
 */
export function SectionCard({
  title,
  icon,
  children,
  className = "",
}: SectionCardProps) {
  return (
    <section
      className={`rounded-2xl border border-gold/40 bg-cream-100 p-6 shadow-sm ${className}`}
    >
      {title && (
        <div className="mb-4 flex items-center gap-2.5 border-b border-gold/25 pb-3">
          {icon && <span className="text-burgundy">{icon}</span>}
          <h2 className="text-lg font-semibold text-forest">{title}</h2>
        </div>
      )}
      {children}
    </section>
  );
}
