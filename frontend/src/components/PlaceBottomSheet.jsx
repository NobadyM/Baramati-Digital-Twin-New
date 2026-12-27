import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { getAqiTheme, formatDataTime, needsBandRim } from "../lib/aqi";
import { POLLUTANTS, formatPollutantValue } from "../lib/pollutants";

export default function PlaceBottomSheet({
  location,
  onClose,
  freshness,
  isForecast,
  resolvedTheme = "light",
}) {
  useEffect(() => {
    if (!location) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [location, onClose]);

  const locBand = location ? getAqiTheme(location.aqi) : null;
  const hasRim = locBand ? needsBandRim(locBand, resolvedTheme) : false;

  return (
    <AnimatePresence>
      {location && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:justify-end md:p-8"
          role="dialog"
          aria-modal="true"
          aria-labelledby="place-sheet-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0"
            style={{ backgroundColor: "var(--backdrop)" }}
          />

          <motion.div
            initial={{ y: 48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 48, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="neutral-panel relative z-10 w-full max-w-md rounded-t-[28px] p-6 pb-8 md:rounded-[28px]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-bold lowercase text-muted">
                  {isForecast ? "forecast hour" : freshness} ·{" "}
                  {formatDataTime(location.measurement_timestamp)}
                </p>
                <h3
                  id="place-sheet-title"
                  className="font-display mt-1 text-2xl lowercase leading-tight text-text"
                >
                  {location.name.toLowerCase()}
                </h3>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-0 cursor-pointer transition-colors"
                style={{ backgroundColor: "var(--control-bg)", color: "var(--text)" }}
                aria-label="close place details"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <span className="font-display text-6xl leading-none tabular-nums text-text">
                {location.aqi === null || location.aqi === undefined ? "—" : Math.round(location.aqi)}
              </span>
              <span
                className="band-pill text-sm lowercase"
                style={{
                  backgroundColor: locBand.bg,
                  color: locBand.ink,
                  border: hasRim ? "2px solid var(--text)" : "2px solid transparent",
                }}
              >
                {locBand.label}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2">
              {POLLUTANTS.map((p) => {
                const v = formatPollutantValue(p.key, location.pollutants?.[p.key]);
                return (
                  <div
                    key={p.key}
                    className="rounded-2xl px-3 py-2.5"
                    style={{ backgroundColor: "var(--control-bg)" }}
                  >
                    <div className="text-[11px] font-bold lowercase text-muted">{p.label}</div>
                    <div className="mt-0.5 text-lg font-extrabold leading-tight tabular-nums text-text">
                      {v === null ? "—" : v}
                    </div>
                    <div className="text-[10px] font-medium text-muted">{p.unit}</div>
                  </div>
                );
              })}
            </div>

            <p className="mt-4 text-xs font-medium leading-snug text-muted">
              modelled US AQI from Open-Meteo &amp; CAMS on a ~45 km grid — this point is an
              area estimate, not a local sensor reading.
            </p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
