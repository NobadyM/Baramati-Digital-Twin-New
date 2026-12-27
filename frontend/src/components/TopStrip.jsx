import { useEffect, useState } from "react";
import { Pause, Play, Share2, Terminal } from "lucide-react";
import { formatClockOnly, normalizeFreshness } from "../lib/aqi";
import ThemeSwitcher from "./ThemeSwitcher";

function formatLiveIstClock(date) {
  return date
    .toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    })
    .toLowerCase();
}

export default function TopStrip({
  freshnessStatus,
  dataTime,
  isForecast,
  isScrubbed = false,
  paused,
  onTogglePause,
  onOpenNerd,
  onOpenShare,
  onJumpTo,
  activeSection,
  themePreference,
  onChangeTheme,
  isOverride = false,
}) {
  const [liveClock, setLiveClock] = useState(() => formatLiveIstClock(new Date()));

  useEffect(() => {
    const id = setInterval(() => {
      setLiveClock(formatLiveIstClock(new Date()));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const rawStatus = String(freshnessStatus || "").toLowerCase();
  const statusLabel = isOverride
    ? "preview"
    : isForecast
      ? "forecast"
      : rawStatus === "history"
        ? "history"
        : normalizeFreshness(freshnessStatus);

  const showLiveClock = !isOverride && !isForecast && !isScrubbed && rawStatus !== "history";
  const displayClock = showLiveClock ? liveClock : formatClockOnly(dataTime);

  return (
    <header className="fixed top-0 left-0 right-0 z-40 px-3 pt-3 md:px-6 md:pt-4 pointer-events-none">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
        {/* Left: place + status + live IST clock (or selected data hour when scrubbed) */}
        <button
          type="button"
          onClick={() => onJumpTo?.("screen-vibe")}
          className="pill-btn pointer-events-auto shrink-0 px-3.5 text-xs sm:text-sm md:px-4"
          aria-label={`baramati air, ${statusLabel}, ${displayClock}`}
          title={
            showLiveClock && dataTime
              ? `Live IST time · latest model step: ${formatClockOnly(dataTime)}`
              : `Selected data time: ${displayClock}`
          }
        >
          <span className="font-display lowercase tracking-tight">baramati</span>
          <span className="text-muted" aria-hidden="true">·</span>
          <span className="font-semibold lowercase whitespace-nowrap">{statusLabel}</span>
          {displayClock && !isOverride && (
            <>
              <span className="hidden sm:inline text-muted" aria-hidden="true">·</span>
              <span className="hidden sm:inline font-medium text-muted tabular-nums whitespace-nowrap">
                {displayClock}
              </span>
            </>
          )}
        </button>

        {/* Center section pills on desktop */}
        <nav
          aria-label="screens"
          className="hidden lg:flex items-center gap-1 shrink-0 pointer-events-auto"
        >
          {[
            { id: "screen-vibe", label: "vibe check" },
            { id: "screen-map", label: "the map" },
            { id: "screen-shapes", label: "what's in it" },
            { id: "screen-receipts", label: "the receipts" },
            { id: "screen-sim", label: "play with it" },
          ].map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onJumpTo?.(item.id)}
                className={`pill-btn px-3 text-xs xl:px-3.5 xl:text-sm ${isActive ? "pill-btn-accent" : ""}`}
                aria-current={isActive ? "page" : undefined}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: theme switcher, pause, nerd stuff, share */}
        <div className="flex items-center gap-1.5 shrink-0 pointer-events-auto">
          <div className="hidden md:block">
            <ThemeSwitcher preference={themePreference} onChange={onChangeTheme} compact />
          </div>

          <button
            type="button"
            onClick={onTogglePause}
            className="pill-icon-btn"
            aria-label={paused ? "resume motion" : "pause motion"}
            aria-pressed={paused}
            title={paused ? "resume motion" : "pause motion"}
          >
            {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenNerd}
            className="pill-btn hidden xl:inline-flex text-sm px-3.5"
            aria-label="open nerd stuff"
          >
            <Terminal className="w-4 h-4" />
            <span>nerd stuff</span>
          </button>

          <button
            type="button"
            onClick={onOpenNerd}
            className="pill-icon-btn xl:hidden"
            aria-label="open nerd stuff"
            title="nerd stuff"
          >
            <Terminal className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onOpenShare}
            className="pill-icon-btn"
            aria-label="share air quality story image"
            title="share"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Compact mobile theme switcher row tucked cleanly on top-right below main row */}
      <div className="mt-2 flex justify-end md:hidden pointer-events-none">
        <div className="pointer-events-auto">
          <ThemeSwitcher preference={themePreference} onChange={onChangeTheme} compact />
        </div>
      </div>
    </header>
  );
}
