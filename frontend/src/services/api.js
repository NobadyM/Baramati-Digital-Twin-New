/**
 * Baramati Digital Twin telemetry client. Open-Meteo provides US AQI (modelled CAMS ~45 km grid).
 */
import { getAQIClassification } from "../lib/aqi";
export { getAQIClassification };

const RAW_API_BASE_URL = import.meta.env.VITE_API_BASE_URL;
const API_BASE_URL = RAW_API_BASE_URL !== undefined ? RAW_API_BASE_URL : "http://127.0.0.1:8001";

export const BARAMATI_STATIONS = [
  { name: "Baramati Central", latitude: 18.1758, longitude: 74.6038 },
  { name: "Baramati Railway Area", latitude: 18.1537, longitude: 74.5782 },
  { name: "Baramati MIDC", latitude: 18.1970, longitude: 74.6145 },
  { name: "Baramati Bhigwan Road", latitude: 18.1506, longitude: 74.5754 },
  { name: "Baramati Airport Area", latitude: 18.2286, longitude: 74.5844 },
];

function mapRecord(item, station) {
  const c = item.current || {};
  const aqi = c.us_aqi == null ? null : Math.round(c.us_aqi);
  const timestamp = c.time ? new Date(`${c.time}:00+05:30`).toISOString() : null;
  const ageMinutes = timestamp ? (Date.now() - new Date(timestamp).getTime()) / 60000 : Infinity;
  const freshness_status = ageMinutes <= 30 ? "LIVE" : ageMinutes <= 120 ? "DELAYED" : "STALE";
  return {
    name: station.name,
    latitude: station.latitude,
    longitude: station.longitude,
    aqi,
    aqi_status: getAQIClassification(aqi).category,
    pollutants: {
      "PM2.5": c.pm2_5 ?? null,
      PM10: c.pm10 ?? null,
      NO2: c.nitrogen_dioxide ?? null,
      SO2: c.sulphur_dioxide ?? null,
      CO: c.carbon_monoxide == null ? null : c.carbon_monoxide / 1000,
      O3: c.ozone ?? null,
    },
    measurement_timestamp: timestamp,
    freshness_status: timestamp ? freshness_status : "UNAVAILABLE",
    prediction: null,
    anomaly: "Unknown",
    anomaly_status: "Unknown",
    is_anomaly: false,
    anomaly_score: null,
    hotspot: false,
  };
}

function isLocalBlockedByHttps() {
  const https = typeof window !== "undefined" && window.location.protocol === "https:";
  const local = /127\.0\.0\.1|localhost/.test(API_BASE_URL);
  return https && local;
}

export function isBackendConfigured() {
  if (typeof window !== "undefined" && window.location.protocol === "https:") {
    return Boolean(RAW_API_BASE_URL) && !/127\.0\.0\.1|localhost/.test(RAW_API_BASE_URL);
  }
  return Boolean(API_BASE_URL);
}

async function directTelemetry() {
  const lat = BARAMATI_STATIONS.map((x) => x.latitude).join(",");
  const lon = BARAMATI_STATIONS.map((x) => x.longitude).join(",");
  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone&timezone=Asia/Kolkata`;
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`);
  const raw = await response.json();
  const items = Array.isArray(raw) ? raw : [raw];
  if (items.length !== BARAMATI_STATIONS.length) {
    throw new Error("Unexpected Open-Meteo location count");
  }
  const locations = items.map((x, i) => mapRecord(x, BARAMATI_STATIONS[i]));
  const valid = locations.filter((x) => x.aqi != null);
  const avg = valid.length
    ? Math.round((valid.reduce((a, x) => a + x.aqi, 0) / valid.length) * 10) / 10
    : null;
  return {
    liveData: valid.length
      ? {
          status: "success",
          source: "Open-Meteo Air Quality API (CAMS ~45 km grid)",
          aqi_scale: "US AQI",
          location: {
            name: valid[0].name,
            latitude: valid[0].latitude,
            longitude: valid[0].longitude,
          },
          ...valid[0],
        }
      : null,
    mapData: {
      status: "success",
      source: "Open-Meteo Air Quality API (CAMS ~45 km grid)",
      aqi_scale: "US AQI",
      average_aqi: avg,
      monitored_locations: locations.length,
      anomalies_detected: 0,
      hotspots_detected: 0,
      locations,
    },
  };
}

