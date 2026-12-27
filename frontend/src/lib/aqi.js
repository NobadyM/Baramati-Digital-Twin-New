// Single source of truth for US EPA AQI bands, semantic theme helpers,
// plain US EPA AirNow health advice, and pretend-mode US AQI calculator.
// Exact hex values live once in src/index.css as CSS custom properties.

export const AQI_THEMES = {
  good: {
    key: "good",
    label: "good",
    title: "Good",
    colorVar: "--aqi-good",
    bg: "var(--aqi-good)",
    onBandVar: "--on-band-dark",
    ink: "var(--on-band-dark)",
    rimModes: ["light"],
    advice: "Air quality is satisfactory, and air pollution poses little or no risk.",
  },
  moderate: {
    key: "moderate",
    label: "moderate",
    title: "Moderate",
    colorVar: "--aqi-moderate",
    bg: "var(--aqi-moderate)",
    onBandVar: "--on-band-dark",
    ink: "var(--on-band-dark)",
    rimModes: ["light"],
    advice: "Air quality is acceptable. Unusually sensitive people should consider reducing prolonged or heavy outdoor exertion.",
  },
  sensitive: {
    key: "sensitive",
    label: "unhealthy for sensitive groups",
    title: "Unhealthy for Sensitive Groups",
    colorVar: "--aqi-sensitive",
    bg: "var(--aqi-sensitive)",
    onBandVar: "--on-band-dark",
    ink: "var(--on-band-dark)",
    rimModes: ["light"],
    advice: "People with heart or lung disease, older adults, and children should reduce prolonged or heavy outdoor exertion.",
  },
  unhealthy: {
    key: "unhealthy",
    label: "unhealthy",
    title: "Unhealthy",
    colorVar: "--aqi-unhealthy",
    bg: "var(--aqi-unhealthy)",
    onBandVar: "--on-band-dark",
    ink: "var(--on-band-dark)",
    rimModes: [],
    advice: "Everyone should reduce prolonged or heavy outdoor exertion. Sensitive groups should avoid it and take more breaks.",
  },
  veryUnhealthy: {
    key: "very-unhealthy",
    label: "very unhealthy",
    title: "Very Unhealthy",
    colorVar: "--aqi-very-unhealthy",
    bg: "var(--aqi-very-unhealthy)",
    onBandVar: "--on-band-light",
    ink: "var(--on-band-light)",
    rimModes: ["dark"],
    advice: "Health alert: everyone should avoid prolonged or heavy outdoor exertion. Sensitive groups should remain indoors.",
  },
  hazardous: {
    key: "hazardous",
    label: "hazardous",
    title: "Hazardous",
    colorVar: "--aqi-hazardous",
    bg: "var(--aqi-hazardous)",
    onBandVar: "--on-band-light",
    ink: "var(--on-band-light)",
    rimModes: ["dark"],
    advice: "Emergency conditions: everyone should avoid all outdoor physical activity and keep windows closed.",
  },
  unavailable: {
    key: "unavailable",
    label: "unavailable",
    title: "Unavailable",
    colorVar: "--aqi-unavailable",
    bg: "var(--aqi-unavailable)",
    onBandVar: "--on-band-dark",
    ink: "var(--on-band-dark)",
    rimModes: [],
    advice: "No modelled air-quality reading is available right now.",
  },
};

export function getAqiTheme(value) {
  if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) {
    return AQI_THEMES.unavailable;
  }
  const aqi = Number(value);
  if (aqi <= 50) return AQI_THEMES.good;
  if (aqi <= 100) return AQI_THEMES.moderate;
  if (aqi <= 150) return AQI_THEMES.sensitive;
  if (aqi <= 200) return AQI_THEMES.unhealthy;
  if (aqi <= 300) return AQI_THEMES.veryUnhealthy;
  return AQI_THEMES.hazardous;
}

export function getAQIClassification(value) {
  const band = getAqiTheme(value);
  return {
    category: band.title,
    color: resolveCssToken(band.colorVar) || band.bg,
    colorVar: band.bg,
    onBand: band.ink,
    classKey: band.key === "unavailable" ? "unknown" : band.key,
  };
}

export function needsBandRim(band, mode = "light") {
  if (!band?.rimModes) return false;
  return band.rimModes.includes(mode);
}

export function applyBandVars(band, mode = "light") {
  const rim = needsBandRim(band, mode) ? "2px" : "0px";
  return {
    "--aqi-band": `var(${band.colorVar})`,
    "--aqi-on-band": `var(${band.onBandVar})`,
    "--aqi-rim": rim,
  };
}

