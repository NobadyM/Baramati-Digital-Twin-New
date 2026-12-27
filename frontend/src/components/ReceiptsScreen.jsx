import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceArea,
  ReferenceLine,
  CartesianGrid,
} from "recharts";
import { Download, RefreshCw } from "lucide-react";
import ReceiptCard from "./ReceiptCard";
import {
  BLOCK_LABELS,
  RECEIPTS_LIMITS,
  buildDailySeries,
  buildDriversData,
  buildLimitsTakeaway,
  buildReceiptsCsv,
  buildTimeOfDayHeatmap,
  buildWhatsNextData,
  findNearestRowIndex,
  formatIstDateTime,
} from "../lib/receipts";
import { getAqiTheme, needsBandRim, resolveCssToken } from "../lib/aqi";

const ReceiptsHeatmap3D = lazy(() => import("./ReceiptsHeatmap3D"));

const EPA_BAND_RANGES = [
  { y1: 0, y2: 50, varName: "--aqi-good" },
  { y1: 50, y2: 100, varName: "--aqi-moderate" },
  { y1: 100, y2: 150, varName: "--aqi-sensitive" },
  { y1: 150, y2: 200, varName: "--aqi-unhealthy" },
  { y1: 200, y2: 300, varName: "--aqi-very-unhealthy" },
  { y1: 300, y2: 500, varName: "--aqi-hazardous" },
];

function readReceiptTokens() {
  return {
    text: resolveCssToken("--text"),
    muted: resolveCssToken("--muted"),
    surface: resolveCssToken("--surface"),
    bg: resolveCssToken("--bg"),
    accent: resolveCssToken("--accent"),
    onAccent: resolveCssToken("--on-accent"),
    hairline: resolveCssToken("--hairline"),
    good: resolveCssToken("--aqi-good"),
    moderate: resolveCssToken("--aqi-moderate"),
    sensitive: resolveCssToken("--aqi-sensitive"),
    unhealthy: resolveCssToken("--aqi-unhealthy"),
    veryUnhealthy: resolveCssToken("--aqi-very-unhealthy"),
    hazardous: resolveCssToken("--aqi-hazardous"),
    unavailable: resolveCssToken("--aqi-unavailable"),
  };
}

