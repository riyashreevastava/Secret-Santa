import { Construction } from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeader } from "../components/PageHeader";
import { SectionCard } from "../components/SectionCard";

interface ModulePlaceholderPageProps {
  title: string;
  description: string;
  badge?: string;
  compact?: boolean;
}

/**
 * Placeholder view for routes scheduled in upcoming implementation phases.
 */
export function ModulePlaceholderPage({
  title,
  description,
  badge = "Upcoming Phase",
  compact = false,
}: ModulePlaceholderPageProps) {
  if (compact) {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-burgundy/10 text-burgundy">
          <Construction className="h-6 w-6" />
        </div>
        <h1 className="text-xl font-bold text-forest">{title}</h1>
        <p className="text-sm text-forest/80">{description}</p>
        <Link
          to="/"
          className="inline-flex items-center justify-center rounded-lg bg-forest px-4 py-2 text-sm font-semibold text-cream transition-colors hover:bg-forest-800"
        >
          Back to Overview
        </Link>
      </div>
    );
  }

  return (
    <div>
      <PageHeader title={title} description={description} badge={badge} />
      <SectionCard
        title="Module Scaffolding Ready"
        icon={<Construction className="h-5 w-5" />}
      >
        <p className="text-sm text-forest/80">
          This route and layout shell are configured in Phase 1. Feature workflows
          and AWS API integrations will be implemented in subsequent phases.
        </p>
      </SectionCard>
    </div>
  );
}
