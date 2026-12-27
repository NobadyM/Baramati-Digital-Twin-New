import { Component, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import BlobSvgFallback from "./BlobSvgFallback";
import { needsBandRim, resolveCssToken } from "../lib/aqi";
import { supportsWebGL, useIsMobile } from "../lib/webgl";

class CanvasErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function createGrainTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const img = ctx.createImageData(size, size);
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(rand() * 255);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

function AirBlobMesh({
  aqi,
  theme,
  resolvedTheme,
  reducedMotion,
  targetRotRef,
  squishSignalRef,
  isMobile,
}) {
  const groupRef = useRef(null);
  const meshRef = useRef(null);
  const springRef = useRef({ scaleY: 1, velY: 0, lastSignal: 0 });
  const timeRef = useRef(0);

  const isUnavailable = aqi === null || aqi === undefined;
  const severity = isUnavailable ? 0 : Math.min(1, Math.max(0, Number(aqi) / 320));
  const hasRim = needsBandRim(theme, resolvedTheme);
  const isDark = resolvedTheme === "dark";

  const widthSegs = isMobile ? 48 : 64;
  const heightSegs = isMobile ? 36 : 48;

  const { geometry, basePositions } = useMemo(() => {
    const geo = new THREE.SphereGeometry(1.16, widthSegs, heightSegs);
    const pos = geo.attributes.position.array;
    const base = new Float32Array(pos.length);
    base.set(pos);
    return { geometry: geo, basePositions: base };
  }, [widthSegs, heightSegs]);

  const basePositionsRef = useRef(basePositions);
  useEffect(() => {
    basePositionsRef.current = basePositions;
  }, [basePositions]);

  const grainTexture = useMemo(() => createGrainTexture(), []);

  useEffect(() => {
    return () => {
      geometry.dispose();
      grainTexture?.dispose();
    };
  }, [geometry, grainTexture]);

  // Resolve exact band & interface colours straight from CSS custom properties
  const colors = useMemo(() => {
    void resolvedTheme;
    const bandColor = resolveCssToken(theme?.colorVar || "--aqi-unavailable");
    const rimColor = resolveCssToken("--text");
    const lightFill = resolveCssToken("--surface");
    const shadowBounce = resolveCssToken("--bg");
    return { bandColor, rimColor, lightFill, shadowBounce };
  }, [theme?.colorVar, resolvedTheme]);

  useFrame((_, rawDelta) => {
    const group = groupRef.current;
    const mesh = meshRef.current;
    if (!group || !mesh) return;
    const dt = Math.min(rawDelta, 0.05);

    if (!isUnavailable && !reducedMotion) {
      timeRef.current += dt * (0.65 + severity * 2.2);
    }
    const t = timeRef.current;

    if (squishSignalRef.current !== springRef.current.lastSignal) {
      springRef.current.lastSignal = squishSignalRef.current;
      springRef.current.velY -= 7.2;
    }

    const sp = springRef.current;
    const stiffness = 190;
    const damping = 13;
    const accel = stiffness * (1 - sp.scaleY) - damping * sp.velY;
    sp.velY += accel * dt;
    sp.scaleY = Math.min(1.38, Math.max(0.58, sp.scaleY + sp.velY * dt));
    const xzScale = 1 / Math.sqrt(Math.max(0.55, sp.scaleY));

    const breathe =
      isUnavailable || reducedMotion
        ? 0
        : Math.sin(t * 1.15) * (0.022 + severity * 0.032);

    const jitterAmt =
      isUnavailable || reducedMotion || severity < 0.32
        ? 0
        : (severity - 0.32) * 0.05;
    const jx = jitterAmt ? Math.sin(t * 21.3) * jitterAmt : 0;
    const jy = jitterAmt ? Math.cos(t * 17.7) * jitterAmt : 0;

    group.scale.set(
      xzScale * (1 + breathe),
      sp.scaleY * (1 - breathe * 0.5),
      xzScale * (1 + breathe)
    );
    group.position.set(jx, jy, 0);

    const gentleSpin = isUnavailable || reducedMotion ? 0 : dt * (0.16 + severity * 0.14);
    targetRotRef.current.y += gentleSpin;
    group.rotation.x += (targetRotRef.current.x - group.rotation.x) * Math.min(1, dt * 10);
    group.rotation.y += (targetRotRef.current.y - group.rotation.y) * Math.min(1, dt * 10);

    const liveGeo = mesh.geometry;
    const posAttr = liveGeo.attributes.position;
    const arr = posAttr.array;
    const base = basePositionsRef.current;
    const lumpAmp = isUnavailable ? 0 : 0.035 + severity * 0.24;
    const freq = 1.8 + severity * 2.1;
    const highFreq = severity > 0.42 ? (severity - 0.42) * 0.095 : 0;

    for (let i = 0; i < arr.length; i += 3) {
      const bx = base[i];
      const by = base[i + 1];
      const bz = base[i + 2];

      let disp = 0;
      if (!isUnavailable) {
        const n1 = Math.sin(bx * freq + t * 0.85) * Math.cos(by * freq - t * 0.65);
        const n2 = Math.sin(bz * (freq * 1.1) + t * 1.05) * Math.cos(bx * freq + bz);
        const n3 = highFreq ? Math.sin((bx + by - bz) * 6.0 + t * 4.8) * highFreq : 0;
        disp = (n1 * 0.58 + n2 * 0.42) * lumpAmp + n3;
      }

      const scale = 1 + disp;
      arr[i] = bx * scale;
      arr[i + 1] = by * scale;
      arr[i + 2] = bz * scale;
    }

    posAttr.needsUpdate = true;
    liveGeo.computeVertexNormals();
  });

  const roughness = isUnavailable ? 0.88 : 0.42 + severity * 0.46;
  const bumpScale = isUnavailable ? 0 : severity * 0.075;

  return (
    <group>
      {/* Separate calibrated lighting for light vs dark mode (no tone mapping shift via Canvas flat) */}
      {isDark ? (
        <>
          <ambientLight intensity={1.55} />
          <directionalLight position={[4, 5, 6]} intensity={0.75} color={colors.lightFill} />
          <directionalLight position={[-4, -3, 3]} intensity={0.45} color={colors.rimColor} />
        </>
      ) : (
        <>
          <ambientLight intensity={1.65} />
          <directionalLight position={[4, 5, 6]} intensity={0.65} color={colors.lightFill} />
          <directionalLight position={[-4, -3, 3]} intensity={0.25} color={colors.shadowBounce} />
        </>
      )}

      <group ref={groupRef}>
        <mesh ref={meshRef} geometry={geometry}>
          <meshStandardMaterial
            color={colors.bandColor}
            emissive={colors.bandColor}
            emissiveIntensity={0.22}
            roughness={roughness}
            metalness={0}
            bumpMap={grainTexture}
            bumpScale={bumpScale}
          />
        </mesh>

        {/* Crisp 2px-style --text rim for green/yellow/orange (light) and purple/maroon (dark) */}
        {hasRim && (
          <mesh geometry={geometry} scale={1.032}>
            <meshBasicMaterial color={colors.rimColor} side={THREE.BackSide} />
          </mesh>
        )}
      </group>
    </group>
  );
}

export default function AirBlobScene({
  aqi,
  theme,
  resolvedTheme = "light",
  reducedMotion,
  active = true,
  label = "interactive 3d air blob",
  className = "h-60 w-60 sm:h-72 sm:w-72 md:h-96 md:w-96",
}) {
  const isMobile = useIsMobile();
  const [contextLost, setContextLost] = useState(false);
  const [svgSquish, setSvgSquish] = useState(1);

  const dragRef = useRef({ active: false, lastX: 0, lastY: 0, moved: false });
  const targetRotRef = useRef({ x: 0.14, y: -0.25 });
  const squishSignalRef = useRef(0);

  const canWebGL = useMemo(() => supportsWebGL(), []);
  const useFallback = !canWebGL || contextLost || !active;

  const triggerSquish = () => {
    squishSignalRef.current += 1;
    if (useFallback) {
      setSvgSquish(0.76);
      window.setTimeout(() => setSvgSquish(1), 210);
    }
  };

  const handlePointerDown = (e) => {
    dragRef.current = {
      active: true,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragRef.current.moved = true;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    targetRotRef.current.y += dx * 0.012;
    targetRotRef.current.x = Math.max(-1.1, Math.min(1.1, targetRotRef.current.x + dy * 0.01));
  };

  const handlePointerUp = () => {
    if (dragRef.current.active && !dragRef.current.moved) {
      triggerSquish();
    }
    dragRef.current.active = false;
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      triggerSquish();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      targetRotRef.current.y -= 0.45;
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      targetRotRef.current.y += 0.45;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      targetRotRef.current.x = Math.max(-1.1, targetRotRef.current.x - 0.35);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      targetRotRef.current.x = Math.min(1.1, targetRotRef.current.x + 0.35);
    }
  };

  const fallbackEl = (
    <BlobSvgFallback
      aqi={aqi}
      theme={theme}
      resolvedTheme={resolvedTheme}
      squish={svgSquish}
    />
  );

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${label}. Drag or use arrow keys to spin. Tap, Enter, or Space to squish.`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={`relative touch-none cursor-grab select-none rounded-full active:cursor-grabbing ${className}`}
    >
      {useFallback ? (
        fallbackEl
      ) : (
        <CanvasErrorBoundary fallback={fallbackEl}>
          <Canvas
            flat
            dpr={isMobile ? [1, 1.5] : [1, 2]}
            camera={{ position: [0, 0, 3.85], fov: 42 }}
            gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
            onCreated={({ gl }) => {
              const canvas = gl.domElement;
              const onLost = (ev) => {
                ev.preventDefault();
                setContextLost(true);
              };
              canvas.addEventListener("webglcontextlost", onLost, false);
            }}
          >
            <AirBlobMesh
              aqi={aqi}
              theme={theme}
              resolvedTheme={resolvedTheme}
              reducedMotion={reducedMotion}
              targetRotRef={targetRotRef}
              squishSignalRef={squishSignalRef}
              isMobile={isMobile}
            />
          </Canvas>
        </CanvasErrorBoundary>
      )}
    </div>
  );
}