export default function ReceiptsScreen({
  receipts,
  loading = false,
  error = null,
  onRetry,
  selectedTimeIso = null,
  onSelectTimeIso,
  resolvedTheme = "light",
  reducedMotion = false,
  active = false,
}) {
  const [views, setViews] = useState({
    next: "chart",
    drivers: "chart",
    heatmap: "chart",
    calendar: "chart",
    limits: "chart",
  });
  const [heatmapMode, setHeatmapMode] = useState("flat"); // "flat" | "3d"
  const [limitMode, setLimitMode] = useState("who"); // "who" | "india"
  const [limitsRange, setLimitsRange] = useState(30); // 14 | 30 | 90
  const isDraggingLineRef = useRef(false);

  const toggleView = (key, nextMode) =>
    setViews((prev) => ({ ...prev, [key]: nextMode }));

  const rows = useMemo(() => receipts?.rows || [], [receipts?.rows]);
  const nowIndex = receipts?.nowIndex ?? 0;

  const selectedRowIndex = useMemo(() => {
    if (!rows.length) return -1;
    if (!selectedTimeIso) return nowIndex;
    const idx = findNearestRowIndex(rows, selectedTimeIso);
    return idx >= 0 ? idx : nowIndex;
  }, [rows, selectedTimeIso, nowIndex]);

  const selectedRow = selectedRowIndex >= 0 ? rows[selectedRowIndex] : null;
  const selectedDateKey = selectedRow?.dateKey || null;

  const [tokens, setTokens] = useState(readReceiptTokens);

  // Sync resolved CSS tokens AFTER <html data-theme> commits so charts never show stale mode colours.
  useEffect(() => {
    const refresh = () => setTokens(readReceiptTokens());
    const frame = requestAnimationFrame(refresh);
    const mo = new MutationObserver(refresh);
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => {
      cancelAnimationFrame(frame);
      mo.disconnect();
    };
  }, [resolvedTheme]);

  const bandColorLookup = useMemo(
    () => ({
      "--aqi-good": tokens.good,
      "--aqi-moderate": tokens.moderate,
      "--aqi-sensitive": tokens.sensitive,
      "--aqi-unhealthy": tokens.unhealthy,
      "--aqi-very-unhealthy": tokens.veryUnhealthy,
      "--aqi-hazardous": tokens.hazardous,
      "--aqi-unavailable": tokens.unavailable,
    }),
    [tokens]
  );

  const whatsNext = useMemo(() => buildWhatsNextData(rows, nowIndex), [rows, nowIndex]);
  const drivers = useMemo(() => buildDriversData(selectedRow), [selectedRow]);
  const heatmap = useMemo(() => buildTimeOfDayHeatmap(rows, nowIndex), [rows, nowIndex]);
  const daily = useMemo(() => buildDailySeries(rows, nowIndex), [rows, nowIndex]);

  const limitsDays = useMemo(
    () => daily.days90.slice(-limitsRange),
    [daily.days90, limitsRange]
  );
  const limitsTakeaway = useMemo(
    () => buildLimitsTakeaway(limitsDays, limitMode),
    [limitsDays, limitMode]
  );
  const activeLimit = RECEIPTS_LIMITS[limitMode];

  const selectedHeatmapCellId = useMemo(() => {
    if (!selectedRow) return null;
    const blockIdx = Math.floor(selectedRow.hour / 3);
    return `${selectedRow.dateKey}_${blockIdx}`;
  }, [selectedRow]);

  const selectedPointLabel = useMemo(() => {
    if (!selectedRow) return null;
    const match = whatsNext.points.find((p) => p.iso === selectedRow.iso);
    return match?.label || null;
  }, [selectedRow, whatsNext.points]);

  const handleDownloadCsv = () => {
    if (!rows.length) return;
    const csv = buildReceiptsCsv(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "baramati-central-receipts-hourly.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const pickLineEvent = (state) => {
    const idx = state?.activeTooltipIndex;
    if (typeof idx !== "number") return;
    const pt = whatsNext.points[idx];
    if (pt?.iso) onSelectTimeIso?.(pt.iso);
  };

  const tooltipStyle = {
    backgroundColor: tokens.text,
    color: tokens.surface,
    border: "none",
    borderRadius: "14px",
    boxShadow: "none",
    fontSize: "12px",
    fontWeight: 700,
  };

  const flatHeatmapGrid = (
    <div className="overflow-x-auto no-scrollbar pb-1">
      <div className="min-w-[300px]">
        {/* 8 three-hour block headers */}
        <div className="mb-1.5 grid grid-cols-[54px_repeat(8,minmax(0,1fr))] gap-1 text-[10px] font-bold lowercase text-muted">
          <span aria-hidden="true" />
          {BLOCK_LABELS.map((bl) => (
            <span key={bl} className="text-center truncate">
              {bl}
            </span>
          ))}
        </div>

        <div className="flex flex-col gap-1">
          {heatmap.days.map((day) => {
            const rowCells = heatmap.cells.filter((c) => c.dateKey === day.key);
            return (
              <div
                key={day.key}
                className="grid grid-cols-[54px_repeat(8,minmax(0,1fr))] items-center gap-1"
              >
                <span className="truncate text-[10px] font-bold lowercase text-muted">
                  {day.label}
                </span>
                {rowCells.map((cell) => {
                  const isMissing = cell.value === null;
                  const ratio = isMissing
                    ? 0
                    : Math.min(1, Math.max(0, cell.value / Math.max(1, heatmap.maxPm25)));
                  const isSel = cell.id === selectedHeatmapCellId;
                  return (
                    <button
                      key={cell.id}
                      type="button"
                      onClick={() => onSelectTimeIso?.(cell.iso)}
                      aria-label={`${cell.dayLabel}, ${cell.blockLabel} IST, PM2.5 ${isMissing ? "no data" : `${cell.value} µg/m³`}`}
                      title={`${cell.dayLabel} ${cell.blockLabel} IST · ${isMissing ? "no data" : `${cell.value} µg/m³`}`}
                      className="h-6 w-full rounded-md border-0 cursor-pointer transition-transform active:scale-95"
                      style={{
                        backgroundColor: isMissing
                          ? "var(--control-bg)"
                          : `color-mix(in srgb, var(--accent) ${Math.round(14 + ratio * 86)}%, var(--surface))`,
                        outline: isSel ? "2px solid var(--text)" : "none",
                        outlineOffset: "1px",
                        backgroundImage: isMissing
                          ? "repeating-linear-gradient(45deg, transparent 0 4px, var(--hairline) 4px 5px)"
                          : undefined,
                      }}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Single-colour scale legend */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold lowercase text-muted">
          <span>low (0 µg/m³)</span>
          <div
            className="h-2.5 flex-1 max-w-[180px] rounded-full"
            style={{
              background:
                "linear-gradient(90deg, color-mix(in srgb, var(--accent) 14%, var(--surface)), var(--accent))",
            }}
            aria-hidden="true"
          />
          <span>peak ({Math.round(heatmap.maxPm25)} µg/m³)</span>
        </div>
      </div>
    </div>
  );

  return (
    <section
      id="screen-receipts"
      className="receipts-screen px-4 pt-28 pb-32 md:px-12 md:pt-24 md:pb-32"
      aria-label="the receipts"
    >
      <div className="mx-auto flex w-full max-w-6xl min-w-0 flex-col gap-5">
        {/* Section header + CSV download */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h2 className="headline-lg lowercase">the receipts</h2>
            <p className="mt-1 text-xs font-medium lowercase text-muted md:text-sm">
              baramati central · modelled cams estimates via open-meteo (~45 km grid) · cached 1 h
            </p>
            {selectedRow && (
              <p className="mt-1 text-xs font-bold lowercase text-text">
                selected hour: {formatIstDateTime(selectedRow.iso)} IST
                {selectedRow.us_aqi !== null ? ` · US AQI ${selectedRow.us_aqi}` : " · no data"}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                disabled={loading}
                className="pill-btn px-3.5 text-xs md:text-sm"
                aria-label="refresh receipts data"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
                <span>{loading ? "loading…" : "refresh"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={!rows.length}
              className="pill-btn pill-btn-accent px-4 text-xs md:text-sm"
            >
              <Download className="h-4 w-4" />
              <span>download csv</span>
            </button>
          </div>
        </div>

        {/* Loading, Error, or Empty state (never sample data) */}
        {loading && !rows.length ? (
          <div className="neutral-panel flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-[28px] p-8 text-center">
            <div
              className="h-10 w-10 rounded-full animate-pulse"
              style={{ backgroundColor: "var(--accent)" }}
              aria-hidden="true"
            />
            <p className="text-sm font-bold lowercase text-text">
              loading 92 days + 3-day forecast for baramati central…
            </p>
          </div>
        ) : error && !rows.length ? (
          <div className="neutral-panel flex min-h-[220px] flex-col items-center justify-center gap-3 rounded-[28px] p-8 text-center">
            <p className="font-display text-xl lowercase text-text">receipts unavailable</p>
            <p className="max-w-md text-sm font-medium text-muted">
              Could not load the 90-day series ({error}). No sample data is being substituted.
            </p>
            {onRetry && (
              <button type="button" onClick={onRetry} className="pill-btn pill-btn-accent px-4 text-sm">
                try again
              </button>
            )}
          </div>
        ) : !rows.length ? (
          <div className="neutral-panel flex min-h-[200px] flex-col items-center justify-center rounded-[28px] p-8 text-center">
            <p className="text-sm font-semibold lowercase text-muted">
              no hourly records returned for baramati central.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {/* 1. "what's next" */}
            <ReceiptCard
              id="receipt-whats-next"
              title="what's next"
              subtitle="past 48 h solid · next 72 h dashed · drag or tap to move selected time"
              takeaway={whatsNext.takeaway}
              viewMode={views.next}
              onToggleView={(m) => toggleView("next", m)}
              footnote="Faint background bands show US EPA AQI zones (0–50, 51–100, 101–150, 151–200, 201–300, 301+). Missing hours are left as gaps."
              tableContent={
                <div className="max-h-[280px] overflow-auto rounded-2xl" style={{ backgroundColor: "var(--control-bg)" }}>
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="sticky top-0 text-[11px] lowercase text-muted" style={{ backgroundColor: "var(--surface)" }}>
                      <tr>
                        <th className="px-3 py-2">time (ist)</th>
                        <th className="px-3 py-2">us aqi</th>
                        <th className="px-3 py-2">type</th>
                      </tr>
                    </thead>
                    <tbody>
                      {whatsNext.points.map((pt) => (
                        <tr
                          key={pt.iso}
                          className="cursor-pointer border-t"
                          style={{
                            borderColor: "var(--hairline)",
                            backgroundColor: pt.iso === selectedRow?.iso ? "var(--control-hover)" : undefined,
                          }}
                          onClick={() => onSelectTimeIso?.(pt.iso)}
                        >
                          <td className="px-3 py-1.5">{formatIstDateTime(pt.iso)}</td>
                          <td className="px-3 py-1.5 font-bold">{pt.us_aqi ?? "no data"}</td>
                          <td className="px-3 py-1.5 lowercase text-muted">
                            {pt.isNow ? "now" : pt.isForecast ? "forecast" : "past"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              }
            >
              <div className="h-[240px] w-full sm:h-[280px] select-none touch-pan-y">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={whatsNext.points}
                    margin={{ top: 10, right: 12, left: -20, bottom: 0 }}
                    onMouseDown={(s) => {
                      isDraggingLineRef.current = true;
                      pickLineEvent(s);
                    }}
                    onMouseMove={(s) => {
                      if (isDraggingLineRef.current) pickLineEvent(s);
                    }}
                    onMouseUp={() => {
                      isDraggingLineRef.current = false;
                    }}
                    onMouseLeave={() => {
                      isDraggingLineRef.current = false;
                    }}
                    onClick={pickLineEvent}
                  >
                    {EPA_BAND_RANGES.filter((b) => b.y1 < whatsNext.maxAqi).map((b) => (
                      <ReferenceArea
                        key={b.varName}
                        y1={b.y1}
                        y2={Math.min(b.y2, whatsNext.maxAqi)}
                        fill={bandColorLookup[b.varName]}
                        fillOpacity={resolvedTheme === "dark" ? 0.14 : 0.12}
                        ifOverflow="hidden"
                      />
                    ))}
                    <XAxis
                      dataKey="label"
                      tick={{ fill: tokens.muted, fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={34}
                    />
                    <YAxis
                      domain={[0, whatsNext.maxAqi]}
                      tick={{ fill: tokens.muted, fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      width={42}
                    />
                    {whatsNext.nowLabel && (
                      <ReferenceLine
                        x={whatsNext.nowLabel}
                        stroke={tokens.text}
                        strokeWidth={1.5}
                        strokeOpacity={0.55}
                      />
                    )}
                    {selectedPointLabel && (
                      <ReferenceLine
                        x={selectedPointLabel}
                        stroke={tokens.accent}
                        strokeWidth={2}
                      />
                    )}
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val, name) => [
                        val === null || val === undefined ? "no data" : `${Math.round(val)} US AQI`,
                        name === "forecastAqi" ? "forecast" : "past",
                      ]}
                      labelFormatter={(_, payload) => {
                        const row = payload?.[0]?.payload;
                        return row ? `${formatIstDateTime(row.iso)} IST${row.isForecast ? " · forecast" : ""}` : "";
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="pastAqi"
                      stroke={tokens.text}
                      strokeWidth={3}
                      dot={false}
                      connectNulls={false}
                      isAnimationActive={!reducedMotion}
                    />
                    <Line
                      type="monotone"
                      dataKey="forecastAqi"
                      stroke={tokens.text}
                      strokeWidth={3}
                      strokeDasharray="6 5"
                      dot={false}
                      connectNulls={false}
                      isAnimationActive={!reducedMotion}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </ReceiptCard>

            {/* 2. "what's driving it" */}
            <ReceiptCard
              id="receipt-drivers"
              title="what's driving it"
              subtitle={`pollutant us aqi sub-indices · ${selectedRow ? `${formatIstDateTime(selectedRow.iso)} ist` : "no hour selected"}`}
              takeaway={drivers.takeaway}
              viewMode={views.drivers}
              onToggleView={(m) => toggleView("drivers", m)}
              controls={
                drivers.topDriver && (
                  <span
                    className="band-pill min-h-[40px] px-3 text-xs lowercase"
                    style={{
                      backgroundColor: drivers.topDriver.band.bg,
                      color: drivers.topDriver.band.ink,
                      border: needsBandRim(drivers.topDriver.band, resolvedTheme)
                        ? "2px solid var(--text)"
                        : "2px solid transparent",
                    }}
                  >
                    top: {drivers.topDriver.label} · {Math.round(drivers.topDriver.value)}
                  </span>
                )
              }
              footnote="Bars use exact US EPA band colours because every bar is a pollutant AQI sub-index (not a raw concentration)."
              tableContent={
                <div className="overflow-x-auto rounded-2xl" style={{ backgroundColor: "var(--control-bg)" }}>
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="text-[11px] lowercase text-muted" style={{ backgroundColor: "var(--surface)" }}>
                      <tr>
                        <th className="px-3 py-2">pollutant</th>
                        <th className="px-3 py-2">us aqi</th>
                        <th className="px-3 py-2">category</th>
                      </tr>
                    </thead>
                    <tbody>
                      {drivers.items.map((it) => (
                        <tr key={it.key} className="border-t" style={{ borderColor: "var(--hairline)" }}>
                          <td className="px-3 py-2 font-bold lowercase">{it.label}</td>
                          <td className="px-3 py-2">{it.value === null ? "no data" : Math.round(it.value)}</td>
                          <td className="px-3 py-2 lowercase text-muted">{it.category}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              }
            >
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={drivers.items}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 6, bottom: 0 }}
                  >
                    <CartesianGrid horizontal={false} stroke={tokens.hairline} strokeDasharray="3 3" />
                    <XAxis
                      type="number"
                      domain={[0, drivers.scaleMax]}
                      tick={{ fill: tokens.muted, fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      tick={{ fill: tokens.text, fontSize: 12, fontWeight: 700 }}
                      axisLine={false}
                      tickLine={false}
                      width={48}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val, _, entry) => [
                        val === null || val === undefined
                          ? "no data"
                          : `${Math.round(val)} US AQI (${entry?.payload?.category})`,
                        entry?.payload?.fullName || "pollutant",
                      ]}
                    />
                    <Bar
                      dataKey="value"
                      radius={[0, 10, 10, 0]}
                      barSize={24}
                      isAnimationActive={!reducedMotion}
                    >
                      {drivers.items.map((it) => {
                        const fill = bandColorLookup[it.band.colorVar] || tokens.unavailable;
                        const rim = needsBandRim(it.band, resolvedTheme);
                        return (
                          <Cell
                            key={it.key}
                            fill={fill}
                            stroke={rim ? tokens.text : "none"}
                            strokeWidth={rim ? 2 : 0}
                          />
                        );
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ReceiptCard>

            {/* 3. "worst time of day" */}
            <ReceiptCard
              id="receipt-heatmap"
              title="worst time of day"
              subtitle="pm2.5 (µg/m³) · 14 days × eight 3-hour blocks (ist) · single-colour ramp"
              takeaway={heatmap.takeaway}
              viewMode={views.heatmap}
              onToggleView={(m) => toggleView("heatmap", m)}
              controls={
                views.heatmap === "chart" && (
                  <div
                    role="group"
                    aria-label="heatmap dimension"
                    className="inline-flex rounded-full p-0.5"
                    style={{ backgroundColor: "var(--control-bg)" }}
                  >
                    {["flat", "3d"].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setHeatmapMode(m)}
                        aria-pressed={heatmapMode === m}
                        className="min-h-[36px] rounded-full border-0 px-3 text-xs font-bold lowercase cursor-pointer"
                        style={{
                          backgroundColor: heatmapMode === m ? "var(--accent)" : "transparent",
                          color: heatmapMode === m ? "var(--on-accent)" : "var(--muted)",
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )
              }
              footnote="Uses a single-colour blue ramp because PM2.5 is a raw concentration (µg/m³), not an AQI band."
              tableContent={
                <div className="max-h-[300px] overflow-auto rounded-2xl" style={{ backgroundColor: "var(--control-bg)" }}>
                  <table className="w-full text-left text-[11px] tabular-nums">
                    <thead className="sticky top-0 lowercase text-muted" style={{ backgroundColor: "var(--surface)" }}>
                      <tr>
                        <th className="px-2 py-2">day</th>
                        {BLOCK_LABELS.map((b) => (
                          <th key={b} className="px-2 py-2 text-right">{b}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {heatmap.days.map((d) => (
                        <tr key={d.key} className="border-t" style={{ borderColor: "var(--hairline)" }}>
                          <td className="px-2 py-1.5 font-bold whitespace-nowrap">{d.label}</td>
                          {BLOCK_LABELS.map((_, bIdx) => {
                            const c = heatmap.cells.find(
                              (x) => x.dateKey === d.key && x.blockIndex === bIdx
                            );
                            return (
                              <td
                                key={bIdx}
                                className="cursor-pointer px-2 py-1.5 text-right"
                                onClick={() => c && onSelectTimeIso?.(c.iso)}
                              >
                                {c?.value === null || c?.value === undefined ? "—" : c.value}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              }
            >
              {heatmapMode === "3d" && active ? (
                <Suspense fallback={flatHeatmapGrid}>
                  <ReceiptsHeatmap3D
                    cells={heatmap.cells}
                    maxPm25={heatmap.maxPm25}
                    selectedCellId={selectedHeatmapCellId}
                    onSelectCell={(cell) => onSelectTimeIso?.(cell.iso)}
                    resolvedTheme={resolvedTheme}
                    reducedMotion={reducedMotion}
                    fallback={flatHeatmapGrid}
                  />
                </Suspense>
              ) : (
                flatHeatmapGrid
              )}
            </ReceiptCard>

            {/* 4. "last 90 days" */}
            <ReceiptCard
              id="receipt-calendar"
              title="last 90 days"
              subtitle="daily average of hourly US AQI · tap any day to inspect"
              takeaway={daily.calendarTakeaway}
              viewMode={views.calendar}
              onToggleView={(m) => toggleView("calendar", m)}
              footnote="Each tile shows the daily average of hourly US AQI (modelled CAMS estimates). Missing days stay blank."
              tableContent={
                <div className="max-h-[280px] overflow-auto rounded-2xl" style={{ backgroundColor: "var(--control-bg)" }}>
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="sticky top-0 text-[11px] lowercase text-muted" style={{ backgroundColor: "var(--surface)" }}>
                      <tr>
                        <th className="px-3 py-2">date</th>
                        <th className="px-3 py-2">daily avg us aqi</th>
                        <th className="px-3 py-2">category</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...daily.days90].reverse().map((d) => (
                        <tr
                          key={d.dateKey}
                          className="cursor-pointer border-t"
                          style={{
                            borderColor: "var(--hairline)",
                            backgroundColor: d.dateKey === selectedDateKey ? "var(--control-hover)" : undefined,
                          }}
                          onClick={() => onSelectTimeIso?.(d.midIso)}
                        >
                          <td className="px-3 py-1.5 font-bold">{d.label}</td>
                          <td className="px-3 py-1.5">{d.avgAqi ?? "no data"}</td>
                          <td className="px-3 py-1.5 lowercase text-muted">{d.category}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              }
            >
              <div className="overflow-x-auto no-scrollbar pb-1">
                <div className="grid min-w-[300px] grid-cols-10 gap-1.5 sm:grid-cols-15 md:grid-cols-[repeat(18,minmax(0,1fr))]">
                  {daily.days90.map((d) => {
                    const isMissing = d.avgAqi === null;
                    const hasRim = !isMissing && needsBandRim(d.band, resolvedTheme);
                    const isSel = d.dateKey === selectedDateKey;
                    return (
                      <button
                        key={d.dateKey}
                        type="button"
                        onClick={() => onSelectTimeIso?.(d.midIso)}
                        aria-label={`${d.label}, daily average US AQI ${isMissing ? "no data" : `${d.avgAqi}, ${d.category}`}`}
                        title={`${d.label} · ${isMissing ? "no data" : `${d.avgAqi} US AQI (${d.category})`}`}
                        className="aspect-square w-full rounded-lg border-0 cursor-pointer transition-transform active:scale-95"
                        style={{
                          backgroundColor: isMissing ? "var(--control-bg)" : d.band.bg,
                          border: isSel
                            ? "3px solid var(--accent)"
                            : hasRim
                              ? "2px solid var(--text)"
                              : "2px solid transparent",
                          backgroundImage: isMissing
                            ? "repeating-linear-gradient(45deg, transparent 0 4px, var(--hairline) 4px 5px)"
                            : undefined,
                        }}
                      />
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap gap-2 text-[10px] font-bold lowercase text-muted">
                  {[
                    { label: "0–50 good", key: "good", val: 25 },
                    { label: "51–100 moderate", key: "moderate", val: 75 },
                    { label: "101–150 sensitive", key: "sensitive", val: 125 },
                    { label: "151–200 unhealthy", key: "unhealthy", val: 180 },
                    { label: "201–300 very unhealthy", key: "very-unhealthy", val: 250 },
                    { label: "301+ hazardous", key: "hazardous", val: 350 },
                  ].map((item) => {
                    const b = getAqiTheme(item.val);
                    const rim = needsBandRim(b, resolvedTheme);
                    return (
                      <span key={item.key} className="inline-flex items-center gap-1.5">
                        <span
                          className="h-3 w-3 rounded-sm"
                          style={{
                            backgroundColor: b.bg,
                            border: rim ? "2px solid var(--text)" : "none",
                          }}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            </ReceiptCard>

            {/* 5. "vs the limits" */}
            <ReceiptCard
              id="receipt-limits"
              title="vs the limits"
              subtitle={`daily average pm2.5 & pm10 (µg/m³) · ${activeLimit.label}`}
              takeaway={limitsTakeaway}
              viewMode={views.limits}
              onToggleView={(m) => toggleView("limits", m)}
              controls={
                <div className="flex flex-wrap items-center gap-1.5">
                  <div
                    role="group"
                    aria-label="guideline or standard"
                    className="inline-flex rounded-full p-0.5"
                    style={{ backgroundColor: "var(--control-bg)" }}
                  >
                    {["who", "india"].map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setLimitMode(k)}
                        aria-pressed={limitMode === k}
                        className="min-h-[36px] rounded-full border-0 px-2.5 text-xs font-bold lowercase cursor-pointer"
                        style={{
                          backgroundColor: limitMode === k ? "var(--accent)" : "transparent",
                          color: limitMode === k ? "var(--on-accent)" : "var(--muted)",
                        }}
                      >
                        {k === "who" ? "who 2021" : "india 24h"}
                      </button>
                    ))}
                  </div>
                  <div
                    role="group"
                    aria-label="day range"
                    className="inline-flex rounded-full p-0.5"
                    style={{ backgroundColor: "var(--control-bg)" }}
                  >
                    {[14, 30, 90].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setLimitsRange(r)}
                        aria-pressed={limitsRange === r}
                        className="min-h-[36px] rounded-full border-0 px-2.5 text-xs font-bold lowercase cursor-pointer"
                        style={{
                          backgroundColor: limitsRange === r ? "var(--accent)" : "transparent",
                          color: limitsRange === r ? "var(--on-accent)" : "var(--muted)",
                        }}
                      >
                        {r}d
                      </button>
                    ))}
                  </div>
                </div>
              }
              footnote={`${activeLimit.note} Modelled grid estimates — this is not a regulatory compliance assessment.`}
              tableContent={
                <div className="max-h-[280px] overflow-auto rounded-2xl" style={{ backgroundColor: "var(--control-bg)" }}>
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="sticky top-0 text-[11px] lowercase text-muted" style={{ backgroundColor: "var(--surface)" }}>
                      <tr>
                        <th className="px-3 py-2">date</th>
                        <th className="px-3 py-2">pm2.5 (µg/m³)</th>
                        <th className="px-3 py-2">pm10 (µg/m³)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...limitsDays].reverse().map((d) => (
                        <tr
                          key={d.dateKey}
                          className="cursor-pointer border-t"
                          style={{ borderColor: "var(--hairline)" }}
                          onClick={() => onSelectTimeIso?.(d.midIso)}
                        >
                          <td className="px-3 py-1.5 font-bold">{d.label}</td>
                          <td className="px-3 py-1.5">{d.pm25 ?? "no data"}</td>
                          <td className="px-3 py-1.5">{d.pm10 ?? "no data"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              }
            >
              <div className="h-[250px] w-full sm:h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={limitsDays}
                    margin={{ top: 10, right: 10, left: -18, bottom: 0 }}
                    onClick={(s) => {
                      const idx = s?.activeTooltipIndex;
                      if (typeof idx === "number" && limitsDays[idx]?.midIso) {
                        onSelectTimeIso?.(limitsDays[idx].midIso);
                      }
                    }}
                  >
                    <CartesianGrid vertical={false} stroke={tokens.hairline} strokeDasharray="3 3" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: tokens.muted, fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={26}
                    />
                    <YAxis
                      tick={{ fill: tokens.muted, fontSize: 10 }}
                      axisLine={false}
                      tickLine={false}
                      width={42}
                    />
                    <ReferenceLine
                      y={activeLimit.pm25}
                      stroke={tokens.accent}
                      strokeDasharray="5 4"
                      strokeWidth={2}
                      label={{
                        value: `PM2.5 ${activeLimit.pm25}`,
                        fill: tokens.accent,
                        fontSize: 10,
                        position: "insideTopRight",
                      }}
                    />
                    <ReferenceLine
                      y={activeLimit.pm10}
                      stroke={tokens.text}
                      strokeDasharray="3 4"
                      strokeWidth={1.5}
                      label={{
                        value: `PM10 ${activeLimit.pm10}`,
                        fill: tokens.text,
                        fontSize: 10,
                        position: "insideTopLeft",
                      }}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(val, name) => [
                        val === null || val === undefined ? "no data" : `${val} µg/m³`,
                        name === "pm25" ? "PM2.5" : "PM10",
                      ]}
                    />
                    <Bar
                      dataKey="pm25"
                      fill={tokens.accent}
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={!reducedMotion}
                    />
                    <Bar
                      dataKey="pm10"
                      fill={tokens.muted}
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={!reducedMotion}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-[11px] font-bold lowercase text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: "var(--accent)" }} aria-hidden="true" />
                  <span>pm2.5 (µg/m³)</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: "var(--muted)" }} aria-hidden="true" />
                  <span>pm10 (µg/m³)</span>
                </span>
              </div>
            </ReceiptCard>
          </div>
        )}
      </div>
    </section>
  );
}
