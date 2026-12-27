import { lazy, Suspense } from "react";
import BlobSvgFallback from "./BlobSvgFallback";
import FallbackNotice from "./FallbackNotice";
import { formatDataTime, needsBandRim } from "../lib/aqi";

const AirBlobScene = lazy(() => import("./AirBlobScene"));

export default function VibeCheckScreen({
  aqi,
  theme,
  resolvedTheme = "light",
  dataTime,
  lastSyncedAt = null,
  isForecast,
  isOverride = false,
  reducedMotion,
  active,
  backendConfigured = true,
  backendReachable,
  hasData,
  apiError,
}) {
  const hasRim = needsBandRim(theme, resolvedTheme);

  return (
    <section
      id="screen-vibe"
      className="snap-screen px-5 pt-28 pb-28 md:px-12 md:pt-24 md:pb-28"
      aria-label="vibe check"
    >
      <div className="mx-auto flex h-full w-full max-w-6xl min-w-0 flex-col justify-between gap-2">
        <div className="flex flex-col items-start md:items-center min-w-0">
          {isOverride ? (
            <div className="neutral-panel inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold lowercase">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: "var(--accent)" }}
                aria-hidden="true"
              />
              <span className="text-muted">dev preview override (?aqi={aqi === null ? "none" : aqi})</span>
            </div>
          ) : (
            <FallbackNotice
              backendConfigured={backendConfigured}
              backendReachable={backendReachable}
              hasData={hasData}
              error={apiError}
            />
          )}
        </div>

        <div className="grid flex-1 min-w-0 items-center gap-4 md:grid-cols-[1.1fr_0.9fr] md:gap-8">
          {/* Blob: top on mobile, right on desktop */}
          <div className="order-1 flex min-w-0 flex-col items-center justify-center md:order-2">
            <Suspense
              fallback={
                <div className="h-60 w-60 sm:h-72 sm:w-72 md:h-96 md:w-96">
                  <BlobSvgFallback aqi={aqi} theme={theme} resolvedTheme={resolvedTheme} />
                </div>
              }
            >
              <AirBlobScene
                aqi={aqi}
                theme={theme}
                resolvedTheme={resolvedTheme}
                reducedMotion={reducedMotion}
                active={active}
                label={
                  aqi === null
                    ? "unavailable air blob, still and grey"
                    : `air blob illustrating modelled US AQI ${aqi}, ${theme.label}`
                }
              />
            </Suspense>
            <p className="mt-1 text-center text-xs font-medium lowercase text-muted">
              illustration · drag to spin, tap to squish
            </p>
          </div>

          {/* AQI number (always --text), category pill (exact band colour + safe ink + optional 2px rim), EPA AirNow advice */}
          <div className="order-2 flex min-w-0 flex-col items-start md:order-1">
            {isForecast && !isOverride && (
              <span
                className="mb-2 inline-flex rounded-full px-3 py-1 text-xs font-bold lowercase"
                style={{ backgroundColor: "var(--accent)", color: "var(--on-accent)" }}
              >
                forecast hour
              </span>
            )}
            {aqi !== null && (
              <div className="aqi-giant" aria-live="polite">
                {aqi}
              </div>
            )}
            <div
              className={`band-pill max-w-full text-lg md:text-2xl lowercase ${aqi !== null ? "mt-3" : ""}`}
              style={{
                backgroundColor: theme.bg,
                color: theme.ink,
                border: hasRim ? "2px solid var(--text)" : "2px solid transparent",
              }}
              aria-live={aqi === null ? "polite" : undefined}
            >
              <span className="font-display leading-tight">{theme.label}</span>
            </div>
            <p className="mt-3 max-w-md text-base font-medium leading-snug text-text md:text-lg">
              {theme.advice}
            </p>
            <p className="mt-3 text-xs font-medium lowercase text-muted tabular-nums">
              modelled US AQI · ~45 km grid · data {formatDataTime(dataTime)}
              {lastSyncedAt ? ` · updated ${formatDataTime(lastSyncedAt)}` : ""} · open-meteo &amp; cams
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
