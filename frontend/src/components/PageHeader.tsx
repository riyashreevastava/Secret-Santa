import type { ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  description: string;
  badge?: string;
  actions?: ReactNode;
}

/**
 * Reusable page title banner with optional badge and right-aligned actions.
 */
export function PageHeader({
  title,
  description,
  badge,
  actions,
}: PageHeaderProps) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-4 border-b border-gold/30 pb-6 sm:flex-row sm:items-end">
      <div className="space-y-2">
        {badge && (
          <span className="inline-flex items-center rounded-full bg-burgundy px-3 py-0.5 text-xs font-semibold uppercase tracking-wide text-cream">
            {badge}
          </span>
        )}
        <h1 className="text-2xl font-bold tracking-tight text-forest sm:text-3xl">
          {title}
        </h1>
        <p className="max-w-2xl text-sm text-forest/80 sm:text-base">
          {description}
        </p>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-3">{actions}</div>}
    </div>
  );
}
