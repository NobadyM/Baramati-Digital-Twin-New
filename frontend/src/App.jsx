import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig } from "motion/react";

import {
  fetchDigitalTwinTelemetry,
  fetchTimelineTelemetry,
  fetchReceiptsTelemetry,
  checkBackendHealth,
  isBackendConfigured,
} from "./services/api";
import { applyBandVars, getAqiTheme, normalizeFreshness } from "./lib/aqi";
import { findNearestRowIndex } from "./lib/receipts";
import { useThemeMode } from "./lib/theme";
import { useActiveSection, usePrefersReducedMotion } from "./lib/webgl";
import TopStrip from "./components/TopStrip";
import VibeCheckScreen from "./components/VibeCheckScreen";
import MapScreen from "./components/MapScreen";
import PollutantsScreen from "./components/PollutantsScreen";
import ReceiptsScreen from "./components/ReceiptsScreen";
import SimulatorScreen from "./components/SimulatorScreen";
import TimeScrubber from "./components/TimeScrubber";
import ShareModal from "./components/ShareModal";
import NerdStuffSheet from "./components/NerdStuffSheet";
import ThemeLoadingScreen from "./components/ThemeLoadingScreen";

const SECTION_IDS = [
  "screen-vibe",
  "screen-map",
  "screen-shapes",
  "screen-receipts",
  "screen-sim",
];

// Dev-only ?aqi=180 or ?aqi=none override to preview any AQI band cleanly.
function readDevAqiOverride() {
  if (!import.meta.env.DEV || typeof window === "undefined") {
    return { active: false, value: null };
  }
  const params = new URLSearchParams(window.location.search);
  if (!params.has("aqi")) return { active: false, value: null };
  const raw = params.get("aqi");
  if (raw === null || raw === "" || raw === "none" || raw === "unavailable" || raw === "null") {
    return { active: true, value: null };
  }
  const num = Number(raw);
  if (Number.isFinite(num) && num >= 0) {
    return { active: true, value: Math.round(num) };
  }
  return { active: false, value: null };
}

