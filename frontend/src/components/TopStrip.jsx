import { Pause, Play, Share2, Terminal } from "lucide-react";
import { formatClockOnly, normalizeFreshness } from "../lib/aqi";
import ThemeSwitcher from "./ThemeSwitcher";

export default function TopStrip({
  freshnessStatus,
  dataTime,
  isForecast,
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
  const freshness = normalizeFreshness(freshnessStatus);
  const clock = formatClockOnly(dataTime);

  return (
    <header className="fixed top-0 left-0 right-0 z-40 px-3 pt-3 md:px-8 md:pt-4 pointer-events-none">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-1.5 md:gap-2">
        {/* Left: place + status + time */}
        <button
          type="button"
          onClick={() => onJumpTo?.("screen-vibe")}
          className="pill-btn pointer-events-auto min-w-0 px-3 text-xs sm:text-sm md:px-4 md:text-base"
          aria-label="baramati air, jump to top"
        >
          <span className="font-display lowercase tracking-tight">baramati</span>
          <span className="text-muted" aria-hidden="true">·</span>
          <span className="font-semibold lowercase truncate">
            {isOverride ? "preview" : isForecast ? "forecast" : freshness}
          </span>
          {dataTime && !isOverride && (
            <>
              <span className="hidden sm:inline text-muted" aria-hidden="true">·</span>
              <span className="hidden sm:inline font-medium text-muted">{clock}</span>
            </>
          )}
        </button>

        {/* Center section pills on desktop */}
        <nav
          aria-label="screens"
          className="hidden lg:flex items-center gap-1 pointer-events-auto"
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
                className={`pill-btn text-sm px-4 ${isActive ? "pill-btn-accent" : ""}`}
                aria-current={isActive ? "page" : undefined}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Right: theme switcher, pause, nerd stuff, share */}
        <div className="flex items-center gap-1.5 md:gap-2 pointer-events-auto">
          <div className="hidden md:block">
            <ThemeSwitcher preference={themePreference} onChange={onChangeTheme} />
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
            className="pill-btn hidden sm:inline-flex text-sm px-3.5"
            aria-label="open nerd stuff"
          >
            <Terminal className="w-4 h-4" />
            <span>nerd stuff</span>
          </button>

          <button
            type="button"
            onClick={onOpenNerd}
            className="pill-icon-btn sm:hidden"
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
