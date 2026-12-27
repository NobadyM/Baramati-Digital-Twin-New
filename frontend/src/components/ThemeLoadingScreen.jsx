export default function ThemeLoadingScreen() {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 px-6"
      style={{ backgroundColor: "var(--page-bg)", color: "var(--text)" }}
      role="status"
      aria-live="polite"
    >
      <div
        className="h-24 w-24 rounded-full animate-pulse"
        style={{ backgroundColor: "var(--aqi-unavailable)" }}
        aria-hidden="true"
      />
      <div className="text-center">
        <p className="font-display text-2xl lowercase">baramati air</p>
        <p className="mt-1 text-sm font-medium lowercase text-muted">
          loading modelled US AQI from open-meteo…
        </p>
      </div>
    </div>
  );
}
