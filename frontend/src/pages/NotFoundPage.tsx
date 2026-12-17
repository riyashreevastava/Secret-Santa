import { Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { SectionCard } from "../components/SectionCard";

/**
 * Fallback page for unknown routes.
 */
export function NotFoundPage() {
  return (
    <SectionCard
      title="Page Not Found"
      icon={<Compass className="h-5 w-5" />}
      className="mx-auto max-w-lg text-center"
    >
      <p className="mb-5 text-sm text-forest/80">
        The requested SantaSync route does not exist yet.
      </p>
      <Link
        to="/"
        className="inline-flex items-center rounded-lg bg-burgundy px-4 py-2 text-sm font-semibold text-cream hover:bg-burgundy-700"
      >
        Return Home
      </Link>
    </SectionCard>
  );
}
