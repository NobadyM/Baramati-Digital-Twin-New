export default function FallbackNotice({ backendReachable, hasData, error }) {
  if (hasData && backendReachable !== false) return null;

  const message = !hasData
    ? `air data is unavailable right now${error ? ` (${error})` : ""}. no numbers are being guessed.`
    : "backend is unreachable — showing modelled data directly from open-meteo. ml checks are paused.";

  return (
    <div
      role="status"
      aria-live="polite"
      className="neutral-panel mx-auto inline-flex max-w-xl items-center gap-2 rounded-full px-4 py-2 text-xs md:text-sm font-medium lowercase"
    >
      <span
        className="h-2 w-2 shrink-0 rounded-full"
        style={{ backgroundColor: "var(--accent)" }}
        aria-hidden="true"
      />
      <span className="text-muted">{message}</span>
    </div>
  );
}
