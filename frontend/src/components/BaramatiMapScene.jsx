import { useEffect, useMemo, useRef, useState } from "react";
import { Map as MapLibreMap, setWorkerUrl } from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { MapLibreOverlay } from "@deck.gl/maplibre";
import { ColumnLayer, ScatterplotLayer } from "@deck.gl/layers";
import {
  darkenRgb,
  getAqiTheme,
  needsBandRim,
  parseCssColorToRgb,
  resolveCssToken,
} from "../lib/aqi";
import { supportsWebGL, useIsMobile } from "../lib/webgl";

setWorkerUrl(maplibreWorkerUrl);

const MAP_STYLES = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
};

const DEFAULT_CENTER = [74.594, 18.178];
const DEFAULT_ZOOM = 11.7;
const DEFAULT_PITCH = 52;
const DEFAULT_BEARING = -18;

const BOX = {
  minLon: 74.525,
  maxLon: 74.665,
  minLat: 18.115,
  maxLat: 18.265,
};

function createInitialParticles(count) {
  const arr = [];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i += 1) {
    arr.push({
      lon: BOX.minLon + rand() * (BOX.maxLon - BOX.minLon),
      lat: BOX.minLat + rand() * (BOX.maxLat - BOX.minLat),
      alt: 40 + rand() * 380,
      size: 65 + rand() * 140,
      phase: rand() * Math.PI * 2,
    });
  }
  return arr;
}

