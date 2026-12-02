export interface PointerCapabilityOptions {
  reducedMotion: boolean;
  coarsePointer: boolean;
}

export interface HexNodeAnchor {
  cx: number;
  cy: number;
}

export interface HexPoint {
  x: number;
  y: number;
}

export interface HexNodeResponse {
  offsetX: number;
  offsetY: number;
  scale: number;
  intensity: number;
}

export interface ActivePortLink {
  fromIndex: number;
  toIndex: number;
  strength: number;
}

export interface PointerPortConnection {
  nodeIndex: number;
  strength: number;
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(min, value));
}

export function shouldEnableInteractivePointer(options: PointerCapabilityOptions): boolean {
  return !options.reducedMotion && !options.coarsePointer;
}

/**
 * Generates sparse staggered node centers with equilateral hexagonal symmetry (6 equidistant neighbors)
 * so miniature hexagon nodes and their dynamic connections feel airy and architectural.
 */
export function buildSparseHexNodeAnchors(
  width: number,
  height: number,
  spacing = 112
): HexNodeAnchor[] {
  if (width <= 0 || height <= 0 || spacing < 48) return [];

  const rowStep = Math.round(spacing * 0.866);
  const cols = Math.ceil(width / spacing) + 2;
  const rows = Math.ceil(height / rowStep) + 2;
  const anchors: HexNodeAnchor[] = [];

  for (let row = 0; row < rows; row++) {
    const xShift = row % 2 === 1 ? spacing * 0.5 : 0;
    const cy = row * rowStep;
    for (let col = 0; col < cols; col++) {
      const cx = col * spacing + xShift;
      anchors.push({
        cx: Number(cx.toFixed(2)),
        cy: Number(cy.toFixed(2)),
      });
    }
  }

  return anchors;
}

/**
 * Returns the 6 corner vertices of a pointy-top regular hexagon centered at (cx, cy).
 */
export function getPointyHexVertices(cx: number, cy: number, radius: number): HexPoint[] {
  const safeRadius = Math.max(0, radius);
  const vertices: HexPoint[] = [];
  for (let i = 0; i < 6; i++) {
    const angleRad = ((60 * i - 90) * Math.PI) / 180;
    vertices.push({
      x: Number((cx + safeRadius * Math.cos(angleRad)).toFixed(2)),
      y: Number((cy + safeRadius * Math.sin(angleRad)).toFixed(2)),
    });
  }
  return vertices;
}

/**
 * Computes subtle magnetic displacement, expansion scale, and glow intensity [0..1]
 * for a sparse hexagonal architecture node relative to the pointer.
 */
export function computeHexNodeResponse(
  cx: number,
  cy: number,
  pointerX: number,
  pointerY: number,
  influenceRadius = 250,
  maxDisplacement = 10
): HexNodeResponse {
  if (influenceRadius <= 0 || maxDisplacement < 0) {
    return { offsetX: 0, offsetY: 0, scale: 1, intensity: 0 };
  }

  const dx = pointerX - cx;
  const dy = pointerY - cy;
  const dist = Math.hypot(dx, dy);

  if (dist >= influenceRadius) {
    return { offsetX: 0, offsetY: 0, scale: 1, intensity: 0 };
  }

  const falloff = 1 - dist / influenceRadius;
  const intensity = clampNumber(Math.pow(falloff, 1.55), 0, 1);
  const scale = Number((1 + intensity * 0.34).toFixed(4));

  if (dist === 0) {
    return { offsetX: 0, offsetY: 0, scale, intensity: 1 };
  }

  const pull = Math.sin(falloff * Math.PI) * maxDisplacement;
  return {
    offsetX: Number(((dx / dist) * pull).toFixed(2)),
    offsetY: Number(((dy / dist) * pull).toFixed(2)),
    scale,
    intensity: Number(intensity.toFixed(3)),
  };
}

/**
 * Connects nearby hexagonal nodes in an airy Port & Adapter mesh when the pointer activates the region.
 */
export function findActivePortLinks(
  nodes: ReadonlyArray<{ x: number; y: number; intensity: number }>,
  maxDistance = 175,
  minPairMaxIntensity = 0.14
): ActivePortLink[] {
  if (maxDistance <= 0) return [];
  const links: ActivePortLink[] = [];

  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    if (a.intensity <= 0.02) continue;

    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      if (b.intensity <= 0.02) continue;

      if (Math.max(a.intensity, b.intensity) < minPairMaxIntensity) continue;

      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      if (dist > 0 && dist <= maxDistance) {
        const proximity = 1 - dist / maxDistance;
        const avgIntensity = (a.intensity + b.intensity) * 0.5;
        const strength = clampNumber(avgIntensity * (0.45 + 0.55 * proximity), 0, 1);
        if (strength > 0.04) {
          links.push({
            fromIndex: i,
            toIndex: j,
            strength: Number(strength.toFixed(3)),
          });
        }
      }
    }
  }

  return links;
}

/**
 * Finds the nearest hexagonal nodes around the live pointer position so dynamic Port lines
 * radiate from the cursor into the surrounding architectural mesh.
 */
export function findPointerConnections(
  nodes: ReadonlyArray<{ x: number; y: number }>,
  pointerX: number,
  pointerY: number,
  maxDistance = 195,
  maxCount = 6
): PointerPortConnection[] {
  if (maxDistance <= 0 || maxCount <= 0) return [];

  const candidates: Array<{ nodeIndex: number; dist: number; strength: number }> = [];
  for (let i = 0; i < nodes.length; i++) {
    const dist = Math.hypot(nodes[i].x - pointerX, nodes[i].y - pointerY);
    if (dist <= maxDistance) {
      const falloff = 1 - dist / maxDistance;
      const strength = clampNumber(Math.pow(falloff, 1.35), 0, 1);
      if (strength > 0.04) {
        candidates.push({
          nodeIndex: i,
          dist,
          strength: Number(strength.toFixed(3)),
        });
      }
    }
  }

  candidates.sort((a, b) => a.dist - b.dist);
  return candidates.slice(0, maxCount).map(({ nodeIndex, strength }) => ({
    nodeIndex,
    strength,
  }));
}
