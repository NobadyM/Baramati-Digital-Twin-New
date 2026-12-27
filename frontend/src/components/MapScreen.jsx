import { lazy, Suspense, useState } from "react";
import { RotateCcw, Wind } from "lucide-react";
import { compassFromDegrees, getAqiTheme, needsBandRim } from "../lib/aqi";
import PlaceBottomSheet from "./PlaceBottomSheet";

const BaramatiMapScene = lazy(() => import("./BaramatiMapScene"));

export default function MapScreen({
  locations = [],
  pm25 = null,
  windSpeed = null,
  windDirection = null,
  freshness = "unavailable",
  isForecast = false,
  bandTheme,
  resolvedTheme = "light",
  reducedMotion = false,
  active = false,
}) {
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [resetSignal, setResetSignal] = useState(0);

  const windDirLabel = compassFromDegrees(windDirection).toLowerCase();

  const handleReset = () => {
    setSelectedLocation(null);
    setResetSignal((s) => s + 1);
  };

  return (
    <section
      id="screen-map"
      className="snap-screen px-4 pt-28 pb-24 md:px-12 md:pt-24 md:pb-24"
      aria-label="the map"
    >
      <div className="mx-auto flex h-full w-full max-w-6xl min-w-0 flex-col gap-3">
        {/* Heading + wind readout + reset */}
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="min-w-0">
            <h2 className="headline-lg lowercase">the map</h2>
            <p className="mt-1 text-xs font-medium lowercase text-muted md:text-sm">
              illustration · ~45 km modelled grid, not local sensors
            </p>
          </div>

          <div className="flex items-center gap-2">
            {windSpeed !== null && windSpeed !== undefined && (
              <span
                className="pill-btn cursor-default text-xs md:text-sm px-3.5"
                title="wind_speed_10m and wind_direction_10m (direction wind comes from)"
              >
                <Wind className="h-4 w-4" />
                <span>
                  {Math.round(windSpeed)} km/h
                  {windDirLabel ? ` from ${windDirLabel}` : ""}
                </span>
              </span>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="pill-icon-btn"
              aria-label="reset map view"
              title="reset view"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Map container */}
        <div className="relative flex-1 min-h-[240px] w-full overflow-hidden rounded-[28px]">
          <Suspense
            fallback={
              <div className="neutral-panel flex h-full w-full items-center justify-center rounded-[28px]">
                <span className="text-sm font-semibold lowercase text-muted">loading map…</span>
              </div>
            }
          >
            <BaramatiMapScene
              locations={locations}
              selectedLocation={selectedLocation}
              onSelectLocation={setSelectedLocation}
              pm25={pm25}
              windSpeed={windSpeed}
              windDirection={windDirection}
              bandTheme={bandTheme}
              resolvedTheme={resolvedTheme}
              reducedMotion={reducedMotion}
              resetSignal={resetSignal}
              active={active}
            />
          </Suspense>
        </div>

        {/* Keyboard-accessible place pills mirroring the 3D bubbles */}
        <div
          className="no-scrollbar flex gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label="select a baramati place on the map"
        >
          {locations.map((loc) => {
            const isSel = selectedLocation?.name === loc.name;
            const shortName = loc.name.replace(/^Baramati\s+/i, "").toLowerCase();
            const locBand = getAqiTheme(loc.aqi);
            const hasRim = needsBandRim(locBand, resolvedTheme);
            return (
              <button
                key={loc.name}
                type="button"
                onClick={() => setSelectedLocation(loc)}
                className={`pill-btn shrink-0 px-3.5 text-xs md:text-sm ${isSel ? "pill-btn-accent" : ""}`}
                aria-pressed={isSel}
              >
                <span
                  className="h-3 w-3 rounded-full shrink-0"
                  style={{
                    backgroundColor: locBand.bg,
                    border: hasRim ? "2px solid var(--text)" : "none",
                  }}
                  aria-hidden="true"
                />
                <span>{shortName}</span>
                <span className="opacity-75 tabular-nums">
                  {loc.aqi === null || loc.aqi === undefined ? "—" : Math.round(loc.aqi)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <PlaceBottomSheet
        location={selectedLocation}
        onClose={() => setSelectedLocation(null)}
        freshness={freshness}
        isForecast={isForecast}
        resolvedTheme={resolvedTheme}
      />
    </section>
  );
}
