import {
  ArrowRight,
  BellRing,
  CalendarHeart,
  Gift,
  PlusCircle,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  Users,
} from "lucide-react";
import { Link } from "react-router-dom";
import { FestiveSnowfall } from "../components/FestiveSnowfall";
import { SectionCard } from "../components/SectionCard";
import { useAuth } from "../context/AuthContext";

const FEATURES = [
  {
    title: "Smart Exclusion Rules",
    description:
      "Prevent household, partner, or recent repeat pairings automatically during draw matching.",
    icon: SlidersHorizontal,
  },
  {
    title: "Curated Wishlists & Hints",
    description:
      "Participants share gift preferences, sizes, and thoughtful clues without spoiling the surprise.",
    icon: Gift,
  },
  {
    title: "Budget & Date Guardrails",
    description:
      "Set spending limits, RSVP deadlines, and exchange dates that keep every group aligned.",
    icon: CalendarHeart,
  },
  {
    title: "Private Match Reveals",
    description:
      "Each member sees only their assigned recipient, protected by Cognito-authenticated sessions.",
    icon: ShieldCheck,
  },
  {
    title: "Group Invite Codes",
    description:
      "Spin up an exchange in seconds and invite teammates or family with a simple join link.",
    icon: Users,
  },
  {
    title: "Timely Reminders",
    description:
      "Keep gift shopping on track with countdown milestones and exchange status updates.",
    icon: BellRing,
  },
] as const;

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Create or Join an Exchange",
    description:
      "Start a new Secret Santa room with a budget and date, or enter an invite code to join an existing group.",
  },
  {
    step: "02",
    title: "Add Wishlists & Exclusions",
    description:
      "Share what makes a great gift for you and mark any pairings that should be avoided.",
  },
  {
    step: "03",
    title: "Run the Match & Reveal",
    description:
      "SantaSync assigns Secret Santas fairly and privately so everyone can focus on thoughtful gifting.",
  },
] as const;

/**
 * Landing page with festive hero, Create/Join Exchange CTAs, features, and How It Works.
 */
export function HomePage() {
  const { isAuthenticated, authMode } = useAuth();

  return (
    <div className="space-y-14 pb-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-gold/40 bg-forest px-6 py-12 text-cream shadow-xl sm:px-10 sm:py-16">
        <FestiveSnowfall />

        <div className="relative grid items-center gap-10 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-gold/50 bg-burgundy/90 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-gold">
              <Sparkles className="h-3.5 w-3.5 animate-twinkle" />
              AWS Winter Hackathon • Secret Santa Platform
            </span>

            <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
              Festive gift exchanges,{" "}
              <span className="text-gold">effortlessly matched.</span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-cream/85 sm:text-lg">
              Organize office, friend, and family Secret Santa exchanges with smart
              exclusion rules, personal wishlists, and secure AWS authentication.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                to="/exchanges/create"
                className="inline-flex items-center gap-2 rounded-xl bg-gold px-5 py-3 text-sm font-semibold text-forest shadow-md transition-transform hover:-translate-y-0.5 hover:bg-gold-200"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Create Exchange</span>
              </Link>

              <Link
                to="/exchanges/join"
                className="inline-flex items-center gap-2 rounded-xl border border-gold/60 bg-burgundy px-5 py-3 text-sm font-semibold text-cream shadow-md transition-transform hover:-translate-y-0.5 hover:bg-burgundy-700"
              >
                <UserPlus className="h-4 w-4 text-gold" />
                <span>Join Exchange</span>
              </Link>
            </div>

            <p className="text-xs text-cream/75">
              {isAuthenticated
                ? "Your session is active — jump straight into your exchanges."
                : authMode === "demo"
                  ? "Local demo authentication enabled for instant testing before Cognito setup."
                  : "Protected by Amazon Cognito authentication."}
            </p>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-gold/40 bg-forest-950/75 p-6 shadow-inner backdrop-blur-sm">
              <div className="mb-4 flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-gold">
                  <Gift className="h-5 w-5 animate-float-gentle" />
                  Winter Exchange Preview
                </span>
                <span className="rounded-full bg-burgundy px-2.5 py-0.5 text-[11px] font-semibold text-cream">
                  $25 Budget
                </span>
              </div>

              <div className="space-y-3 text-sm">
                <div className="rounded-xl border border-gold/25 bg-forest-800/60 p-3.5">
                  <p className="text-xs uppercase tracking-wide text-gold/90">
                    Event
                  </p>
                  <p className="mt-0.5 font-semibold text-cream">
                    AWS Winter Hackathon Gift Swap
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-gold/25 bg-forest-800/60 p-3">
                    <p className="text-xs text-cream/70">Participants</p>
                    <p className="mt-0.5 text-lg font-bold text-gold">12</p>
                  </div>
                  <div className="rounded-xl border border-gold/25 bg-forest-800/60 p-3">
                    <p className="text-xs text-cream/70">Exclusions</p>
                    <p className="mt-0.5 text-lg font-bold text-gold">Active</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="space-y-6" aria-labelledby="features-heading">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-burgundy">
              Designed for Stress-Free Gifting
            </p>
            <h2
              id="features-heading"
              className="mt-1 text-2xl font-bold tracking-tight text-forest sm:text-3xl"
            >
              Everything your holiday swap needs
            </h2>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <SectionCard
                key={feature.title}
                title={feature.title}
                icon={<Icon className="h-5 w-5" />}
                className="transition-transform duration-200 hover:-translate-y-0.5"
              >
                <p className="text-sm leading-relaxed text-forest/80">
                  {feature.description}
                </p>
              </SectionCard>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section
        className="rounded-3xl border border-gold/40 bg-cream-100 p-6 shadow-sm sm:p-10"
        aria-labelledby="how-it-works-heading"
      >
        <div className="mb-8 max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-burgundy">
            How It Works
          </p>
          <h2
            id="how-it-works-heading"
            className="text-2xl font-bold tracking-tight text-forest sm:text-3xl"
          >
            From invite to gift reveal in three steps
          </h2>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          {HOW_IT_WORKS.map((item) => (
            <div
              key={item.step}
              className="relative rounded-2xl border border-gold/35 bg-cream p-6"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-forest text-sm font-bold text-gold">
                {item.step}
              </span>
              <h3 className="mt-4 text-lg font-semibold text-forest">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-forest/80">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-gold/30 pt-6">
          <p className="text-sm font-medium text-forest/85">
            Ready to kick off this year&apos;s Secret Santa?
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/exchanges/create"
              className="inline-flex items-center gap-2 rounded-xl bg-burgundy px-4 py-2.5 text-sm font-semibold text-cream transition-colors hover:bg-burgundy-700"
            >
              <span>Create Exchange</span>
              <ArrowRight className="h-4 w-4 text-gold" />
            </Link>
            <Link
              to="/exchanges/join"
              className="inline-flex items-center gap-2 rounded-xl border border-forest/30 bg-cream px-4 py-2.5 text-sm font-semibold text-forest transition-colors hover:bg-cream-200"
            >
              <span>Join Exchange</span>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