function StaticMapFallback({
  locations,
  selectedLocation,
  onSelectLocation,
  windDirection,
  windSpeed,
  resolvedTheme,
}) {
  const minLon = 74.56;
  const maxLon = 74.63;
  const minLat = 18.14;
  const maxLat = 18.24;

  const blowToDeg =
    windDirection === null || windDirection === undefined
      ? 0
      : (windDirection + 180) % 360;

  return (
    <div className="neutral-panel relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[28px] p-4">
      <svg
        viewBox="0 0 360 280"
        className="h-full max-h-[420px] w-full text-text"
        aria-label="static map fallback of baramati points"
      >
        {[60, 120, 180, 240, 300].map((x) => (
          <line key={`x-${x}`} x1={x} y1={16} x2={x} y2={264} stroke="currentColor" strokeOpacity={0.08} />
        ))}
        {[56, 112, 168, 224].map((y) => (
          <line key={`y-${y}`} x1={16} y1={y} x2={344} y2={y} stroke="currentColor" strokeOpacity={0.08} />
        ))}

        {windSpeed !== null && windSpeed !== undefined && (
          <g transform={`translate(308, 52) rotate(${blowToDeg})`}>
            <circle r="22" fill="currentColor" fillOpacity={0.08} />
            <path d="M 0 -12 L 5 4 L 0 1 L -5 4 Z" fill="currentColor" />
          </g>
        )}

        {locations.map((loc) => {
          const isRailway = /railway/i.test(loc.name);
          const isBhigwan = /bhigwan/i.test(loc.name);
          const rawX = 36 + ((loc.longitude - minLon) / (maxLon - minLon)) * 288;
          const rawY = 240 - ((loc.latitude - minLat) / (maxLat - minLat)) * 200;
          const x = isRailway ? rawX + 26 : isBhigwan ? rawX - 24 : rawX;
          const y = isRailway ? rawY - 12 : isBhigwan ? rawY + 14 : rawY;
          const t = getAqiTheme(loc.aqi);
          const isSel = selectedLocation?.name === loc.name;
          const hasRim = needsBandRim(t, resolvedTheme) || isSel;
          return (
            <g
              key={loc.name}
              onClick={() => onSelectLocation?.(loc)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`${loc.name}, modelled US AQI ${loc.aqi ?? "unavailable"} ${t.label}`}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectLocation?.(loc);
                }
              }}
            >
              <circle
                cx={x}
                cy={y}
                r={isSel ? 22 : 17}
                fill={t.bg}
                stroke={isSel ? "var(--accent)" : hasRim ? "var(--text)" : "none"}
                strokeWidth={isSel ? 3.5 : hasRim ? 2 : 0}
              />
              <text
                x={x}
                y={y + 4}
                textAnchor="middle"
                fontSize="11"
                fontWeight="800"
                fill={t.ink}
              >
                {loc.aqi === null ? "—" : Math.round(loc.aqi)}
              </text>
              <text
                x={x}
                y={y + 32}
                textAnchor="middle"
                fontSize="9"
                fontWeight="700"
                fill="currentColor"
                opacity="0.78"
              >
                {loc.name.replace("Baramati ", "").toLowerCase()}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="mt-2 text-xs font-medium lowercase text-muted">
        static map view (3d webgl unavailable)
      </p>
    </div>
  );
}

export default function BaramatiMapScene({
  locations = [],
  selectedLocation = null,
  onSelectLocation,
  pm25 = null,
  windSpeed = null,
  windDirection = null,
  bandTheme,
  resolvedTheme = "light",
  reducedMotion = false,
  resetSignal = 0,
  active = true,
}) {
  const isMobile = useIsMobile();
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const overlayRef = useRef(null);
  const renderLayersRef = useRef(null);
  const particlesRef = useRef([]);
  const currentStyleModeRef = useRef(resolvedTheme);
  const [mapFailed, setMapFailed] = useState(false);

  const canWebGL = useMemo(() => supportsWebGL(), []);
  const latestPropsRef = useRef({
    locations,
    selectedLocation,
    pm25,
    windSpeed,
    windDirection,
    bandTheme,
    resolvedTheme,
    reducedMotion,
    onSelectLocation,
  });

  useEffect(() => {
    latestPropsRef.current = {
      locations,
      selectedLocation,
      pm25,
      windSpeed,
      windDirection,
      bandTheme,
      resolvedTheme,
      reducedMotion,
      onSelectLocation,
    };
  }, [
    locations,
    selectedLocation,
    pm25,
    windSpeed,
    windDirection,
    bandTheme,
    resolvedTheme,
    reducedMotion,
    onSelectLocation,
  ]);

  // Mount MapLibre + deck.gl once per active session; switching theme updates style in place
  useEffect(() => {
    if (!active || !canWebGL || mapFailed || !containerRef.current) return undefined;

    let rafId = null;
    let map = null;
    let overlay = null;
    let tick = 0;
    let cancelled = false;

    const initTimer = setTimeout(() => {
      if (cancelled || !containerRef.current) return;
      try {
        const initialMode = latestPropsRef.current.resolvedTheme || "light";
        currentStyleModeRef.current = initialMode;

        map = new MapLibreMap({
          container: containerRef.current,
          style: MAP_STYLES[initialMode] || MAP_STYLES.light,
          center: DEFAULT_CENTER,
          zoom: DEFAULT_ZOOM,
          pitch: DEFAULT_PITCH,
          bearing: DEFAULT_BEARING,
          attributionControl: false,
        });

        map.on("error", () => {
          // Ignore individual tile hiccups
        });

        overlay = new MapLibreOverlay({ interleaved: false, layers: [] });
        map.addControl(overlay);
        mapRef.current = map;
        overlayRef.current = overlay;

        const cap = isMobile ? 85 : 220;
        particlesRef.current = createInitialParticles(cap);

        const renderLayers = () => {
          const p = latestPropsRef.current;
          const mode = p.resolvedTheme || "light";
          const pm = p.pm25 === null || p.pm25 === undefined ? 18 : Math.max(0, Number(p.pm25));
          const densityRatio = Math.min(1, pm / 120);
          const visibleCount = Math.max(
            12,
            Math.round(particlesRef.current.length * (0.2 + densityRatio * 0.8))
          );

          if (!p.reducedMotion) {
            const speed = Math.max(2, Number(p.windSpeed ?? 8));
            const radFrom = (Number(p.windDirection ?? 270) * Math.PI) / 180;
            const blowEast = -Math.sin(radFrom);
            const blowNorth = -Math.cos(radFrom);
            const step = speed * 0.000018;

            for (const pt of particlesRef.current) {
              pt.lon += blowEast * step;
              pt.lat += blowNorth * step;
              if (pt.lon > BOX.maxLon) pt.lon = BOX.minLon;
              if (pt.lon < BOX.minLon) pt.lon = BOX.maxLon;
              if (pt.lat > BOX.maxLat) pt.lat = BOX.minLat;
              if (pt.lat < BOX.minLat) pt.lat = BOX.maxLat;
            }
            tick += 1;
          }

          const textRgb = parseCssColorToRgb(resolveCssToken("--text"));
          const accentRgb = parseCssColorToRgb(resolveCssToken("--accent"));
          const activeBandRgb = parseCssColorToRgb(
            resolveCssToken(p.bandTheme?.colorVar || "--aqi-unavailable")
          );
          // Darker shade of the band in light mode so haze remains clearly legible
          const hazeRgb = mode === "light" ? darkenRgb(activeBandRgb, 0.54) : activeBandRgb;
          const hazeAlpha = Math.round(
            mode === "light" ? 85 + densityRatio * 125 : 70 + densityRatio * 125
          );
          const activeParticles = particlesRef.current.slice(0, visibleCount);

          const bubbleData = p.locations.map((loc) => {
            const t = getAqiTheme(loc.aqi);
            const isSel = p.selectedLocation?.name === loc.name;
            const rgb = parseCssColorToRgb(resolveCssToken(t.colorVar));
            const hasRim = needsBandRim(t, mode);
            return {
              ...loc,
              rgb,
              hasRim,
              elevation: loc.aqi === null ? 80 : 120 + Math.min(500, Number(loc.aqi) * 2.2),
              isSelected: isSel,
            };
          });

          overlay.setProps({
            layers: [
              new ScatterplotLayer({
                id: "wind-haze-particles",
                data: activeParticles,
                pickable: false,
                getPosition: (d) => [d.lon, d.lat, d.alt],
                getRadius: (d) => d.size * (0.8 + densityRatio * 0.7),
                radiusUnits: "meters",
                getFillColor: [...hazeRgb, hazeAlpha],
                opacity: mode === "light" ? 0.55 + densityRatio * 0.25 : 0.45 + densityRatio * 0.35,
                updateTriggers: {
                  getPosition: tick,
                  getFillColor: `${mode}-${p.bandTheme?.key}-${hazeAlpha}`,
                },
              }),
              new ColumnLayer({
                id: "place-bubble-stems",
                data: bubbleData,
                diskResolution: 12,
                radius: 55,
                extruded: true,
                pickable: true,
                getPosition: (d) => [d.longitude, d.latitude],
                getElevation: (d) => d.elevation,
                getFillColor: (d) => (d.isSelected ? [...accentRgb, 235] : [...d.rgb, 235]),
                onClick: ({ object }) => {
                  if (object) latestPropsRef.current.onSelectLocation?.(object);
                },
                updateTriggers: {
                  getFillColor: `${mode}-${p.selectedLocation?.name || ""}-${bubbleData.map((b) => b.aqi).join(",")}`,
                },
              }),
              new ScatterplotLayer({
                id: "place-bubbles",
                data: bubbleData,
                pickable: true,
                stroked: true,
                filled: true,
                billboard: true,
                lineWidthMinPixels: 2,
                getPosition: (d) => [d.longitude, d.latitude, d.elevation + 30],
                getRadius: (d) => (d.isSelected ? 420 : 320),
                radiusMinPixels: 16,
                radiusMaxPixels: 34,
                getFillColor: (d) => [...d.rgb, 255],
                getLineColor: (d) =>
                  d.isSelected
                    ? [...accentRgb, 255]
                    : d.hasRim
                      ? [...textRgb, 255]
                      : [...d.rgb, 0],
                onClick: ({ object }) => {
                  if (object) latestPropsRef.current.onSelectLocation?.(object);
                },
                updateTriggers: {
                  getRadius: p.selectedLocation?.name,
                  getLineColor: `${mode}-${p.selectedLocation?.name || ""}-${bubbleData.map((b) => b.aqi).join(",")}`,
                  getFillColor: `${mode}-${bubbleData.map((b) => b.aqi).join(",")}`,
                },
              }),
            ],
          });

          if (!p.reducedMotion) {
            rafId = requestAnimationFrame(renderLayers);
          }
        };

        renderLayersRef.current = renderLayers;
        renderLayers();
      } catch (err) {
        console.warn("MapLibre/deck init fallback:", err);
        setMapFailed(true);
      }
    }, 60);

    return () => {
      cancelled = true;
      clearTimeout(initTimer);
      renderLayersRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      try {
        if (overlay && map) map.removeControl(overlay);
      } catch {
        // ignore cleanup
      }
      try {
        map?.remove();
      } catch {
        // ignore cleanup
      }
      mapRef.current = null;
      overlayRef.current = null;
    };
  }, [active, canWebGL, isMobile, mapFailed]);

  // Swap OpenFreeMap style in place when Light/Dark switches, preserving camera, markers & haze
  useEffect(() => {
    const map = mapRef.current;
    if (!map || currentStyleModeRef.current === resolvedTheme) return;
    currentStyleModeRef.current = resolvedTheme;
    const nextStyle = MAP_STYLES[resolvedTheme] || MAP_STYLES.light;
    map.setStyle(nextStyle, { diff: false });
    if (renderLayersRef.current) {
      renderLayersRef.current();
    }
  }, [resolvedTheme]);

  // Re-render layers immediately in reduced-motion mode when theme/band/selection updates
  useEffect(() => {
    if (reducedMotion && renderLayersRef.current) {
      renderLayersRef.current();
    }
  }, [locations, selectedLocation, pm25, windSpeed, windDirection, bandTheme, resolvedTheme, reducedMotion]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedLocation) return;
    const target = {
      center: [selectedLocation.longitude, selectedLocation.latitude],
      zoom: 12.8,
      pitch: 58,
      bearing: -12,
    };
    if (reducedMotion) {
      map.jumpTo(target);
    } else {
      map.flyTo({ ...target, duration: 950, essential: true });
    }
  }, [selectedLocation, reducedMotion]);

  useEffect(() => {
    if (resetSignal === 0) return;
    const map = mapRef.current;
    if (!map) return;
    const target = {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      pitch: DEFAULT_PITCH,
      bearing: DEFAULT_BEARING,
    };
    if (reducedMotion) map.jumpTo(target);
    else map.flyTo({ ...target, duration: 800, essential: true });
  }, [resetSignal, reducedMotion]);

  if (!canWebGL || mapFailed || !active) {
    return (
      <StaticMapFallback
        locations={locations}
        selectedLocation={selectedLocation}
        onSelectLocation={onSelectLocation}
        windDirection={windDirection}
        windSpeed={windSpeed}
        resolvedTheme={resolvedTheme}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-full w-full overflow-hidden rounded-[28px]"
      aria-label="tilted 3d map of baramati with wind-drifting particulate haze illustration and five modelled grid points"
    />
  );
}
