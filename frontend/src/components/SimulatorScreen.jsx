import { lazy, Suspense, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { POLLUTANTS } from "../lib/pollutants";
import { estimateUsAqi, getAqiTheme, needsBandRim } from "../lib/aqi";
import { scorePilot } from "../services/api";
import BlobSvgFallback from "./BlobSvgFallback";

const AirBlobScene = lazy(() => import("./AirBlobScene"));

const INITIAL_VALUES = Object.fromEntries(POLLUTANTS.map((p) => [p.key, p.defaultSim]));

const PRESETS = [
  {
    name: "clean",
    values: { "PM2.5": 8, PM10: 25, NO2: 10, SO2: 5, CO: 0.3, O3: 45 },
  },
  {
    name: "moderate",
    values: { "PM2.5": 28, PM10: 62, NO2: 20, SO2: 8, CO: 0.5, O3: 66 },
  },
  {
    name: "smog",
    values: { "PM2.5": 165, PM10: 290, NO2: 92, SO2: 42, CO: 3.1, O3: 88 },
  },
];

export default function SimulatorScreen({
  backendConfigured = true,
  backendReachable = false,
  resolvedTheme = "light",
  reducedMotion = false,
  active = false,
}) {
  const [values, setValues] = useState(INITIAL_VALUES);
  const [mlLoading, setMlLoading] = useState(false);
  const [mlResult, setMlResult] = useState(null);
  const [mlError, setMlError] = useState(null);

  const estAqi = useMemo(() => estimateUsAqi(values), [values]);
  const estBand = useMemo(() => getAqiTheme(estAqi), [estAqi]);
  const hasRim = needsBandRim(estBand, resolvedTheme);

  const handleSlider = (key, raw) => {
    setValues((prev) => ({ ...prev, [key]: Number(raw) }));
    setMlResult(null);
    setMlError(null);
  };

  const handleRunMl = async () => {
    if (!backendReachable) return;
    setMlLoading(true);
    setMlError(null);
    try {
      const payload = {
        "PM2.5": values["PM2.5"],
        PM10: values.PM10,
        NO2: values.NO2,
        CO: values.CO,
        OZONE: values.O3,
      };
      const res = await scorePilot(payload);
      setMlResult(res);
    } catch (err) {
      setMlError(err.message || "pilot scoring unavailable");
    } finally {
      setMlLoading(false);
    }
  };

  return (
    <section
      id="screen-sim"
      className="snap-screen px-4 pt-28 pb-24 md:px-12 md:pt-24 md:pb-24"
      aria-label="play with it, pretend mode"
    >
      <div className="mx-auto flex h-full w-full max-w-6xl min-w-0 flex-col gap-3 overflow-y-auto no-scrollbar">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <span
              className="inline-flex rounded-full px-3 py-1 text-xs font-extrabold lowercase"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--on-accent)",
              }}
            >
              pretend mode
            </span>
            <h2 className="headline-lg mt-1.5 lowercase">play with it</h2>
            <p className="mt-0.5 text-xs font-medium lowercase text-muted md:text-sm">
              move sliders to feed the blob · illustrative US AQI estimate, not live data
            </p>
          </div>

          <div className="flex gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => {
                  setValues(preset.values);
                  setMlResult(null);
                  setMlError(null);
                }}
                className="pill-btn px-3 text-xs"
              >
                {preset.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setValues(INITIAL_VALUES);
                setMlResult(null);
                setMlError(null);
              }}
              className="pill-icon-btn"
              aria-label="reset simulator sliders"
              title="reset"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid flex-1 items-center gap-4 md:grid-cols-[0.9fr_1.1fr]">
          {/* Neutral panel framing the exact-band blob + number + category pill */}
          <div className="flex flex-col items-center justify-center">
            <div className="neutral-panel flex w-full max-w-[270px] flex-col items-center gap-2 rounded-[28px] p-4 md:max-w-[310px] md:p-5">
              <div className="flex h-36 w-36 items-center justify-center sm:h-44 sm:w-44 md:h-52 md:w-52">
                <Suspense
                  fallback={
                    <BlobSvgFallback
                      aqi={estAqi}
                      theme={estBand}
                      resolvedTheme={resolvedTheme}
                    />
                  }
                >
                  <AirBlobScene
                    aqi={estAqi}
                    theme={estBand}
                    resolvedTheme={resolvedTheme}
                    reducedMotion={reducedMotion}
                    active={active}
                    className="h-full w-full"
                    label={`pretend mode blob showing estimated US AQI ${estAqi}, ${estBand.label}`}
                  />
                </Suspense>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="font-display text-4xl leading-none tabular-nums text-text md:text-5xl">
                  {estAqi}
                </span>
                <span
                  className="band-pill text-xs lowercase"
                  style={{
                    backgroundColor: estBand.bg,
                    color: estBand.ink,
                    border: hasRim ? "2px solid var(--text)" : "2px solid transparent",
                  }}
                >
                  {estBand.label}
                </span>
              </div>
            </div>
          </div>

          {/* 6 chunky sliders + optional backend-gated ML pilot check */}
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              {POLLUTANTS.map((p) => (
                <label
                  key={p.key}
                  className="neutral-panel flex flex-col gap-3 rounded-2xl px-3.5 py-3"
                >
                  <div className="flex items-baseline justify-between gap-2 text-xs font-bold lowercase">
                    <span className="text-text">{p.label}</span>
                    <span className="tabular-nums text-muted">
                      {values[p.key]} {p.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={p.sliderMax}
                    step={p.sliderStep}
                    value={values[p.key]}
                    onChange={(e) => handleSlider(p.key, e.target.value)}
                    className="chunky-range chunky-range-sm"
                    style={{ height: "8px" }}
                  />
                </label>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRunMl}
                disabled={!backendReachable || mlLoading}
                className="pill-btn pill-btn-accent px-4 text-xs md:text-sm"
              >
                {mlLoading ? "checking…" : "check ml pilot (shadow mode)"}
              </button>
              {!backendReachable && (
                <span className="text-xs font-medium text-muted">
                  {backendConfigured
                    ? "backend unreachable — ml check runs only when connected"
                    : "direct open-meteo mode — no backend connected, ml checks paused"}
                </span>
              )}
            </div>

            {mlError && (
              <p className="text-xs font-semibold text-muted">{mlError}</p>
            )}

            {mlResult && (
              <div className="neutral-panel rounded-2xl px-4 py-3 text-xs font-medium text-text">
                <strong>shadow-mode pilot result:</strong>{" "}
                {mlResult.one_class_svm?.flagged ? "screening signal" : "not flagged"} (experimental
                only; does not create alerts).
              </div>
            )}

            <p className="text-[11px] font-medium lowercase text-muted">
              data credit: open-meteo &amp; cams (~45 km modelled grid, not local sensors)
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
