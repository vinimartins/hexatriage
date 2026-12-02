import { useEffect, useRef, useState } from 'react';
import { ResolvedTheme } from '../utils/themeLogic';
import {
  buildSparseHexNodeAnchors,
  computeHexNodeResponse,
  findActivePortLinks,
  findPointerConnections,
  getPointyHexVertices,
  shouldEnableInteractivePointer,
} from '../utils/pointerEffectLogic';

interface InteractiveBackgroundLayerProps {
  resolvedTheme: ResolvedTheme;
}

interface SimHexNode {
  anchorX: number;
  anchorY: number;
  x: number;
  y: number;
  scale: number;
  intensity: number;
}

const NODE_SPACING = 112;
const BASE_HEX_RADIUS = 8;
const INFLUENCE_RADIUS = 250;
const MAX_DISPLACEMENT = 10;
const MAX_PORT_LINK_DISTANCE = 175;
const POINTER_RAY_RADIUS = 195;
const MAX_POINTER_RAYS = 6;

function strokeHexPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number
): void {
  const vertices = getPointyHexVertices(cx, cy, radius);
  if (vertices.length !== 6) return;

  ctx.beginPath();
  ctx.moveTo(vertices[0].x, vertices[0].y);
  for (let v = 1; v < 6; v++) {
    ctx.lineTo(vertices[v].x, vertices[v].y);
  }
  ctx.closePath();
}

