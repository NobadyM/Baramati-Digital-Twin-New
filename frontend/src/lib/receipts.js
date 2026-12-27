// Pure data helpers for "the receipts" screen.
// Strict rule: missing values stay null (gaps), NEVER coerced to 0.

import { getAqiTheme } from "./aqi";

export const RECEIPTS_LIMITS = {
  who: {
    key: "who",
    label: "WHO 2021 (24 h)",
    pm25: 15,
    pm10: 45,
    note: "WHO 2021 24-hour guideline levels (PM2.5: 15 µg/m³, PM10: 45 µg/m³).",
  },
  india: {
    key: "india",
    label: "India 24 h",
    pm25: 60,
    pm10: 100,
    note: "India CPCB 24-hour NAAQS benchmarks (PM2.5: 60 µg/m³, PM10: 100 µg/m³).",
  },
};

export const DRIVER_META = [
  { key: "us_aqi_pm2_5", label: "pm2.5", fullName: "fine particles" },
  { key: "us_aqi_pm10", label: "pm10", fullName: "coarse dust" },
  { key: "us_aqi_ozone", label: "o3", fullName: "ground ozone" },
  { key: "us_aqi_nitrogen_dioxide", label: "no2", fullName: "nitrogen dioxide" },
  { key: "us_aqi_sulphur_dioxide", label: "so2", fullName: "sulphur dioxide" },
  { key: "us_aqi_carbon_monoxide", label: "co", fullName: "carbon monoxide" },
];

export const BLOCK_LABELS = [
  "00–03",
  "03–06",
  "06–09",
  "09–12",
  "12–15",
  "15–18",
  "18–21",
  "21–24",
];

