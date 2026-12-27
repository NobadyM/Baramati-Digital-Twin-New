import { Component, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { POLLUTANTS, formatPollutantValue } from "../lib/pollutants";
import { needsBandRim, resolveCssToken } from "../lib/aqi";
import { supportsWebGL, useIsMobile } from "../lib/webgl";

class ShapesErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function ratioToScale(pollutant, rawVal) {
  const val = formatPollutantValue(pollutant.key, rawVal);
  if (val === null) return 0.58;
  const ratio = Math.max(0, val / pollutant.reference);
  return Math.max(0.55, Math.min(1.42, 0.55 + ratio * 0.52));
}

function PollutantShapeMesh({
  pollutant,
  value,
  basePosition,
  selected,
  anySelected,
  onSelect,
  colors,
  hasRim,
  reducedMotion,
  index,
}) {
  const groupRef = useRef(null);
  const scaleFactor = ratioToScale(pollutant, value);

  const geometry = useMemo(() => {
    switch (pollutant.shape) {
      case "sphere":
        return new THREE.SphereGeometry(0.52, 32, 24);
      case "dodecahedron":
        return new THREE.DodecahedronGeometry(0.54, 0);
      case "box":
        return new THREE.BoxGeometry(0.76, 0.76, 0.76);
      case "octahedron":
        return new THREE.OctahedronGeometry(0.58, 0);
      case "torus":
        return new THREE.TorusGeometry(0.42, 0.19, 20, 36);
      case "icosahedron":
      default:
        return new THREE.IcosahedronGeometry(0.56, 0);
    }
  }, [pollutant.shape]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  const fillColor = selected ? colors.accentColor : colors.bandColor;
  const showRim = selected ? false : hasRim;

  useFrame((state, rawDelta) => {
    const group = groupRef.current;
    if (!group) return;
    const dt = Math.min(rawDelta, 0.05);
    const t = state.clock.getElapsedTime();

    const tx = selected ? 0 : basePosition[0];
    const ty = selected ? 0.1 : basePosition[1];
    const tz = selected ? 1.8 : anySelected ? -0.9 : basePosition[2];
    const targetS = selected ? scaleFactor * 1.18 : anySelected ? scaleFactor * 0.62 : scaleFactor;

    if (reducedMotion) {
      group.position.set(tx, ty, tz);
      group.scale.setScalar(targetS);
    } else {
      const floatY = Math.sin(t * 1.1 + index * 0.9) * (selected ? 0.08 : 0.06);
      group.position.x += (tx - group.position.x) * Math.min(1, dt * 8);
      group.position.y += (ty + floatY - group.position.y) * Math.min(1, dt * 8);
      group.position.z += (tz - group.position.z) * Math.min(1, dt * 8);
      const curS = group.scale.x + (targetS - group.scale.x) * Math.min(1, dt * 8);
      group.scale.setScalar(curS);
      group.rotation.y += dt * (selected ? 0.85 : 0.25 + index * 0.04);
      group.rotation.x += dt * (selected ? 0.35 : 0.08);
    }
  });

  return (
    <group
      ref={groupRef}
      position={basePosition}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(pollutant.key);
      }}
    >
      <mesh geometry={geometry}>
        <meshStandardMaterial
          color={fillColor}
          emissive={fillColor}
          emissiveIntensity={0.24}
          roughness={selected ? 0.34 : 0.45}
          metalness={0}
        />
      </mesh>
      {showRim && (
        <mesh geometry={geometry} scale={1.06}>
          <meshBasicMaterial color={colors.rimColor} side={THREE.BackSide} />
        </mesh>
      )}
    </group>
  );
}

