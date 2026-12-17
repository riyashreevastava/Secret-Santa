const SNOWFLAKES = [
  { left: "8%", delay: "0s", duration: "11s", size: "h-1.5 w-1.5" },
  { left: "22%", delay: "2.4s", duration: "13s", size: "h-2 w-2" },
  { left: "38%", delay: "1.1s", duration: "9.5s", size: "h-1.5 w-1.5" },
  { left: "56%", delay: "3.7s", duration: "12s", size: "h-2 w-2" },
  { left: "74%", delay: "0.8s", duration: "10.5s", size: "h-1.5 w-1.5" },
  { left: "90%", delay: "2.9s", duration: "11.5s", size: "h-2 w-2" },
] as const;

/**
 * Subtle decorative snowfall overlay for festive hero banners.
 */
export function FestiveSnowfall() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {SNOWFLAKES.map((flake, idx) => (
        <span
          key={idx}
          style={{
            left: flake.left,
            animationDelay: flake.delay,
            animationDuration: flake.duration,
          }}
          className={`animate-snow-drift absolute -top-2 rounded-full bg-gold/40 ${flake.size}`}
        />
      ))}
    </div>
  );
}