export function InteractiveBackgroundLayer({ resolvedTheme }: InteractiveBackgroundLayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<ResolvedTheme>(resolvedTheme);
  const [interactiveEnabled, setInteractiveEnabled] = useState(true);

  useEffect(() => {
    themeRef.current = resolvedTheme;
  }, [resolvedTheme]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const coarsePointerQuery = window.matchMedia?.('(pointer: coarse)');

    const syncCapability = () => {
      const enabled = shouldEnableInteractivePointer({
        reducedMotion: Boolean(reducedMotionQuery?.matches),
        coarsePointer: Boolean(coarsePointerQuery?.matches),
      });
      setInteractiveEnabled(enabled);
      if (!enabled) {
        document.documentElement.dataset.bgPointerActive = 'false';
        document.documentElement.dataset.bgNearbyNodes = '0';
      }
    };

    syncCapability();
    reducedMotionQuery?.addEventListener?.('change', syncCapability);
    coarsePointerQuery?.addEventListener?.('change', syncCapability);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let nodes: SimHexNode[] = [];
    let pointerX = -9999;
    let pointerY = -9999;
    let pointerActive = false;
    let pointerStrength = 0;
    let rafId = 0;

    const rebuildNodes = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (canvas) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }

      nodes = buildSparseHexNodeAnchors(width, height, NODE_SPACING).map((anchor) => ({
        anchorX: anchor.cx,
        anchorY: anchor.cy,
        x: anchor.cx,
        y: anchor.cy,
        scale: 1,
        intensity: 0,
      }));
    };

    const drawFrame = () => {
      rafId = 0;
      if (!ctx || !canvas) return;

      const isDark = themeRef.current === 'dark';
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const targetPointerStrength = pointerActive ? 1 : 0;
      pointerStrength += (targetPointerStrength - pointerStrength) * 0.16;

      let anyMoving = Math.abs(targetPointerStrength - pointerStrength) > 0.01;
      let activeNodeCount = 0;

      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const response = pointerActive
          ? computeHexNodeResponse(
              node.anchorX,
              node.anchorY,
              pointerX,
              pointerY,
              INFLUENCE_RADIUS,
              MAX_DISPLACEMENT
            )
          : { offsetX: 0, offsetY: 0, scale: 1, intensity: 0 };

        const targetX = node.anchorX + response.offsetX;
        const targetY = node.anchorY + response.offsetY;

        node.x += (targetX - node.x) * 0.16;
        node.y += (targetY - node.y) * 0.16;
        node.scale += (response.scale - node.scale) * 0.16;
        node.intensity += (response.intensity - node.intensity) * 0.16;

        if (node.intensity > 0.08) {
          activeNodeCount++;
        }

        if (
          Math.abs(targetX - node.x) > 0.08 ||
          Math.abs(targetY - node.y) > 0.08 ||
          Math.abs(response.scale - node.scale) > 0.002 ||
          Math.abs(response.intensity - node.intensity) > 0.01
        ) {
          anyMoving = true;
        }
      }

      // 1. Crisp mesh connections between adjacent hexagonal nodes near the pointer
      const links = findActivePortLinks(nodes, MAX_PORT_LINK_DISTANCE, 0.14);
      for (let i = 0; i < links.length; i++) {
        const link = links[i];
        const a = nodes[link.fromIndex];
        const b = nodes[link.toIndex];
        const avgIntensity = (a.intensity + b.intensity) * 0.5;
        const lineAlpha = link.strength * (isDark ? 0.52 : 0.38);

        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle =
          avgIntensity > 0.38
            ? isDark
              ? `rgba(6, 182, 212, ${lineAlpha.toFixed(3)})`
              : `rgba(8, 145, 178, ${lineAlpha.toFixed(3)})`
            : isDark
            ? `rgba(167, 139, 250, ${lineAlpha.toFixed(3)})`
            : `rgba(124, 58, 237, ${lineAlpha.toFixed(3)})`;
        ctx.lineWidth = 0.85 + link.strength * 0.45;
        ctx.stroke();
      }

      // 2. Live Port & Adapter rays from the cursor to the nearest hexagonal nodes
      if (pointerStrength > 0.03) {
        const pointerLinks = findPointerConnections(
          nodes,
          pointerX,
          pointerY,
          POINTER_RAY_RADIUS,
          MAX_POINTER_RAYS
        );

        for (let i = 0; i < pointerLinks.length; i++) {
          const conn = pointerLinks[i];
          const target = nodes[conn.nodeIndex];
          const rayAlpha = conn.strength * pointerStrength * (isDark ? 0.48 : 0.34);

          const grad = ctx.createLinearGradient(pointerX, pointerY, target.x, target.y);
          if (isDark) {
            grad.addColorStop(0, `rgba(6, 182, 212, ${rayAlpha.toFixed(3)})`);
            grad.addColorStop(1, `rgba(167, 139, 250, ${(rayAlpha * 0.72).toFixed(3)})`);
          } else {
            grad.addColorStop(0, `rgba(124, 58, 237, ${rayAlpha.toFixed(3)})`);
            grad.addColorStop(1, `rgba(8, 145, 178, ${(rayAlpha * 0.72).toFixed(3)})`);
          }

          ctx.beginPath();
          ctx.moveTo(pointerX, pointerY);
          ctx.lineTo(target.x, target.y);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 0.9 + conn.strength * 0.4;
          ctx.stroke();
        }

        // Subtle miniature hexagonal Core reticle anchored at pointer coordinates
        strokeHexPath(ctx, pointerX, pointerY, 10.5);
        ctx.strokeStyle = isDark
          ? `rgba(6, 182, 212, ${(0.34 * pointerStrength).toFixed(3)})`
          : `rgba(124, 58, 237, ${(0.28 * pointerStrength).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // 3. Render sparse miniature hexagonal Core/Port nodes over the architectural grid
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const radius = BASE_HEX_RADIUS * node.scale;

        if (node.intensity <= 0.03) {
          strokeHexPath(ctx, node.x, node.y, 6.5);
          ctx.strokeStyle = isDark
            ? 'rgba(148, 163, 184, 0.065)'
            : 'rgba(100, 116, 139, 0.065)';
          ctx.lineWidth = 0.75;
          ctx.stroke();
          continue;
        }

        strokeHexPath(ctx, node.x, node.y, radius);

        const fillAlpha = node.intensity * (isDark ? 0.08 : 0.05);
        ctx.fillStyle = `rgba(124, 58, 237, ${fillAlpha.toFixed(3)})`;
        ctx.fill();

        const strokeAlpha = 0.14 + node.intensity * (isDark ? 0.58 : 0.45);
        ctx.strokeStyle =
          node.intensity > 0.4
            ? isDark
              ? `rgba(6, 182, 212, ${strokeAlpha.toFixed(3)})`
              : `rgba(8, 145, 178, ${strokeAlpha.toFixed(3)})`
            : isDark
            ? `rgba(167, 139, 250, ${strokeAlpha.toFixed(3)})`
            : `rgba(124, 58, 237, ${strokeAlpha.toFixed(3)})`;
        ctx.lineWidth = 0.9 + node.intensity * 0.45;
        ctx.stroke();

        // Subtle outer Port boundary hexagon around the closest Core nodes
        if (node.intensity > 0.44) {
          const outerAlpha = (node.intensity - 0.32) * (isDark ? 0.36 : 0.25);
          strokeHexPath(ctx, node.x, node.y, radius + 5);
          ctx.strokeStyle = isDark
            ? `rgba(6, 182, 212, ${outerAlpha.toFixed(3)})`
            : `rgba(124, 58, 237, ${outerAlpha.toFixed(3)})`;
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }

        // Center Core dot
        const coreDotAlpha = 0.2 + node.intensity * (isDark ? 0.68 : 0.55);
        ctx.beginPath();
        ctx.arc(node.x, node.y, 1.5, 0, Math.PI * 2);
        ctx.fillStyle =
          node.intensity > 0.4
            ? isDark
              ? `rgba(6, 182, 212, ${coreDotAlpha.toFixed(3)})`
              : `rgba(8, 145, 178, ${coreDotAlpha.toFixed(3)})`
            : isDark
            ? `rgba(167, 139, 250, ${coreDotAlpha.toFixed(3)})`
            : `rgba(124, 58, 237, ${coreDotAlpha.toFixed(3)})`;
        ctx.fill();
      }

      document.documentElement.dataset.bgNearbyNodes = String(activeNodeCount);
      ctx.restore();

      if (pointerActive || anyMoving) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const scheduleFrame = () => {
      if (!rafId && !document.hidden) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const canRun = shouldEnableInteractivePointer({
        reducedMotion: Boolean(reducedMotionQuery?.matches),
        coarsePointer: Boolean(coarsePointerQuery?.matches),
      });
      if (!canRun) return;

      pointerX = event.clientX;
      pointerY = event.clientY;
      pointerActive = true;

      document.documentElement.dataset.bgPointerActive = 'true';
      if (containerRef.current) {
        containerRef.current.style.setProperty('--page-mx', `${pointerX}px`);
        containerRef.current.style.setProperty('--page-my', `${pointerY}px`);
        containerRef.current.style.setProperty('--bg-spotlight-opacity', '1');
      }

      scheduleFrame();
    };

    const handlePointerLeave = () => {
      pointerActive = false;
      document.documentElement.dataset.bgPointerActive = 'false';
      if (containerRef.current) {
        containerRef.current.style.setProperty('--bg-spotlight-opacity', '0');
      }
      scheduleFrame();
    };

    const handleResize = () => {
      rebuildNodes();
      scheduleFrame();
    };

    const handleVisibility = () => {
      if (document.hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden) {
        scheduleFrame();
      }
    };

    rebuildNodes();
    drawFrame();

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    window.addEventListener('blur', handlePointerLeave);
    window.addEventListener('resize', handleResize);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('blur', handlePointerLeave);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
      reducedMotionQuery?.removeEventListener?.('change', syncCapability);
      coarsePointerQuery?.removeEventListener?.('change', syncCapability);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    window.dispatchEvent(new Event('resize'));
  }, [resolvedTheme]);

  return (
    <div
      ref={containerRef}
      data-testid="interactive-background-layer"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <div className="bg-arch-grid absolute inset-0 opacity-90" />
      {interactiveEnabled && (
        <>
          <div data-testid="bg-ambient-glow" className="bg-pointer-aura absolute inset-0" />
          <div data-testid="bg-grid-highlight" className="bg-arch-grid-active absolute inset-0" />
          <canvas
            ref={canvasRef}
            data-testid="interactive-bg-canvas"
            className="absolute inset-0 h-full w-full"
          />
        </>
      )}
    </div>
  );
}