function ShapesSvgFallback({ pollutants, selectedKey, onSelect, theme, resolvedTheme }) {
  const hasRim = needsBandRim(theme, resolvedTheme);

  return (
    <div className="grid h-full w-full grid-cols-3 place-items-center gap-3 p-4">
      {POLLUTANTS.map((p) => {
        const s = ratioToScale(p, pollutants?.[p.key]);
        const r = Math.round(24 * s);
        const isSel = selectedKey === p.key;
        const fill = isSel ? "var(--accent)" : theme?.bg || "var(--aqi-unavailable)";
        const stroke = isSel ? "none" : hasRim ? "var(--text)" : "none";
        return (
          <button
            key={p.key}
            type="button"
            onClick={() => onSelect(p.key)}
            className="flex flex-col items-center gap-1 rounded-2xl p-2 cursor-pointer border-0"
            style={{ backgroundColor: isSel ? "var(--control-hover)" : "transparent" }}
            aria-label={`select ${p.label}`}
          >
            <svg viewBox="0 0 80 80" className="h-16 w-16">
              {p.shape === "box" ? (
                <rect
                  x={40 - r * 0.8}
                  y={40 - r * 0.8}
                  width={r * 1.6}
                  height={r * 1.6}
                  rx="6"
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={hasRim ? 2.5 : 0}
                />
              ) : p.shape === "torus" ? (
                <circle
                  cx="40"
                  cy="40"
                  r={r * 0.78}
                  fill="none"
                  stroke={isSel ? "var(--accent)" : hasRim ? "var(--text)" : fill}
                  strokeWidth="9"
                />
              ) : p.shape === "octahedron" ? (
                <polygon
                  points={`40,${40 - r} ${40 + r},40 40,${40 + r} ${40 - r},40`}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={hasRim ? 2.5 : 0}
                />
              ) : (
                <circle
                  cx="40"
                  cy="40"
                  r={r * 0.85}
                  fill={fill}
                  stroke={stroke}
                  strokeWidth={hasRim ? 2.5 : 0}
                />
              )}
            </svg>
            <span className="text-xs font-bold lowercase text-text">{p.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function PollutantShapesScene({
  pollutants = {},
  selectedKey = null,
  onSelect,
  theme,
  resolvedTheme = "light",
  reducedMotion = false,
  active = false,
}) {
  const isMobile = useIsMobile();
  const [contextLost, setContextLost] = useState(false);
  const canWebGL = useMemo(() => supportsWebGL(), []);
  const isDark = resolvedTheme === "dark";
  const hasRim = needsBandRim(theme, resolvedTheme);

  const colors = useMemo(() => {
    void resolvedTheme;
    return {
      bandColor: resolveCssToken(theme?.colorVar || "--aqi-unavailable"),
      accentColor: resolveCssToken("--accent"),
      rimColor: resolveCssToken("--text"),
      lightFill: resolveCssToken("--surface"),
      shadowBounce: resolveCssToken("--bg"),
    };
  }, [theme?.colorVar, resolvedTheme]);

  const positions = useMemo(() => {
    if (isMobile) {
      return [
        [-1.12, 0.92, 0],
        [0, 0.92, 0],
        [1.12, 0.92, 0],
        [-1.12, -0.92, 0],
        [0, -0.92, 0],
        [1.12, -0.92, 0],
      ];
    }
    return [
      [-4.1, 0.2, 0],
      [-2.45, -0.15, 0],
      [-0.82, 0.2, 0],
      [0.82, -0.15, 0],
      [2.45, 0.2, 0],
      [4.1, -0.15, 0],
    ];
  }, [isMobile]);

  const fallbackEl = (
    <ShapesSvgFallback
      pollutants={pollutants}
      selectedKey={selectedKey}
      onSelect={onSelect}
      theme={theme}
      resolvedTheme={resolvedTheme}
    />
  );

  if (!canWebGL || contextLost || !active) {
    return fallbackEl;
  }

  return (
    <ShapesErrorBoundary fallback={fallbackEl}>
      <div className="h-full w-full">
        <Canvas
          flat
          dpr={isMobile ? [1, 1.5] : [1, 2]}
          camera={{ position: [0, 0, isMobile ? 8.2 : 6.4], fov: 44 }}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          onPointerMissed={() => onSelect(null)}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener(
              "webglcontextlost",
              (e) => {
                e.preventDefault();
                setContextLost(true);
              },
              false
            );
          }}
        >
          {isDark ? (
            <>
              <ambientLight intensity={1.55} />
              <directionalLight position={[5, 6, 6]} intensity={0.75} color={colors.lightFill} />
              <directionalLight position={[-5, -3, 3]} intensity={0.45} color={colors.rimColor} />
            </>
          ) : (
            <>
              <ambientLight intensity={1.65} />
              <directionalLight position={[5, 6, 6]} intensity={0.65} color={colors.lightFill} />
              <directionalLight position={[-5, -3, 3]} intensity={0.25} color={colors.shadowBounce} />
            </>
          )}

          {POLLUTANTS.map((p, idx) => (
            <PollutantShapeMesh
              key={p.key}
              pollutant={p}
              value={pollutants?.[p.key]}
              basePosition={positions[idx]}
              selected={selectedKey === p.key}
              anySelected={selectedKey !== null}
              onSelect={(key) => onSelect(selectedKey === key ? null : key)}
              colors={colors}
              hasRim={hasRim}
              reducedMotion={reducedMotion}
              index={idx}
            />
          ))}
        </Canvas>
      </div>
    </ShapesErrorBoundary>
  );
}