export async function fetchDigitalTwinTelemetry() {
  if (!isLocalBlockedByHttps()) {
    try {
      const [l, m] = await Promise.all([
        fetch(`${API_BASE_URL}/api/live`, { signal: AbortSignal.timeout(4000) }),
        fetch(`${API_BASE_URL}/api/map-data`, { signal: AbortSignal.timeout(4000) }),
      ]);
      if (l.ok && m.ok) {
        return {
          liveData: await l.json(),
          mapData: await m.json(),
          isFallback: false,
          backendReachable: true,
          error: null,
        };
      }
    } catch (e) {
      console.warn("Backend unavailable; trying Open-Meteo", e.message);
    }
  }
  try {
    return {
      ...(await directTelemetry()),
      isFallback: false,
      backendReachable: false,
      error: null,
    };
  } catch (e) {
    return {
      liveData: null,
      mapData: {
        status: "unavailable",
        source: "No live source available",
        aqi_scale: "US AQI",
        average_aqi: null,
        monitored_locations: BARAMATI_STATIONS.length,
        anomalies_detected: 0,
        hotspots_detected: 0,
        locations: BARAMATI_STATIONS.map((x) => ({
          ...x,
          aqi: null,
          aqi_status: "Unavailable",
          pollutants: {},
          prediction: null,
          anomaly: "Unknown",
          anomaly_status: "Unknown",
          is_anomaly: false,
          anomaly_score: null,
          hotspot: false,
        })),
      },
      isFallback: true,
      backendReachable: false,
      error: e.message,
    };
  }
}

