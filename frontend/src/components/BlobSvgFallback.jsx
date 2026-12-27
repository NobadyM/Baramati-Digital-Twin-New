import { needsBandRim } from "../lib/aqi";

// Crisp static SVG fallback used when WebGL is unavailable or inactive.
export default function BlobSvgFallback({ aqi, theme, resolvedTheme = "light", squish = 1 }) {
  const isUnavailable = aqi === null || aqi === undefined;
  const severity = isUnavailable ? 0 : Math.min(1, Math.max(0, Number(aqi) / 300));
  const lump = isUnavailable ? 0 : severity * 14;

  const points = 16;
  const coords = [];
  for (let i = 0; i < points; i += 1) {
    const angle = (i / points) * Math.PI * 2;
    const wave =
      Math.sin(angle * 3 + 0.4) * lump * 0.6 +
      Math.cos(angle * 5 - 0.9) * lump * 0.45;
    const r = 74 + wave;
    coords.push([120 + Math.cos(angle) * r, 120 + Math.sin(angle) * r]);
  }

  let d = "";
  for (let i = 0; i < points; i += 1) {
    const curr = coords[i];
    const next = coords[(i + 1) % points];
    const midX = (curr[0] + next[0]) / 2;
    const midY = (curr[1] + next[1]) / 2;
    if (i === 0) {
      const prev = coords[points - 1];
      d += `M ${(prev[0] + curr[0]) / 2} ${(prev[1] + curr[1]) / 2} `;
    }
    d += `Q ${curr[0]} ${curr[1]} ${midX} ${midY} `;
  }
  d += "Z";

  const hasRim = needsBandRim(theme, resolvedTheme);

  return (
    <svg
      viewBox="0 0 240 240"
      className="h-full w-full select-none"
      style={{
        transform: `scale(${1 + (1 - squish) * 0.25}, ${squish})`,
        transition: "transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1)",
      }}
      aria-hidden="true"
    >
      <path
        d={d}
        fill={theme?.bg || "var(--aqi-unavailable)"}
        stroke={hasRim ? "var(--text)" : "none"}
        strokeWidth={hasRim ? 3.2 : 0}
        strokeLinejoin="round"
      />
      <ellipse
        cx="96"
        cy="92"
        rx="20"
        ry="11"
        fill="var(--surface)"
        opacity={isUnavailable ? 0.22 : 0.28}
        transform="rotate(-24 96 92)"
      />
      <circle
        cx="132"
        cy="104"
        r="5"
        fill="var(--surface)"
        opacity={isUnavailable ? 0.16 : 0.22}
      />
    </svg>
  );
}
