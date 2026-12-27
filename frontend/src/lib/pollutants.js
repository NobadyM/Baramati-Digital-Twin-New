// Metadata for the 6 tracked pollutants.
// Reference levels are indicative 24h / 8h / 1h benchmarks (WHO / EPA / CPCB),
// used only to scale the 3D shapes and provide context—not regulatory compliance.

export const POLLUTANTS = [
  {
    key: "PM2.5",
    label: "pm2.5",
    fullName: "fine particles",
    unit: "µg/m³",
    reference: 35,
    sliderMax: 250,
    sliderStep: 1,
    shape: "sphere",
    meaning: "tiny particles under 2.5 microns that can travel deep into your lungs from smoke, traffic, and dust.",
    defaultSim: 28,
  },
  {
    key: "PM10",
    label: "pm10",
    fullName: "coarse dust",
    unit: "µg/m³",
    reference: 100,
    sliderMax: 450,
    sliderStep: 1,
    shape: "dodecahedron",
    meaning: "larger dust, pollen, and soil particles from roads, farming, and construction.",
    defaultSim: 62,
  },
  {
    key: "NO2",
    label: "no2",
    fullName: "nitrogen dioxide",
    unit: "µg/m³",
    reference: 80,
    sliderMax: 200,
    sliderStep: 1,
    shape: "box",
    meaning: "a gas mostly from vehicle exhaust and fuel burning that can irritate airways.",
    defaultSim: 18,
  },
  {
    key: "SO2",
    label: "so2",
    fullName: "sulphur dioxide",
    unit: "µg/m³",
    reference: 80,
    sliderMax: 150,
    sliderStep: 1,
    shape: "octahedron",
    meaning: "a sharp-smelling gas from coal, diesel, and industrial burning.",
    defaultSim: 8,
  },
  {
    key: "CO",
    label: "co",
    fullName: "carbon monoxide",
    unit: "mg/m³",
    reference: 4.0,
    sliderMax: 12.0,
    sliderStep: 0.1,
    shape: "torus",
    meaning: "an odourless gas from incomplete burning of fuel in engines and stoves.",
    defaultSim: 0.4,
  },
  {
    key: "O3",
    label: "o3",
    fullName: "ground ozone",
    unit: "µg/m³",
    reference: 100,
    sliderMax: 250,
    sliderStep: 1,
    shape: "icosahedron",
    meaning: "a gas formed near the ground when sunlight reacts with traffic and industrial fumes.",
    defaultSim: 64,
  },
];

export function formatPollutantValue(key, rawValue) {
  if (rawValue === null || rawValue === undefined || !Number.isFinite(Number(rawValue))) {
    return null;
  }
  const num = Number(rawValue);
  if (key === "CO") {
    return num > 15 ? Number((num / 1000).toFixed(2)) : Number(num.toFixed(2));
  }
  return Number(num.toFixed(1));
}
