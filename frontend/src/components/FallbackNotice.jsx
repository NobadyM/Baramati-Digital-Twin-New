export default function FallbackNotice({
  backendConfigured = true,
  backendReachable,
  hasData,
  error,
}) {
  // Always warn clearly if Open-Meteo data itself is unavailable.
  if (!hasData) {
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
        <span className="text-muted">
          {`air data is unavailable right now${error ? ` (${error})` : ""}. no numbers are being guessed.`}
        </span>
      </div>
    );
  }

  // Only show the "backend unreachable" banner when a backend is actually configured
  // (e.g., local dev or a hosted VITE_API_BASE_URL on Vercel). Frontend-only deployments
  // read directly from Open-Meteo and note ML status under "play with it" and "nerd stuff".
  if (!backendConfigured || backendReachable !== false) return null;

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
      <span className="text-muted">
        backend is unreachable — showing modelled data directly from open-meteo. ml checks are paused.
      </span>
    </div>
  );
}
