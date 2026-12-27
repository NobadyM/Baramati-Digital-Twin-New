import { lazy, Suspense, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { X } from "lucide-react";
import { POLLUTANTS, formatPollutantValue } from "../lib/pollutants";
import { formatClockOnly, needsBandRim, resolveCssToken } from "../lib/aqi";

const PollutantShapesScene = lazy(() => import("./PollutantShapesScene"));

export default function PollutantsScreen({
  pollutants = {},
  timelineSlots = [],
  nowIndex = 0,
  theme,
  resolvedTheme = "light",
  reducedMotion = false,
  active = false,
}) {
  const [selectedKey, setSelectedKey] = useState(null);
  const hasRim = needsBandRim(theme, resolvedTheme);

  const selectedPollutant = useMemo(
    () => POLLUTANTS.find((p) => p.key === selectedKey) || null,
    [selectedKey]
  );

  const chartColors = useMemo(() => {
    void resolvedTheme;
    return {
      band: resolveCssToken(theme?.colorVar || "--aqi-unavailable"),
      text: resolveCssToken("--text"),
      muted: resolveCssToken("--muted"),
      surface: resolveCssToken("--surface"),
      bg: resolveCssToken("--bg"),
    };
  }, [theme?.colorVar, resolvedTheme]);

  const trendData = useMemo(() => {
    if (!selectedPollutant || !timelineSlots.length) return [];
    return timelineSlots
      .filter((_, idx) => idx % 2 === 0 || idx === nowIndex)
      .map((slot) => ({
        time: slot.iso,
        label: formatClockOnly(slot.iso),
        value: formatPollutantValue(selectedPollutant.key, slot.pollutants?.[selectedPollutant.key]),
        isForecast: slot.isForecast,
        isNow: slot.index === nowIndex,
      }));
  }, [selectedPollutant, timelineSlots, nowIndex]);

  const currentVal = selectedPollutant
    ? formatPollutantValue(selectedPollutant.key, pollutants?.[selectedPollutant.key])
    : null;

  const ratioLabel =
    selectedPollutant && currentVal !== null
      ? `${(currentVal / selectedPollutant.reference).toFixed(1)}× reference (${selectedPollutant.reference} ${selectedPollutant.unit})`
      : selectedPollutant
        ? `reference ${selectedPollutant.reference} ${selectedPollutant.unit}`
        : "";

  const nowLabel = timelineSlots[nowIndex] ? formatClockOnly(timelineSlots[nowIndex].iso) : null;

  return (
    <section
      id="screen-shapes"
      className="snap-screen px-4 pt-28 pb-24 md:px-12 md:pt-24 md:pb-24"
      aria-label="what's in it"
    >
      <div className="mx-auto flex h-full w-full max-w-6xl min-w-0 flex-col gap-3">
        <div>
          <h2 className="headline-lg lowercase">what&apos;s in it</h2>
          <p className="mt-1 text-xs font-medium lowercase text-muted md:text-sm">
            six shapes sized against each pollutant&apos;s reference level · tap one to flip
          </p>
        </div>

        {/* Interactive 3D shapes stage inside a neutral panel */}
        <div className="neutral-panel relative flex-1 min-h-[190px] w-full overflow-hidden rounded-[28px]">
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center">
                <span className="text-sm font-semibold lowercase text-muted">loading shapes…</span>
              </div>
            }
          >
            <PollutantShapesScene
              pollutants={pollutants}
              selectedKey={selectedKey}
              onSelect={setSelectedKey}
              theme={theme}
              resolvedTheme={resolvedTheme}
              reducedMotion={reducedMotion}
              active={active}
            />
          </Suspense>

          {/* Flipped detail card overlay — neutral surface + exact band pill + theme-aware chart */}
          <AnimatePresence>
            {selectedPollutant && (
              <motion.div
                key={selectedPollutant.key}
                initial={{ rotateY: reducedMotion ? 0 : 90, opacity: 0, scale: 0.96 }}
                animate={{ rotateY: 0, opacity: 1, scale: 1 }}
                exit={{ rotateY: reducedMotion ? 0 : -90, opacity: 0, scale: 0.96 }}
                transition={{ type: "spring", stiffness: 260, damping: 24 }}
                className="neutral-panel absolute inset-2 z-20 flex flex-col justify-between overflow-y-auto rounded-[22px] p-4 md:inset-4 md:p-6"
                style={{ border: "1px solid var(--hairline)" }}
                role="region"
                aria-label={`${selectedPollutant.label} details and 5-day trend`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold lowercase text-muted">
                      {selectedPollutant.fullName} · {ratioLabel}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2.5">
                      <span className="font-display text-4xl leading-none tabular-nums text-text md:text-5xl">
                        {currentVal === null ? "—" : currentVal}
                      </span>
                      <span className="text-sm font-bold text-muted">{selectedPollutant.unit}</span>
                      <span
                        className="band-pill text-xs lowercase"
                        style={{
                          backgroundColor: theme.bg,
                          color: theme.ink,
                          border: hasRim ? "2px solid var(--text)" : "2px solid transparent",
                        }}
                      >
                        {theme.label}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedKey(null)}
                    className="pill-icon-btn shrink-0"
                    style={{ backgroundColor: "var(--control-bg)" }}
                    aria-label={`close ${selectedPollutant.label} details`}
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <p className="mt-2 max-w-xl text-sm font-medium leading-snug text-text">
                  {selectedPollutant.meaning}
                </p>

                <div className="mt-3 min-h-[115px] flex-1">
                  <div className="mb-1 flex items-center justify-between text-[11px] font-bold lowercase text-muted">
                    <span>5-day trend (past 48 h → next 72 h forecast)</span>
                    <span>modelled</span>
                  </div>
                  {trendData.length > 1 ? (
                    <ResponsiveContainer width="100%" height={115}>
                      <LineChart data={trendData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                        <XAxis
                          dataKey="label"
                          tick={{ fill: chartColors.muted, fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          interval="preserveStartEnd"
                        />
                        <YAxis
                          tick={{ fill: chartColors.muted, fontSize: 10 }}
                          axisLine={false}
                          tickLine={false}
                          width={44}
                        />
                        {nowLabel && (
                          <ReferenceLine
                            x={nowLabel}
                            stroke={chartColors.text}
                            strokeDasharray="3 3"
                            strokeOpacity={0.5}
                          />
                        )}
                        <ReferenceLine
                          y={selectedPollutant.reference}
                          stroke={chartColors.muted}
                          strokeDasharray="2 4"
                          strokeOpacity={0.45}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: chartColors.text,
                            color: chartColors.surface,
                            border: "none",
                            borderRadius: "14px",
                            boxShadow: "none",
                            fontSize: "12px",
                            fontWeight: 700,
                          }}
                          formatter={(v, _, entry) => [
                            `${v ?? "—"} ${selectedPollutant.unit}${entry?.payload?.isForecast ? " (forecast)" : ""}`,
                            selectedPollutant.label,
                          ]}
                        />
                        {hasRim && (
                          <Line
                            type="monotone"
                            dataKey="value"
                            stroke={chartColors.text}
                            strokeWidth={7}
                            dot={false}
                            isAnimationActive={false}
                            legendType="none"
                          />
                        )}
                        <Line
                          type="monotone"
                          dataKey="value"
                          stroke={chartColors.band}
                          strokeWidth={3.5}
                          dot={false}
                          isAnimationActive={!reducedMotion}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="py-6 text-xs font-medium text-muted">5-day trend unavailable right now.</p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Keyboard-accessible pollutant pills */}
        <div
          className="grid grid-cols-3 gap-2 md:grid-cols-6"
          role="group"
          aria-label="select a pollutant to inspect"
        >
          {POLLUTANTS.map((p) => {
            const v = formatPollutantValue(p.key, pollutants?.[p.key]);
            const isSel = selectedKey === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => setSelectedKey(isSel ? null : p.key)}
                className={`pill-btn flex-col gap-0.5 py-2 px-2 text-xs ${isSel ? "pill-btn-accent" : ""}`}
                aria-pressed={isSel}
              >
                <span className="font-display lowercase leading-none">{p.label}</span>
                <span className="text-[11px] font-semibold opacity-75 tabular-nums leading-none">
                  {v === null ? "—" : v}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
