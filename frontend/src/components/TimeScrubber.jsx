import { Pause, Play, RotateCcw } from "lucide-react";
import { formatDataTime } from "../lib/aqi";

export default function TimeScrubber({
  slots = [],
  selectedIndex = 0,
  nowIndex = 0,
  onChangeIndex,
  playing = false,
  onTogglePlay,
  reducedMotion = false,
}) {
  const total = slots.length;
  const activeSlot = total ? slots[Math.min(selectedIndex, total - 1)] : null;
  const isNow = total > 0 && selectedIndex === nowIndex;
  const isForecast = Boolean(activeSlot?.isForecast && !isNow);
  const offsetHours = activeSlot ? selectedIndex - nowIndex : 0;

  const offsetLabel = isNow
    ? "now"
    : offsetHours > 0
      ? `+${offsetHours}h forecast`
      : `${offsetHours}h ago`;

  const nowPct = total > 1 ? Math.round((nowIndex / (total - 1)) * 100) : 50;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 px-3 pb-3 md:px-8 md:pb-5 pointer-events-none"
      role="region"
      aria-label="time scrubber"
    >
      <div className="neutral-panel pointer-events-auto mx-auto flex max-w-3xl items-center gap-2 rounded-full px-2.5 py-2 md:gap-3 md:px-3">
        {/* Play / Pause */}
        <button
          type="button"
          onClick={onTogglePlay}
          disabled={total <= 1 || reducedMotion}
          className={`pill-icon-btn shrink-0 ${playing ? "pill-icon-btn-accent" : ""}`}
          style={{
            backgroundColor: playing ? "var(--accent)" : "var(--control-bg)",
            color: playing ? "var(--on-accent)" : "var(--text)",
          }}
          aria-label={playing ? "pause timeline playback" : "play timeline playback"}
          aria-pressed={playing}
          title={
            reducedMotion
              ? "playback disabled with reduced motion"
              : playing
                ? "pause"
                : "play"
          }
        >
          {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
        </button>

        {/* Range + Labels */}
        <div className="flex min-w-0 flex-1 flex-col gap-1 px-1">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold lowercase leading-none md:text-xs">
            <span className="truncate text-text">
              {activeSlot ? formatDataTime(activeSlot.iso) : "no timeline"}
            </span>
            <span
              className="shrink-0 rounded-full px-2 py-0.5"
              style={
                isForecast
                  ? {
                      backgroundColor: "var(--accent)",
                      color: "var(--on-accent)",
                    }
                  : { color: "var(--muted)" }
              }
            >
              {offsetLabel}
            </span>
          </div>

          <div className="relative flex items-center">
            {total > 1 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 h-2 -translate-y-1/2 rounded-r-full"
                style={{
                  left: `${nowPct}%`,
                  right: 0,
                  background:
                    "repeating-linear-gradient(90deg, var(--text) 0 4px, transparent 4px 8px)",
                  opacity: 0.25,
                }}
              />
            )}
            <input
              type="range"
              min={0}
              max={Math.max(0, total - 1)}
              step={1}
              value={Math.min(selectedIndex, Math.max(0, total - 1))}
              disabled={total <= 1}
              onChange={(e) => onChangeIndex?.(Number(e.target.value))}
              aria-label={`scrub hour from past 48 hours to next 72 hours forecast. currently ${offsetLabel}`}
              className="chunky-range relative z-10"
              style={{ height: "10px" }}
            />
          </div>
        </div>

        {/* Snap back to Now */}
        {!isNow && total > 0 && (
          <button
            type="button"
            onClick={() => onChangeIndex?.(nowIndex)}
            className="pill-btn pill-btn-accent shrink-0 px-3 text-xs md:text-sm"
            aria-label="jump back to now"
            title="jump back to now"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">now</span>
          </button>
        )}
      </div>
    </div>
  );
}