export function resolveCssToken(varName) {
  if (typeof window === "undefined" || typeof document === "undefined") return "";
  const clean = varName.startsWith("--") ? varName : `--${varName}`;
  return getComputedStyle(document.documentElement).getPropertyValue(clean).trim();
}

export function parseCssColorToRgb(input) {
  if (!input) return [184, 190, 198];
  const str = String(input).trim();
  if (str.startsWith("#")) {
    const clean = str.slice(1);
    const full =
      clean.length === 3
        ? clean
            .split("")
            .map((c) => c + c)
            .join("")
        : clean;
    const n = parseInt(full, 16);
    if (Number.isFinite(n)) {
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
  }
  const m = str.match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (m) {
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  return [184, 190, 198];
}

export function darkenRgb(rgb, factor = 0.52) {
  return [
    Math.round(rgb[0] * factor),
    Math.round(rgb[1] * factor),
    Math.round(rgb[2] * factor),
  ];
}

export function normalizeFreshness(status) {
  const s = String(status || "").toUpperCase();
  if (s === "LIVE") return "live";
  if (s === "DELAYED") return "delayed";
  if (s === "STALE") return "stale";
  return "unavailable";
}

export function formatDataTime(isoString) {
  if (!isoString) return "no time";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "no time";
  return d
    .toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .toLowerCase();
}

export function formatClockOnly(isoString) {
  if (!isoString) return "—";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "—";
  return d
    .toLocaleTimeString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .toLowerCase();
}

export function compassFromDegrees(deg) {
  if (deg === null || deg === undefined || !Number.isFinite(Number(deg))) return "";
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const idx = Math.round((((Number(deg) % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

// Client-side US EPA AQI breakpoint approximation (for "pretend mode" simulator only).
function lerpBreakpoint(conc, table) {
  if (!Number.isFinite(conc) || conc < 0) return 0;
  for (const [cLo, cHi, iLo, iHi] of table) {
    if (conc <= cHi) {
      return ((iHi - iLo) / (cHi - cLo)) * (conc - cLo) + iLo;
    }
  }
  return 500;
}

const PM25_BP = [
  [0, 9.0, 0, 50],
  [9.1, 35.4, 51, 100],
  [35.5, 55.4, 101, 150],
  [55.5, 125.4, 151, 200],
  [125.5, 225.4, 201, 300],
  [225.5, 325.4, 301, 500],
];

const PM10_BP = [
  [0, 54, 0, 50],
  [55, 154, 51, 100],
  [155, 254, 101, 150],
  [255, 354, 151, 200],
  [355, 424, 201, 300],
  [425, 604, 301, 500],
];

export function estimateUsAqi(pollutants = {}) {
  const pm25 = Number(pollutants["PM2.5"] ?? pollutants.PM2_5 ?? 0);
  const pm10 = Number(pollutants.PM10 ?? 0);
  const no2Ppb = Number(pollutants.NO2 ?? 0) * 0.532;
  const so2Ppb = Number(pollutants.SO2 ?? 0) * 0.382;
  const coPpm = Number(pollutants.CO ?? 0) * 0.873;
  const o3Ppb = Number(pollutants.O3 ?? 0) * 0.51;

  const no2Bp = [
    [0, 53, 0, 50],
    [54, 100, 51, 100],
    [101, 360, 101, 150],
    [361, 649, 151, 200],
    [650, 1249, 201, 300],
    [1250, 2049, 301, 500],
  ];

  const so2Bp = [
    [0, 35, 0, 50],
    [36, 75, 51, 100],
    [76, 185, 101, 150],
    [186, 304, 151, 200],
    [305, 604, 201, 300],
    [605, 1004, 301, 500],
  ];

  const coBp = [
    [0, 4.4, 0, 50],
    [4.5, 9.4, 51, 100],
    [9.5, 12.4, 101, 150],
    [12.5, 15.4, 151, 200],
    [15.5, 30.4, 201, 300],
    [30.5, 50.4, 301, 500],
  ];

  const o3Bp = [
    [0, 54, 0, 50],
    [55, 70, 51, 100],
    [71, 85, 101, 150],
    [86, 105, 151, 200],
    [106, 200, 201, 300],
    [201, 404, 301, 500],
  ];

  const sub = [
    lerpBreakpoint(pm25, PM25_BP),
    lerpBreakpoint(pm10, PM10_BP),
    lerpBreakpoint(no2Ppb, no2Bp),
    lerpBreakpoint(so2Ppb, so2Bp),
    lerpBreakpoint(coPpm, coBp),
    lerpBreakpoint(o3Ppb, o3Bp),
  ];

  return Math.round(Math.min(500, Math.max(0, ...sub)));
}