export function toFiniteOrNull(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function meanOrNull(arr) {
  const valid = arr.filter((v) => v !== null && v !== undefined && Number.isFinite(v));
  if (!valid.length) return null;
  return Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10;
}

export function formatIstShortDate(dateKey) {
  // dateKey: "YYYY-MM-DD"
  if (!dateKey) return "—";
  const d = new Date(`${dateKey}T12:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d
    .toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
    })
    .toLowerCase();
}

export function formatIstDateTime(iso) {
  if (!iso) return "no time";
  const d = new Date(iso);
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

export function formatIstCompactTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d
    .toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      hour: "numeric",
      hour12: true,
    })
    .toLowerCase();
}

/** Find the closest hourly row index for a target ISO timestamp. */
export function findNearestRowIndex(rows, targetIso) {
  if (!rows?.length || !targetIso) return -1;
  const targetMs = new Date(targetIso).getTime();
  if (Number.isNaN(targetMs)) return -1;
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < rows.length; i += 1) {
    const diff = Math.abs(rows[i].ms - targetMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/** 1. "what's next": past 48h solid, next 72h dashed */
export function buildWhatsNextData(rows, nowIndex) {
  if (!rows?.length) {
    return {
      points: [],
      nowIso: null,
      maxAqi: 100,
      takeaway: "No hourly forecast data is available yet.",
    };
  }
  const safeNow = Math.max(0, Math.min(rows.length - 1, nowIndex));
  const start = Math.max(0, safeNow - 48);
  const end = Math.min(rows.length - 1, safeNow + 72);

  const points = [];
  let maxVal = 0;
  let peakForecast = null;

  for (let i = start; i <= end; i += 1) {
    const row = rows[i];
    const aqi = row.us_aqi;
    if (aqi !== null && aqi > maxVal) maxVal = aqi;
    if (i > safeNow && aqi !== null) {
      if (!peakForecast || aqi > peakForecast.value) {
        peakForecast = { value: aqi, iso: row.iso, localTime: row.localTime };
      }
    }
    points.push({
      iso: row.iso,
      ms: row.ms,
      localTime: row.localTime,
      label: formatIstCompactTime(row.iso),
      // Bridge at `safeNow` so solid and dashed lines connect smoothly without gaps when valid
      pastAqi: i <= safeNow ? aqi : null,
      forecastAqi: i >= safeNow ? aqi : null,
      us_aqi: aqi,
      isForecast: i > safeNow,
      isNow: i === safeNow,
    });
  }

  const nowRow = rows[safeNow];
  let takeaway = "Hourly modelled US AQI trend across the past 48 hours and next 72 hours.";
  if (peakForecast && nowRow?.us_aqi !== null) {
    const diff = Math.round(peakForecast.value - nowRow.us_aqi);
    const band = getAqiTheme(peakForecast.value);
    if (diff > 8) {
      takeaway = `Forecast peaks at ${Math.round(peakForecast.value)} (${band.label}) around ${formatIstDateTime(peakForecast.iso)}, up ${diff} from now.`;
    } else if (diff < -8) {
      takeaway = `Forecast stays lower than now, topping out at ${Math.round(peakForecast.value)} (${band.label}) around ${formatIstDateTime(peakForecast.iso)}.`;
    } else {
      takeaway = `Air looks steady for the next 72 hours, peaking near ${Math.round(peakForecast.value)} (${band.label}) around ${formatIstDateTime(peakForecast.iso)}.`;
    }
  } else if (peakForecast) {
    const band = getAqiTheme(peakForecast.value);
    takeaway = `Forecast peaks at ${Math.round(peakForecast.value)} (${band.label}) around ${formatIstDateTime(peakForecast.iso)}.`;
  }

  return {
    points,
    nowLabel: nowRow ? formatIstCompactTime(nowRow.iso) : null,
    nowIso: nowRow?.iso || null,
    maxAqi: Math.max(100, Math.ceil((maxVal + 20) / 50) * 50),
    takeaway,
  };
}

/** 2. "what's driving it": 6 pollutant AQI sub-indices, sorted biggest first */
export function buildDriversData(row) {
  if (!row) {
    return {
      items: [],
      scaleMax: 100,
      topDriver: null,
      takeaway: "Select an hour to see which pollutant drives the US AQI.",
    };
  }
  const items = DRIVER_META.map((m) => {
    const val = row[m.key] ?? null;
    const band = getAqiTheme(val);
    return {
      key: m.key,
      label: m.label,
      fullName: m.fullName,
      value: val,
      category: band.label,
      band,
    };
  }).sort((a, b) => {
    if (a.value === null && b.value === null) return 0;
    if (a.value === null) return 1;
    if (b.value === null) return -1;
    return b.value - a.value;
  });

  const valid = items.filter((it) => it.value !== null);
  const topDriver = valid[0] || null;
  const maxVal = topDriver ? topDriver.value : 0;
  const scaleMax = Math.max(100, Math.ceil((maxVal + 15) / 50) * 50);

  let takeaway = "Pollutant sub-index breakdown is unavailable for this hour.";
  if (topDriver) {
    const second = valid[1];
    if (second && second.value !== null) {
      takeaway = `${topDriver.label} is the main driver at ${Math.round(topDriver.value)} US AQI (${topDriver.category}), ahead of ${second.label} (${Math.round(second.value)}).`;
    } else {
      takeaway = `${topDriver.label} is the main driver at ${Math.round(topDriver.value)} US AQI (${topDriver.category}).`;
    }
  }

  return { items, scaleMax, topDriver, takeaway };
}

/** 3. "worst time of day": 14 days × 8 three-hour blocks of PM2.5 (µg/m³) */
export function buildTimeOfDayHeatmap(rows, nowIndex) {
  if (!rows?.length) {
    return { days: [], cells: [], maxPm25: 0, takeaway: "No PM2.5 history available." };
  }
  const safeNow = Math.max(0, Math.min(rows.length - 1, nowIndex));
  const byDayBlock = new Map();
  const seenDays = [];
  const seenSet = new Set();

  for (let i = 0; i <= safeNow; i += 1) {
    const row = rows[i];
    const dateKey = row.dateKey;
    const blockIdx = Math.floor(row.hour / 3);
    if (!seenSet.has(dateKey)) {
      seenSet.add(dateKey);
      seenDays.push(dateKey);
    }
    const key = `${dateKey}_${blockIdx}`;
    if (!byDayBlock.has(key)) byDayBlock.set(key, { vals: [], sampleIso: row.iso });
    if (row.pm2_5 !== null) byDayBlock.get(key).vals.push(row.pm2_5);
    byDayBlock.get(key).sampleIso = row.iso;
  }

  const last14 = seenDays.slice(-14);
  const cells = [];
  let maxPm25 = 0;
  const blockTotals = Array.from({ length: 8 }, () => []);

  last14.forEach((dateKey, dIdx) => {
    for (let bIdx = 0; bIdx < 8; bIdx += 1) {
      const bucket = byDayBlock.get(`${dateKey}_${bIdx}`);
      const avg = bucket ? meanOrNull(bucket.vals) : null;
      if (avg !== null) {
        if (avg > maxPm25) maxPm25 = avg;
        blockTotals[bIdx].push(avg);
      }
      cells.push({
        id: `${dateKey}_${bIdx}`,
        dateKey,
        dayLabel: formatIstShortDate(dateKey),
        dayIndex: dIdx,
        blockIndex: bIdx,
        blockLabel: BLOCK_LABELS[bIdx],
        value: avg,
        iso: bucket?.sampleIso || `${dateKey}T${String(bIdx * 3 + 1).padStart(2, "0")}:00:00+05:30`,
      });
    }
  });

  // Compute plain takeaway: worst average 3-hour window across the 14 days
  let worstBlock = null;
  let cleanestBlock = null;
  for (let bIdx = 0; bIdx < 8; bIdx += 1) {
    const m = meanOrNull(blockTotals[bIdx]);
    if (m === null) continue;
    if (!worstBlock || m > worstBlock.avg) worstBlock = { label: BLOCK_LABELS[bIdx], avg: m };
    if (!cleanestBlock || m < cleanestBlock.avg) cleanestBlock = { label: BLOCK_LABELS[bIdx], avg: m };
  }

  let takeaway = "Not enough PM2.5 data in the past 14 days to compare times of day.";
  if (worstBlock && cleanestBlock) {
    takeaway = `Over the last 14 days, PM2.5 averaged highest from ${worstBlock.label} IST (${worstBlock.avg} µg/m³) and lowest from ${cleanestBlock.label} IST (${cleanestBlock.avg} µg/m³).`;
  }

  return {
    days: last14.map((dk) => ({ key: dk, label: formatIstShortDate(dk) })),
    cells,
    maxPm25: maxPm25 || 1,
    takeaway,
  };
}

/** 4. "last 90 days": daily average of hourly US AQI */
export function buildDailySeries(rows, nowIndex) {
  if (!rows?.length) {
    return {
      days90: [],
      calendarTakeaway: "No 90-day history available.",
      limitsTakeaway: "No daily PM2.5 / PM10 averages available.",
    };
  }
  const safeNow = Math.max(0, Math.min(rows.length - 1, nowIndex));
  const map = new Map();
  const order = [];

  for (let i = 0; i <= safeNow; i += 1) {
    const row = rows[i];
    if (!map.has(row.dateKey)) {
      order.push(row.dateKey);
      map.set(row.dateKey, {
        dateKey: row.dateKey,
        aqiVals: [],
        pm25Vals: [],
        pm10Vals: [],
        midIso: row.iso,
      });
    }
    const bucket = map.get(row.dateKey);
    if (row.us_aqi !== null) bucket.aqiVals.push(row.us_aqi);
    if (row.pm2_5 !== null) bucket.pm25Vals.push(row.pm2_5);
    if (row.pm10 !== null) bucket.pm10Vals.push(row.pm10);
    if (row.hour === 12) bucket.midIso = row.iso;
  }

  const days90 = order.slice(-90).map((dk) => {
    const b = map.get(dk);
    const avgAqiRaw = meanOrNull(b.aqiVals);
    const avgAqi = avgAqiRaw === null ? null : Math.round(avgAqiRaw);
    const band = getAqiTheme(avgAqi);
    return {
      dateKey: dk,
      label: formatIstShortDate(dk),
      avgAqi,
      category: band.label,
      band,
      pm25: meanOrNull(b.pm25Vals),
      pm10: meanOrNull(b.pm10Vals),
      midIso: b.midIso,
      weekday: new Date(`${dk}T12:00:00+05:30`).getDay(), // 0=Sun..6=Sat
    };
  });

  // 90-day takeaway
  const withAqi = days90.filter((d) => d.avgAqi !== null);
  let calendarTakeaway = "Daily average US AQI data is unavailable for the past 90 days.";
  if (withAqi.length > 0) {
    const counts = new Map();
    for (const d of withAqi) {
      counts.set(d.category, (counts.get(d.category) || 0) + 1);
    }
    const sortedCats = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    const top = sortedCats[0];
    const highest = withAqi.reduce((a, b) => (b.avgAqi > a.avgAqi ? b : a));
    calendarTakeaway = `${top[1]} of ${withAqi.length} days averaged ${top[0]}. Highest day was ${highest.label} at ${highest.avgAqi} US AQI.`;
  }

  return { days90, calendarTakeaway };
}

export function buildLimitsTakeaway(days, limitKey) {
  const cfg = RECEIPTS_LIMITS[limitKey] || RECEIPTS_LIMITS.who;
  const withPm25 = days.filter((d) => d.pm25 !== null);
  const withPm10 = days.filter((d) => d.pm10 !== null);
  if (!withPm25.length && !withPm10.length) {
    return "No daily PM2.5 or PM10 averages are available for this range.";
  }
  const over25 = withPm25.filter((d) => d.pm25 > cfg.pm25).length;
  const over10 = withPm10.filter((d) => d.pm10 > cfg.pm10).length;
  return `In this ${days.length}-day view, ${over25} of ${withPm25.length} days topped ${cfg.pm25} µg/m³ PM2.5 and ${over10} of ${withPm10.length} topped ${cfg.pm10} µg/m³ PM10 (${cfg.label}).`;
}

/** Build a clean RFC-4180 CSV download with blanks for missing values (never 0). */
export function buildReceiptsCsv(rows) {
  const header = [
    "timestamp_ist",
    "us_aqi",
    "us_aqi_pm2_5",
    "us_aqi_pm10",
    "us_aqi_nitrogen_dioxide",
    "us_aqi_ozone",
    "us_aqi_sulphur_dioxide",
    "us_aqi_carbon_monoxide",
    "pm2_5_ug_m3",
    "pm10_ug_m3",
  ];
  const cell = (v) => (v === null || v === undefined ? "" : String(v));
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push(
      [
        `${r.localTime}:00+05:30`,
        cell(r.us_aqi),
        cell(r.us_aqi_pm2_5),
        cell(r.us_aqi_pm10),
        cell(r.us_aqi_nitrogen_dioxide),
        cell(r.us_aqi_ozone),
        cell(r.us_aqi_sulphur_dioxide),
        cell(r.us_aqi_carbon_monoxide),
        cell(r.pm2_5),
        cell(r.pm10),
      ].join(",")
    );
  }
  return lines.join("\n");
}