export default function App() {
  const scrollRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();
  const { preference: themePreference, setPreference: setThemePreference, resolvedTheme } =
    useThemeMode();

  const devOverride = useMemo(() => readDevAqiOverride(), []);

  const [initialLoading, setInitialLoading] = useState(!devOverride.active);
  const [liveData, setLiveData] = useState(null);
  const [mapData, setMapData] = useState(null);
  const [backendReachable, setBackendReachable] = useState(null);
  const [isUnavailable, setIsUnavailable] = useState(false);
  const [apiError, setApiError] = useState(null);

  const [timelineSlots, setTimelineSlots] = useState([]);
  const [nowIndex, setNowIndex] = useState(0);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState(0);
  const [selectedTimeIso, setSelectedTimeIso] = useState(null);
  const [timelinePlaying, setTimelinePlaying] = useState(false);

  // Separate 1-hour-cached receipts state (NOT part of the 60 s live poll)
  const [receiptsData, setReceiptsData] = useState(null);
  const [receiptsLoading, setReceiptsLoading] = useState(true);
  const [receiptsError, setReceiptsError] = useState(null);

  const [motionPaused, setMotionPaused] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [nerdOpen, setNerdOpen] = useState(false);

  const backendConfigured = useMemo(() => isBackendConfigured(), []);
  const initializedTimelineRef = useRef(false);
  const activeSection = useActiveSection(scrollRef, SECTION_IDS, !initialLoading);
  const effectiveReduced = reducedMotion || motionPaused;

  const loadData = useCallback(async () => {
    try {
      const [res, tl, health] = await Promise.all([
        fetchDigitalTwinTelemetry(),
        fetchTimelineTelemetry(),
        checkBackendHealth(),
      ]);
      setLiveData(res.liveData);
      setMapData(res.mapData);
      setIsUnavailable(Boolean(res.isFallback));
      setApiError(res.error || null);
      setBackendReachable(Boolean(health.reachable || res.backendReachable));
      setLastSyncedAt(new Date().toISOString());

      if (tl.slots?.length) {
        setTimelineSlots(tl.slots);
        setNowIndex(tl.nowIndex);
        if (!initializedTimelineRef.current) {
          initializedTimelineRef.current = true;
          setSelectedSlotIndex(tl.nowIndex);
        } else {
          setSelectedSlotIndex((prev) => Math.min(prev, tl.slots.length - 1));
        }
      }
    } catch (err) {
      setIsUnavailable(true);
      setApiError(err.message || "unexpected error");
      setBackendReachable(false);
    } finally {
      setInitialLoading(false);
    }
  }, []);

  const loadReceipts = useCallback(async (force = false) => {
    setReceiptsLoading(true);
    setReceiptsError(null);
    const res = await fetchReceiptsTelemetry({ force });
    if (res.rows?.length) {
      setReceiptsData(res);
    }
    if (res.error) {
      setReceiptsError(res.error);
    }
    setReceiptsLoading(false);
  }, []);

  // 60 s live poll
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (!cancelled) await loadData();
    };
    const kickoff = setTimeout(run, 0);
    const id = setInterval(run, 60000);
    return () => {
      cancelled = true;
      clearTimeout(kickoff);
      clearInterval(id);
    };
  }, [loadData]);

  // Separate 1-hour-cached receipts load on mount
  useEffect(() => {
    const kickoff = setTimeout(() => {
      loadReceipts(false);
    }, 0);
    return () => clearTimeout(kickoff);
  }, [loadReceipts]);

  useEffect(() => {
    if (!timelinePlaying || effectiveReduced || timelineSlots.length <= 1) return undefined;
    const id = setInterval(() => {
      setSelectedSlotIndex((prev) => {
        const next = (prev + 1) % timelineSlots.length;
        setSelectedTimeIso(timelineSlots[next]?.iso || null);
        return next;
      });
    }, 650);
    return () => clearInterval(id);
  }, [timelinePlaying, effectiveReduced, timelineSlots]);

  // If user selected a historical hour from the 90-day calendar outside the 48h/72h scrubber window
  const selectedReceiptRow = useMemo(() => {
    if (!selectedTimeIso || !receiptsData?.rows?.length) return null;
    const idx = findNearestRowIndex(receiptsData.rows, selectedTimeIso);
    return idx >= 0 ? receiptsData.rows[idx] : null;
  }, [selectedTimeIso, receiptsData]);

  const activeSlot = timelineSlots.length
    ? timelineSlots[Math.min(selectedSlotIndex, timelineSlots.length - 1)]
    : null;

  const isHistoricalFromReceipts = useMemo(() => {
    if (!selectedTimeIso || !timelineSlots.length) return false;
    const targetMs = new Date(selectedTimeIso).getTime();
    const minMs = timelineSlots[0].ms - 90 * 60 * 1000;
    const maxMs = timelineSlots[timelineSlots.length - 1].ms + 90 * 60 * 1000;
    return targetMs < minMs || targetMs > maxMs;
  }, [selectedTimeIso, timelineSlots]);

  const isScrubbedToNow =
    !isHistoricalFromReceipts && (!activeSlot || selectedSlotIndex === nowIndex);
  const isForecast = Boolean(!isHistoricalFromReceipts && activeSlot?.isForecast && !isScrubbedToNow);

  const handleSelectTimeIso = useCallback(
    (iso) => {
      setTimelinePlaying(false);
      setSelectedTimeIso(iso);
      if (!iso || !timelineSlots.length) return;
      const targetMs = new Date(iso).getTime();
      const minMs = timelineSlots[0].ms - 90 * 60 * 1000;
      const maxMs = timelineSlots[timelineSlots.length - 1].ms + 90 * 60 * 1000;
      if (targetMs >= minMs && targetMs <= maxMs) {
        const nearest = findNearestRowIndex(timelineSlots, iso);
        if (nearest >= 0) setSelectedSlotIndex(nearest);
      }
    },
    [timelineSlots]
  );

  const currentAqi = useMemo(() => {
    if (devOverride.active) return devOverride.value;
    if (isHistoricalFromReceipts && selectedReceiptRow) {
      return selectedReceiptRow.us_aqi;
    }
    if (activeSlot && !isScrubbedToNow && activeSlot.averageAqi !== null) {
      return activeSlot.averageAqi;
    }
    if (isUnavailable || !liveData) {
      return activeSlot?.averageAqi ?? null;
    }
    const val = mapData?.average_aqi ?? liveData?.aqi;
    return val === null || val === undefined || !Number.isFinite(Number(val))
      ? null
      : Math.round(Number(val));
  }, [
    devOverride,
    isHistoricalFromReceipts,
    selectedReceiptRow,
    activeSlot,
    isScrubbedToNow,
    isUnavailable,
    liveData,
    mapData,
  ]);

  const activeLocations = useMemo(() => {
    let base;
    if (isHistoricalFromReceipts && selectedReceiptRow) {
      const band = getAqiTheme(selectedReceiptRow.us_aqi);
      const src = mapData?.locations || activeSlot?.locations || [];
      base = src.map((loc) => ({
        ...loc,
        aqi: selectedReceiptRow.us_aqi,
        aqi_status: band.title,
        measurement_timestamp: selectedReceiptRow.iso,
        pollutants: {
          ...loc.pollutants,
          "PM2.5": selectedReceiptRow.pm2_5,
          PM10: selectedReceiptRow.pm10,
        },
      }));
    } else if (activeSlot && !isScrubbedToNow && activeSlot.locations?.length) {
      base = activeSlot.locations;
    } else {
      base = mapData?.locations || activeSlot?.locations || [];
    }

    if (!devOverride.active) return base;
    const band = getAqiTheme(devOverride.value);
    return base.map((loc) => ({
      ...loc,
      aqi: devOverride.value,
      aqi_status: band.title,
    }));
  }, [
    devOverride,
    isHistoricalFromReceipts,
    selectedReceiptRow,
    activeSlot,
    isScrubbedToNow,
    mapData,
  ]);

  const currentPollutants = useMemo(() => {
    if (isHistoricalFromReceipts && selectedReceiptRow) {
      return {
        "PM2.5": selectedReceiptRow.pm2_5,
        PM10: selectedReceiptRow.pm10,
        NO2: null,
        SO2: null,
        CO: null,
        O3: null,
      };
    }
    if (activeSlot && !isScrubbedToNow && activeSlot.pollutants) {
      return activeSlot.pollutants;
    }
    return liveData?.pollutants || activeSlot?.pollutants || {};
  }, [isHistoricalFromReceipts, selectedReceiptRow, activeSlot, isScrubbedToNow, liveData]);

  const currentWindSpeed = isHistoricalFromReceipts ? null : activeSlot?.windSpeed ?? null;
  const currentWindDirection = isHistoricalFromReceipts ? null : activeSlot?.windDirection ?? null;

  const dataTime = useMemo(() => {
    if (isHistoricalFromReceipts && selectedReceiptRow) return selectedReceiptRow.iso;
    if (activeSlot && !isScrubbedToNow) return activeSlot.iso;
    return liveData?.measurement_timestamp || activeSlot?.iso || null;
  }, [isHistoricalFromReceipts, selectedReceiptRow, activeSlot, isScrubbedToNow, liveData]);

  const bandTheme = useMemo(() => getAqiTheme(currentAqi), [currentAqi]);
  const bandVars = useMemo(
    () => applyBandVars(bandTheme, resolvedTheme),
    [bandTheme, resolvedTheme]
  );

  useEffect(() => {
    const root = document.documentElement;
    for (const [k, v] of Object.entries(bandVars)) {
      root.style.setProperty(k, v);
    }
  }, [bandVars]);

  const jumpTo = useCallback(
    (id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.scrollIntoView({ behavior: effectiveReduced ? "auto" : "smooth" });
    },
    [effectiveReduced]
  );

  const handleToggleMotionPause = () => {
    setMotionPaused((prev) => {
      const next = !prev;
      if (next) setTimelinePlaying(false);
      return next;
    });
  };

  const freshness = devOverride.active
    ? currentAqi === null
      ? "unavailable"
      : "live"
    : isHistoricalFromReceipts
      ? "history"
      : isUnavailable && !activeSlot
        ? "unavailable"
        : normalizeFreshness(liveData?.freshness_status);

  const shareStatus = devOverride.active ? "preview" : isForecast ? "forecast" : freshness;

  if (initialLoading) {
    return <ThemeLoadingScreen />;
  }

  return (
    <MotionConfig reducedMotion={effectiveReduced ? "always" : "user"}>
      <div className="relative h-[100dvh] w-full overflow-hidden">
        <TopStrip
          freshnessStatus={freshness}
          dataTime={dataTime}
          isForecast={isForecast}
          isScrubbed={!isScrubbedToNow}
          isOverride={devOverride.active}
          paused={motionPaused}
          onTogglePause={handleToggleMotionPause}
          onOpenNerd={() => setNerdOpen(true)}
          onOpenShare={() => setShareOpen(true)}
          onJumpTo={jumpTo}
          activeSection={activeSection}
          themePreference={themePreference}
          onChangeTheme={setThemePreference}
        />

        <main ref={scrollRef} className="snap-shell">
          <VibeCheckScreen
            aqi={currentAqi}
            theme={bandTheme}
            resolvedTheme={resolvedTheme}
            dataTime={dataTime}
            lastSyncedAt={lastSyncedAt}
            isForecast={isForecast}
            isOverride={devOverride.active}
            reducedMotion={effectiveReduced}
            active={activeSection === "screen-vibe"}
            backendConfigured={backendConfigured}
            backendReachable={backendReachable}
            hasData={currentAqi !== null}
            apiError={apiError}
          />

          <MapScreen
            locations={activeLocations}
            pm25={currentPollutants["PM2.5"] ?? null}
            windSpeed={currentWindSpeed}
            windDirection={currentWindDirection}
            freshness={freshness}
            isForecast={isForecast}
            bandTheme={bandTheme}
            resolvedTheme={resolvedTheme}
            reducedMotion={effectiveReduced}
            active={activeSection === "screen-map"}
          />

          <PollutantsScreen
            pollutants={currentPollutants}
            timelineSlots={timelineSlots}
            nowIndex={nowIndex}
            theme={bandTheme}
            resolvedTheme={resolvedTheme}
            reducedMotion={effectiveReduced}
            active={activeSection === "screen-shapes"}
          />

          <ReceiptsScreen
            receipts={receiptsData}
            loading={receiptsLoading}
            error={receiptsError}
            onRetry={() => loadReceipts(true)}
            selectedTimeIso={selectedTimeIso || dataTime}
            onSelectTimeIso={handleSelectTimeIso}
            resolvedTheme={resolvedTheme}
            reducedMotion={effectiveReduced}
            active={activeSection === "screen-receipts"}
          />

          <SimulatorScreen
            backendConfigured={backendConfigured}
            backendReachable={Boolean(backendReachable)}
            resolvedTheme={resolvedTheme}
            reducedMotion={effectiveReduced}
            active={activeSection === "screen-sim"}
          />
        </main>

        <TimeScrubber
          slots={timelineSlots}
          selectedIndex={selectedSlotIndex}
          nowIndex={nowIndex}
          onChangeIndex={(idx) => {
            setTimelinePlaying(false);
            setSelectedSlotIndex(idx);
            setSelectedTimeIso(timelineSlots[idx]?.iso || null);
          }}
          playing={timelinePlaying}
          onTogglePlay={() => setTimelinePlaying((p) => !p)}
          reducedMotion={effectiveReduced}
        />

        <ShareModal
          isOpen={shareOpen}
          onClose={() => setShareOpen(false)}
          aqi={currentAqi}
          dataTime={dataTime}
          status={shareStatus}
          resolvedTheme={resolvedTheme}
        />

        <NerdStuffSheet
          isOpen={nerdOpen}
          onClose={() => setNerdOpen(false)}
          liveData={liveData}
          mapData={mapData}
          locations={activeLocations}
          backendConfigured={backendConfigured}
          backendReachable={Boolean(backendReachable)}
        />
      </div>
    </MotionConfig>
  );
}