export async function checkBackendHealth() {
  if (isLocalBlockedByHttps()) return { reachable: false, detail: null };
  try {
    const res = await fetch(`${API_BASE_URL}/api/health`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return { reachable: false, detail: null };
    return { reachable: true, detail: await res.json() };
  } catch {
    return { reachable: false, detail: null };
  }
}

function meanOf(nums) {
  const valid = nums.filter((v) => v !== null && v !== undefined && Number.isFinite(Number(v)));
  if (!valid.length) return null;
  return Math.round((valid.reduce((a, b) => a + Number(b), 0) / valid.length) * 100) / 100;
}

/**
 * Fetches past 48h + now + next 72h hourly modelled air quality (CAMS via Open-Meteo)
 * and 10m wind speed/direction (direction wind comes FROM) from Open-Meteo Forecast API.
 */
export async function fetchTimelineTelemetry() {
  const lat = BARAMATI_STATIONS.map((x) => x.latitude).join(",");
  const lon = BARAMATI_STATIONS.map((x) => x.longitude).join(",");
  const aqUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&hourly=us_aqi,pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,ozone&past_hours=48&forecast_hours=72&timezone=Asia/Kolkata`;
  const windUrl = `https://api.open-meteo.com/v1/forecast?latitude=18.1758&longitude=74.6038&hourly=wind_speed_10m,wind_direction_10m&past_hours=48&forecast_hours=72&timezone=Asia/Kolkata`;

  try {
    const [aqRes, windRes] = await Promise.all([
      fetch(aqUrl, { signal: AbortSignal.timeout(15000) }),
      fetch(windUrl, { signal: AbortSignal.timeout(15000) }).catch(() => null),
    ]);
    if (!aqRes.ok) throw new Error(`Open-Meteo timeline HTTP ${aqRes.status}`);

    const aqRaw = await aqRes.json();
    const items = Array.isArray(aqRaw) ? aqRaw : [aqRaw];
    if (!items.length || !items[0]?.hourly?.time?.length) {
      throw new Error("Empty Open-Meteo timeline");
    }

    const windJson = windRes && windRes.ok ? await windRes.json() : null;
    const windMap = new Map();
    if (windJson?.hourly?.time) {
      windJson.hourly.time.forEach((t, idx) => {
        windMap.set(t, {
          speed: windJson.hourly.wind_speed_10m?.[idx] ?? null,
          direction: windJson.hourly.wind_direction_10m?.[idx] ?? null,
        });
      });
    }

    const times = items[0].hourly.time;
    const nowMs = Date.now();
    let nowIndex = 0;
    let bestDiff = Infinity;

    const slots = times.map((localTime, i) => {
      const iso = new Date(`${localTime}:00+05:30`).toISOString();
      const ms = new Date(iso).getTime();
      const diff = Math.abs(ms - nowMs);
      if (diff < bestDiff) {
        bestDiff = diff;
        nowIndex = i;
      }

      const locations = items.map((item, sIdx) => {
        const st = BARAMATI_STATIONS[sIdx] || BARAMATI_STATIONS[0];
        const h = item.hourly || {};
        const aqiRaw = h.us_aqi?.[i];
        const aqi = aqiRaw == null ? null : Math.round(aqiRaw);
        const coRaw = h.carbon_monoxide?.[i];
        return {
          name: st.name,
          latitude: st.latitude,
          longitude: st.longitude,
          aqi,
          aqi_status: getAQIClassification(aqi).category,
          pollutants: {
            "PM2.5": h.pm2_5?.[i] ?? null,
            PM10: h.pm10?.[i] ?? null,
            NO2: h.nitrogen_dioxide?.[i] ?? null,
            SO2: h.sulphur_dioxide?.[i] ?? null,
            CO: coRaw == null ? null : Math.round((coRaw / 1000) * 100) / 100,
            O3: h.ozone?.[i] ?? null,
          },
          measurement_timestamp: iso,
        };
      });

      const averageAqiRaw = meanOf(locations.map((l) => l.aqi));
      const averageAqi = averageAqiRaw == null ? null : Math.round(averageAqiRaw);
      const wind = windMap.get(localTime) || { speed: null, direction: null };

      return {
        index: i,
        localTime,
        iso,
        ms,
        isForecast: ms > nowMs + 30 * 60 * 1000,
        averageAqi,
        pollutants: {
          "PM2.5": meanOf(locations.map((l) => l.pollutants["PM2.5"])),
          PM10: meanOf(locations.map((l) => l.pollutants.PM10)),
          NO2: meanOf(locations.map((l) => l.pollutants.NO2)),
          SO2: meanOf(locations.map((l) => l.pollutants.SO2)),
          CO: meanOf(locations.map((l) => l.pollutants.CO)),
          O3: meanOf(locations.map((l) => l.pollutants.O3)),
        },
        locations,
        windSpeed: wind.speed,
        // Meteorological wind direction: degrees the wind comes FROM (0 = north, 90 = east).
        windDirection: wind.direction,
      };
    });

    return {
      slots,
      nowIndex,
      source: "Open-Meteo Air Quality & Forecast API (CAMS ~45 km grid)",
      error: null,
    };
  } catch (err) {
    return {
      slots: [],
      nowIndex: 0,
      source: null,
      error: err.message || "Timeline unavailable",
    };
  }
}

const RECEIPTS_CACHE_KEY = "baramati-receipts-v1";
const RECEIPTS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
let receiptsMemoryCache = null;

function toNullableNumber(val) {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function readReceiptsCache() {
  const now = Date.now();
  if (receiptsMemoryCache && now - receiptsMemoryCache.fetchedAt < RECEIPTS_CACHE_TTL_MS) {
    return receiptsMemoryCache.data;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(RECEIPTS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && now - parsed.fetchedAt < RECEIPTS_CACHE_TTL_MS && parsed.data?.rows?.length) {
      receiptsMemoryCache = parsed;
      return parsed.data;
    }
  } catch {
    // ignore corrupt cache
  }
  return null;
}

function writeReceiptsCache(data) {
  const entry = { fetchedAt: Date.now(), data };
  receiptsMemoryCache = entry;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RECEIPTS_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Fetches 92 past days + 3 forecast days of hourly Baramati Central air-quality
 * metrics for "the receipts". Cached for 1 hour separately from the 60 s live poll.
 * Missing values stay null (gaps), never 0.
 */
export async function fetchReceiptsTelemetry({ force = false } = {}) {
  if (!force) {
    const cached = readReceiptsCache();
    if (cached) return { ...cached, fromCache: true, error: null };
  }

  const central = BARAMATI_STATIONS[0];
  const hourlyFields = [
    "us_aqi",
    "us_aqi_pm2_5",
    "us_aqi_pm10",
    "us_aqi_nitrogen_dioxide",
    "us_aqi_ozone",
    "us_aqi_sulphur_dioxide",
    "us_aqi_carbon_monoxide",
    "pm2_5",
    "pm10",
  ].join(",");

  const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${central.latitude}&longitude=${central.longitude}&hourly=${hourlyFields}&past_days=92&forecast_days=3&timezone=Asia/Kolkata`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`Open-Meteo receipts HTTP ${res.status}`);
    const json = await res.json();
    const h = json?.hourly;
    if (!h?.time?.length) throw new Error("Empty Open-Meteo receipts response");

    const nowMs = Date.now();
    let nowIndex = 0;
    let bestDiff = Infinity;

    const rows = h.time.map((localTime, i) => {
      const iso = new Date(`${localTime}:00+05:30`).toISOString();
      const ms = new Date(iso).getTime();
      const diff = Math.abs(ms - nowMs);
      if (diff < bestDiff) {
        bestDiff = diff;
        nowIndex = i;
      }
      const dateKey = localTime.slice(0, 10);
      const hour = Number(localTime.slice(11, 13)) || 0;
      const usAqiRaw = toNullableNumber(h.us_aqi?.[i]);
      return {
        index: i,
        localTime,
        dateKey,
        hour,
        iso,
        ms,
        isForecast: ms > nowMs + 30 * 60 * 1000,
        us_aqi: usAqiRaw === null ? null : Math.round(usAqiRaw),
        us_aqi_pm2_5: toNullableNumber(h.us_aqi_pm2_5?.[i]),
        us_aqi_pm10: toNullableNumber(h.us_aqi_pm10?.[i]),
        us_aqi_nitrogen_dioxide: toNullableNumber(h.us_aqi_nitrogen_dioxide?.[i]),
        us_aqi_ozone: toNullableNumber(h.us_aqi_ozone?.[i]),
        us_aqi_sulphur_dioxide: toNullableNumber(h.us_aqi_sulphur_dioxide?.[i]),
        us_aqi_carbon_monoxide: toNullableNumber(h.us_aqi_carbon_monoxide?.[i]),
        pm2_5: toNullableNumber(h.pm2_5?.[i]),
        pm10: toNullableNumber(h.pm10?.[i]),
      };
    });

    const data = {
      station: central.name,
      rows,
      nowIndex,
      fetchedAt: new Date().toISOString(),
      source: "Open-Meteo Air Quality API (CAMS ~45 km grid)",
    };
    writeReceiptsCache(data);
    return { ...data, fromCache: false, error: null };
  } catch (err) {
    return {
      station: central.name,
      rows: [],
      nowIndex: 0,
      fetchedAt: null,
      source: null,
      fromCache: false,
      error: err.message || "Could not load 90-day receipts data",
    };
  }
}

export async function predictAnomaly(payload) {
  const response = await fetch(`${API_BASE_URL}/api/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) {
    throw new Error("Baramati-validated anomaly model is not available yet.");
  }
  return response.json();
}

export async function scorePilot(pollutants) {
  const response = await fetch(`${API_BASE_URL}/api/ml/pilot/score`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pollutants }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    let detail = `Pilot API HTTP ${response.status}`;
    try {
      const body = await response.json();
      detail = body.detail || detail;
    } catch {
      /* Ignore non-JSON error responses. */
    }
    throw new Error(typeof detail === "string" ? detail : "Pilot scoring request failed");
  }
  return response.json();
}
