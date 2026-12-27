import { Component, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { parseCssColorToRgb, resolveCssToken } from "../lib/aqi";
import { supportsWebGL, useIsMobile } from "../lib/webgl";

class HeatmapErrorBoundary extends Component {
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

function mixRgb(a, b, t) {
  return new THREE.Color().setRGB(
    (a[0] + (b[0] - a[0]) * t) / 255,
    (a[1] + (b[1] - a[1]) * t) / 255,
    (a[2] + (b[2] - a[2]) * t) / 255,
    THREE.SRGBColorSpace
  );
}

function InstancedHeatmap({
  cells,
  maxPm25,
  selectedCellId,
  onSelectCell,
  resolvedTheme,
  reducedMotion,
  dragRotRef,
}) {
  const groupRef = useRef(null);
  const meshRef = useRef(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const heightsRef = useRef(cells.map(() => 0.08));

  const colors = useMemo(() => {
    void resolvedTheme;
    return {
      accentRgb: parseCssColorToRgb(resolveCssToken("--accent")),
      surfaceRgb: parseCssColorToRgb(resolveCssToken("--surface")),
      bgRgb: parseCssColorToRgb(resolveCssToken("--bg")),
      textRgb: parseCssColorToRgb(resolveCssToken("--text")),
      lightFill: resolveCssToken("--surface"),
    };
  }, [resolvedTheme]);

  // Apply colours once when data/theme/selection changes
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const baseLow = resolvedTheme === "dark" ? colors.surfaceRgb : colors.bgRgb;
    for (let i = 0; i < cells.length; i += 1) {
      const c = cells[i];
      if (c.value === null) {
        mesh.setColorAt(i, mixRgb(baseLow, colors.surfaceRgb, 0.25));
      } else if (c.id === selectedCellId) {
        mesh.setColorAt(i, new THREE.Color().setRGB(
          colors.textRgb[0] / 255,
          colors.textRgb[1] / 255,
          colors.textRgb[2] / 255,
          THREE.SRGBColorSpace
        ));
      } else {
        const ratio = Math.min(1, Math.max(0, c.value / Math.max(1, maxPm25)));
        mesh.setColorAt(i, mixRgb(baseLow, colors.accentRgb, 0.16 + ratio * 0.84));
      }
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [cells, maxPm25, selectedCellId, resolvedTheme, colors]);

  // Animate height changes smoothly from old values to new (instant with reducedMotion)
  useFrame((_, rawDelta) => {
    const mesh = meshRef.current;
    const group = groupRef.current;
    if (!mesh || !group) return;
    const dt = Math.min(rawDelta, 0.05);

    group.rotation.y += (dragRotRef.current.y - group.rotation.y) * Math.min(1, dt * 8);
    group.rotation.x += (dragRotRef.current.x - group.rotation.x) * Math.min(1, dt * 8);

    const cols = 14;
    const rows = 8;
    const spacingX = 0.62;
    const spacingZ = 0.72;
    const offsetX = ((cols - 1) * spacingX) / 2;
    const offsetZ = ((rows - 1) * spacingZ) / 2;

    if (heightsRef.current.length !== cells.length) {
      heightsRef.current = cells.map(() => 0.08);
    }

    for (let i = 0; i < cells.length; i += 1) {
      const c = cells[i];
      const targetH =
        c.value === null ? 0.06 : 0.14 + Math.min(1, c.value / Math.max(1, maxPm25)) * 2.15;
      const curH = reducedMotion
        ? targetH
        : heightsRef.current[i] + (targetH - heightsRef.current[i]) * Math.min(1, dt * 9);
      heightsRef.current[i] = curH;

      const x = c.dayIndex * spacingX - offsetX;
      const z = c.blockIndex * spacingZ - offsetZ;
      dummy.position.set(x, curH / 2 - 0.55, z);
      dummy.scale.set(0.52, curH, 0.60);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  const handleClick = (e) => {
    e.stopPropagation();
    const id = e.instanceId;
    if (typeof id === "number" && cells[id]) {
      onSelectCell?.(cells[id]);
    }
  };

  return (
    <group>
      <ambientLight intensity={resolvedTheme === "dark" ? 1.45 : 1.55} />
      <directionalLight position={[6, 10, 6]} intensity={0.9} color={colors.lightFill} />
      <directionalLight position={[-6, 4, -4]} intensity={0.35} color={colors.lightFill} />
      <group ref={groupRef}>
        <instancedMesh
          ref={meshRef}
          args={[undefined, undefined, cells.length]}
          onClick={handleClick}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial roughness={0.48} metalness={0} />
        </instancedMesh>
      </group>
    </group>
  );
}

export default function ReceiptsHeatmap3D({
  cells = [],
  maxPm25 = 1,
  selectedCellId = null,
  onSelectCell,
  resolvedTheme = "light",
  reducedMotion = false,
  fallback,
}) {
  const isMobile = useIsMobile();
  const [contextLost, setContextLost] = useState(false);
  const canWebGL = useMemo(() => supportsWebGL(), []);
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0 });
  const dragRotRef = useRef({ x: 0.48, y: -0.32 });

  if (!canWebGL || contextLost || !cells.length) {
    return fallback;
  }

  return (
    <HeatmapErrorBoundary fallback={fallback}>
      <div
        className="h-[260px] w-full touch-none cursor-grab overflow-hidden rounded-2xl active:cursor-grabbing sm:h-[310px]"
        style={{ backgroundColor: "var(--control-bg)" }}
        aria-label="3d instanced pm2.5 heatmap. drag or use arrow keys to orbit. click a block to select that time."
        tabIndex={0}
        onPointerDown={(e) => {
          dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.lastX;
          const dy = e.clientY - dragRef.current.lastY;
          dragRef.current.lastX = e.clientX;
          dragRef.current.lastY = e.clientY;
          dragRotRef.current.y += dx * 0.01;
          dragRotRef.current.x = Math.max(0.18, Math.min(1.1, dragRotRef.current.x + dy * 0.008));
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") dragRotRef.current.y -= 0.25;
          else if (e.key === "ArrowRight") dragRotRef.current.y += 0.25;
          else if (e.key === "ArrowUp") dragRotRef.current.x = Math.min(1.1, dragRotRef.current.x + 0.15);
          else if (e.key === "ArrowDown") dragRotRef.current.x = Math.max(0.18, dragRotRef.current.x - 0.15);
        }}
      >
        <Canvas
          flat
          dpr={isMobile ? [1, 1.5] : [1, 2]}
          camera={{ position: [0, 3.2, 10.6], fov: 38 }}
          gl={{ antialias: true, alpha: true }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener(
              "webglcontextlost",
              (ev) => {
                ev.preventDefault();
                setContextLost(true);
              },
              false
            );
          }}
        >
          <InstancedHeatmap
            cells={cells}
            maxPm25={maxPm25}
            selectedCellId={selectedCellId}
            onSelectCell={onSelectCell}
            resolvedTheme={resolvedTheme}
            reducedMotion={reducedMotion}
            dragRotRef={dragRotRef}
          />
        </Canvas>
      </div>
    </HeatmapErrorBoundary>
  );
}
