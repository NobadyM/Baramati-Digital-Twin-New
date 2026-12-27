import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Download, X } from "lucide-react";
import { scorePilot } from "../services/api";

function readNum(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export default function NerdStuffSheet({
  isOpen,
  onClose,
  liveData,
  mapData,
  locations = [],
  backendConfigured = true,
  backendReachable = false,
}) {
  const [tab, setTab] = useState("pilot");
  const [jsonTab, setJsonTab] = useState("live");
  const [copied, setCopied] = useState(false);
  const [pilotState, setPilotState] = useState({ key: null, items: [] });

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const stationInputs = useMemo(
    () =>
      locations.map((loc) => {
        const p = loc.pollutants || {};
        const values = {
          "PM2.5": readNum(p["PM2.5"] ?? p.PM2_5),
          PM10: readNum(p.PM10),
          NO2: readNum(p.NO2),
          CO: readNum(p.CO),
          OZONE: readNum(p.OZONE ?? p.O3),
        };
        const missing = Object.entries(values)
          .filter(([, val]) => val === null)
          .map(([k]) => k);
        return { name: loc.name, values, missing };
      }),
    [locations]
  );

  const inputKey = JSON.stringify({ open: isOpen, tab, backendReachable, stationInputs });

  useEffect(() => {
    if (!isOpen || tab !== "pilot" || !backendReachable || !stationInputs.length) return undefined;
    let cancelled = false;
    Promise.resolve().then(async () => {
      const scored = await Promise.all(
        stationInputs.map(async (st) => {
          if (st.missing.length) return { ...st, result: null, error: null };
          try {
            return { ...st, result: await scorePilot(st.values), error: null };
          } catch (err) {
            return { ...st, result: null, error: err.message || "scoring unavailable" };
          }
        })
      );
      if (!cancelled) setPilotState({ key: inputKey, items: scored });
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, tab, backendReachable, stationInputs, inputKey]);

  const jsonPayload = jsonTab === "live" ? liveData : mapData;
  const jsonString = JSON.stringify(jsonPayload, null, 2) || "null";

  const handleCopy = () => {
    navigator.clipboard?.writeText(jsonString);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `baramati-air-${jsonTab}-telemetry.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pilotResults = pilotState.key === inputKey ? pilotState.items : [];

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="nerd-sheet-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0"
            style={{ backgroundColor: "var(--backdrop)" }}
          />

          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 28 }}
            className="neutral-panel relative z-10 flex max-h-[86dvh] w-full max-w-2xl flex-col gap-4 overflow-hidden rounded-t-[28px] p-5 md:rounded-[28px] md:p-6"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id="nerd-sheet-title" className="font-display text-2xl lowercase text-text">
                nerd stuff
              </h3>
              <button
                type="button"
                onClick={onClose}
                className="pill-icon-btn"
                style={{ backgroundColor: "var(--control-bg)" }}
                aria-label="close nerd stuff"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="no-scrollbar flex gap-2 overflow-x-auto">
              {[
                { key: "pilot", label: "ml pilot" },
                { key: "json", label: "raw json" },
                { key: "about", label: "data notes" },
              ].map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`pill-btn px-4 text-sm ${tab === item.key ? "pill-btn-accent" : ""}`}
                  style={tab === item.key ? undefined : { backgroundColor: "var(--control-bg)" }}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto pr-1">
              {tab === "pilot" && (
                <div className="flex flex-col gap-3">
                  <div
                    className="rounded-2xl p-4 text-xs font-medium leading-relaxed text-text"
                    style={{ backgroundColor: "var(--control-bg)" }}
                  >
                    <strong className="font-extrabold uppercase tracking-wide">shadow mode</strong>
                    <p className="mt-1 text-muted">
                      Experimental screening only (CPCB-trained pilot models). Does not create
                      alerts or change production anomaly status. LSTM requires 24 consecutive
                      hourly observations per station.
                    </p>
                  </div>

                  {!backendReachable ? (
                    <p className="py-4 text-sm font-semibold text-muted">
                      {backendConfigured
                        ? "Backend is unreachable — shadow-mode pilot scoring is offline."
                        : "Direct Open-Meteo mode — no backend connected, so shadow-mode pilot scoring is paused."}
                    </p>
                  ) : pilotResults.length === 0 ? (
                    <p className="py-4 text-sm font-semibold text-muted">scoring stations…</p>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {pilotResults.map((st) => {
                        const svm = st.result?.one_class_svm;
                        const lstm = st.result?.lstm_autoencoder;
                        return (
                          <div
                            key={st.name}
                            className="rounded-2xl p-3.5 text-xs text-text"
                            style={{ backgroundColor: "var(--control-bg)" }}
                          >
                            <div className="font-extrabold lowercase">{st.name}</div>
                            {st.missing.length > 0 ? (
                              <div className="mt-1 text-muted">
                                missing: {st.missing.join(", ")}
                              </div>
                            ) : st.error ? (
                              <div className="mt-1 text-muted">unavailable: {st.error}</div>
                            ) : (
                              <>
                                <div className="mt-1 font-bold">
                                  {svm?.flagged ? "screening signal" : "not flagged"}
                                </div>
                                <div className="mt-0.5 text-muted">
                                  svm score:{" "}
                                  {Number.isFinite(Number(svm?.decision_score))
                                    ? Number(svm.decision_score).toFixed(4)
                                    : "n/a"}{" "}
                                  · threshold:{" "}
                                  {Number.isFinite(Number(svm?.threshold))
                                    ? Number(svm.threshold).toFixed(4)
                                    : "n/a"}
                                </div>
                                <div className="mt-0.5 text-muted">
                                  lstm:{" "}
                                  {lstm?.scored
                                    ? lstm.flagged
                                      ? "screening signal"
                                      : "not flagged"
                                    : "awaiting 24h window"}
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {tab === "json" && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setJsonTab("live")}
                        className={`pill-btn px-3.5 text-xs ${jsonTab === "live" ? "pill-btn-accent" : ""}`}
                        style={jsonTab === "live" ? undefined : { backgroundColor: "var(--control-bg)" }}
                      >
                        /api/live (baramati)
                      </button>
                      <button
                        type="button"
                        onClick={() => setJsonTab("map")}
                        className={`pill-btn px-3.5 text-xs ${jsonTab === "map" ? "pill-btn-accent" : ""}`}
                        style={jsonTab === "map" ? undefined : { backgroundColor: "var(--control-bg)" }}
                      >
                        /api/map-data (5 points)
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleDownload}
                        className="pill-btn px-3 text-xs"
                        style={{ backgroundColor: "var(--control-bg)" }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>export</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="pill-btn px-3 text-xs"
                        style={{ backgroundColor: "var(--control-bg)" }}
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{copied ? "copied" : "copy"}</span>
                      </button>
                    </div>
                  </div>
                  <pre
                    className="max-h-[46dvh] overflow-auto rounded-2xl p-4 font-mono text-[11px] leading-relaxed text-text"
                    style={{ backgroundColor: "var(--control-bg)" }}
                  >
                    {jsonString}
                  </pre>
                </div>
              )}

              {tab === "about" && (
                <div className="flex flex-col gap-3 text-sm leading-relaxed text-text">
                  <p>
                    <strong>source:</strong> Open-Meteo Air Quality API (CAMS atmospheric model on
                    a ~45 km grid) and Open-Meteo Forecast API for 10 m wind speed and direction
                    (direction wind comes FROM).
                  </p>
                  <p>
                    <strong>honesty note:</strong> These numbers are modelled estimates, not local
                    ground sensors. Five Baramati coordinates are shown for orientation only, with no
                    neighbourhood heatmaps or hotspot rankings.
                  </p>
                  <p>
                    <strong>illustrations:</strong> The 3D blob, wind particles, and pollutant
                    shapes are visual illustrations of the numbers.
                  </p>
                  <p>
                    <strong>health advice:</strong> Plain-language US EPA AirNow guidance for US
                    AQI categories.
                  </p>
                  <p>
                    <strong>backend status:</strong>{" "}
                    {backendReachable
                      ? "reachable (live backend + optional shadow-mode ML pilot)."
                      : backendConfigured
                        ? "unreachable (reading directly from Open-Meteo fallback)."
                        : "direct Open-Meteo mode (no backend configured on this deployment)."}
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
