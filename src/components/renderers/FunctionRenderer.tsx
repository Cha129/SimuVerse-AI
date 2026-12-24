import type { FunctionData, FunctionSample } from '../../simulations/functionExplorer/engine';
import { COLORS, drawAxisLabel, drawPill, niceStep, rgba, roundedRectPath, tickLabel, useCanvas } from './canvas';
import type { RendererProps } from './types';

function nearestSample(samples: FunctionSample[], x: number): FunctionSample | null {
  if (samples.length === 0) return null;
  let best = samples[0];
  let bestDist = Math.abs(best.x - x);
  for (const s of samples) {
    const d = Math.abs(s.x - x);
    if (d < bestDist) {
      best = s;
      bestDist = d;
    }
  }
  return best;
}

export function FunctionRenderer({ result, compact = false }: RendererProps) {
  const data = result.data as FunctionData | undefined;

  const canvasRef = useCanvas(
    (ctx, w, h) => {
      if (!data) return;
      const padL = compact ? 34 : 46;
      const padR = 16;
      const padT = compact ? 16 : 34;
      const padB = compact ? 24 : 32;
      const plotL = padL;
      const plotR = w - padR;
      const plotT = padT;
      const plotB = h - padB;
      const plotW = Math.max(20, plotR - plotL);
      const plotH = Math.max(20, plotB - plotT);
      const [xMin, xMax] = data.xDomain;
      const [yLo, yHi] = data.yDomain;
      const xSpan = xMax - xMin || 1;
      const ySpan = yHi - yLo || 1;
      const X = (x: number) => plotL + ((x - xMin) / xSpan) * plotW;
      const Y = (y: number) => plotB - ((y - yLo) / ySpan) * plotH;
      const clampY = (y: number) => Math.min(yHi, Math.max(yLo, y));

      // Grid + ticks.
      ctx.save();
      ctx.lineWidth = 1;
      const xStep = niceStep(xSpan, compact ? 4 : 7);
      const yStep = niceStep(ySpan, compact ? 4 : 5);
      ctx.font = '500 10px "JetBrains Mono Variable", ui-monospace, monospace';
      ctx.fillStyle = 'rgba(148,163,184,0.75)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const xStart = Math.ceil(xMin / xStep - 1e-9) * xStep;
      for (let x = xStart; x <= xMax + 1e-9; x += xStep) {
        const px = X(x);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
        ctx.beginPath();
        ctx.moveTo(px, plotT);
        ctx.lineTo(px, plotB);
        ctx.stroke();
        ctx.fillStyle = 'rgba(148,163,184,0.75)';
        ctx.fillText(tickLabel(Math.abs(x) < xStep * 1e-6 ? 0 : x, xStep), px, plotB + 7);
      }
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const yStart = Math.ceil(yLo / yStep - 1e-9) * yStep;
      for (let y = yStart; y <= yHi + 1e-9; y += yStep) {
        const py = Y(y);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
        ctx.beginPath();
        ctx.moveTo(plotL, py);
        ctx.lineTo(plotR, py);
        ctx.stroke();
        ctx.fillStyle = 'rgba(148,163,184,0.75)';
        ctx.fillText(tickLabel(Math.abs(y) < yStep * 1e-6 ? 0 : y, yStep), plotL - 8, py);
      }
      // Plot border.
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      roundedRectPath(ctx, plotL, plotT, plotW, plotH, 6);
      ctx.stroke();
      ctx.restore();

      // Emphasise the coordinate axes when they fall inside the view.
      ctx.save();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.4)';
      ctx.lineWidth = 1.2;
      if (yLo <= 0 && yHi >= 0) {
        ctx.beginPath();
        ctx.moveTo(plotL, Y(0));
        ctx.lineTo(plotR, Y(0));
        ctx.stroke();
      }
      if (xMin <= 0 && xMax >= 0) {
        ctx.beginPath();
        ctx.moveTo(X(0), plotT);
        ctx.lineTo(X(0), plotB);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      roundedRectPath(ctx, plotL, plotT, plotW, plotH, 6);
      ctx.clip();

      // Shaded signed area from xMin to x0.
      if (data.integral !== null) {
        const baseY = Y(clampY(0));
        const areaPoints: Array<{ x: number; y: number }> = [];
        for (const s of data.samples) {
          if (s.x > data.x0Used) break;
          if (Number.isFinite(s.f)) areaPoints.push({ x: X(s.x), y: Y(s.f) });
        }
        if (Number.isFinite(data.fx)) areaPoints.push({ x: X(data.x0Used), y: Y(data.fx) });
        if (areaPoints.length > 1) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(areaPoints[0].x, baseY);
          areaPoints.forEach((pt) => ctx.lineTo(pt.x, pt.y));
          ctx.lineTo(areaPoints[areaPoints.length - 1].x, baseY);
          ctx.closePath();
          const fill = ctx.createLinearGradient(0, plotT, 0, plotB);
          fill.addColorStop(0, rgba(COLORS.accent, 0.2));
          fill.addColorStop(1, rgba(COLORS.accent, 0.04));
          ctx.fillStyle = fill;
          ctx.fill();
          ctx.restore();
        }
      }

      // Generic polyline drawing with a jump guard so asymptotes do not get connected.
      const drawSeries = (getY: (s: FunctionSample) => number, color: string, width: number, dashed: boolean) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        if (dashed) ctx.setLineDash([6, 5]);
        ctx.beginPath();
        let open = false;
        let prev: { px: number; y: number } | null = null;
        for (const s of data.samples) {
          const y = getY(s);
          if (!Number.isFinite(y)) {
            open = false;
            prev = null;
            continue;
          }
          const px = X(s.x);
          if (prev && Math.abs(y - prev.y) > 8 * ySpan) {
            // Discontinuity or extreme asymptote: start a new segment.
            open = false;
          }
          if (!open) {
            ctx.moveTo(px, Y(y));
            open = true;
          } else {
            ctx.lineTo(px, Y(y));
          }
          prev = { px, y };
        }
        ctx.stroke();
        ctx.restore();
      };

      drawSeries((s) => s.df, rgba(COLORS.violet, 0.82), 1.6, true);
      ctx.save();
      ctx.shadowColor = rgba(COLORS.accent, 0.55);
      ctx.shadowBlur = 10;
      drawSeries((s) => s.f, COLORS.accent, 2.6, false);
      ctx.restore();

      // Tangent line at x0.
      if (Number.isFinite(data.fx) && Number.isFinite(data.dfx)) {
        const half = 0.13 * xSpan;
        const xa = Math.max(xMin, data.x0Used - half);
        const xb = Math.min(xMax, data.x0Used + half);
        ctx.save();
        ctx.strokeStyle = COLORS.warning;
        ctx.lineWidth = 2;
        ctx.shadowColor = rgba(COLORS.warning, 0.45);
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(X(xa), Y(data.fx + data.dfx * (xa - data.x0Used)));
        ctx.lineTo(X(xb), Y(data.fx + data.dfx * (xb - data.x0Used)));
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore(); // end clip

      // x0 guide line.
      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = rgba(COLORS.warning, 0.5);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(X(data.x0Used), plotT);
      ctx.lineTo(X(data.x0Used), plotB);
      ctx.stroke();
      ctx.restore();
      drawAxisLabel(ctx, 'x₀', X(data.x0Used), plotT + 8, {
        color: COLORS.warning,
        align: 'center',
        font: '600 10px "JetBrains Mono Variable", monospace',
      });

      // Roots on the x-axis.
      if (yLo <= 0 && yHi >= 0) {
        for (const root of data.roots) {
          if (root < xMin || root > xMax) continue;
          ctx.save();
          ctx.fillStyle = '#0a1220';
          ctx.strokeStyle = COLORS.success;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(X(root), Y(0), compact ? 3 : 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      // Critical points.
      for (const cp of data.criticalPoints) {
        const sample = nearestSample(data.samples, cp);
        if (!sample || !Number.isFinite(sample.f)) continue;
        if (sample.f < yLo || sample.f > yHi) continue;
        ctx.save();
        ctx.fillStyle = COLORS.warning;
        ctx.strokeStyle = '#0a1220';
        ctx.lineWidth = 1.2;
        const sx = X(cp);
        const sy = Y(sample.f);
        const s = compact ? 3.5 : 4.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy - s);
        ctx.lineTo(sx + s, sy);
        ctx.lineTo(sx, sy + s);
        ctx.lineTo(sx - s, sy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Point of interest at x0.
      if (Number.isFinite(data.fx) && data.fx >= yLo && data.fx <= yHi) {
        ctx.save();
        ctx.shadowColor = rgba(COLORS.ink, 0.7);
        ctx.shadowBlur = 12;
        ctx.fillStyle = COLORS.ink;
        ctx.beginPath();
        ctx.arc(X(data.x0Used), Y(data.fx), compact ? 4 : 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = COLORS.accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(X(data.x0Used), Y(data.fx), compact ? 6.5 : 8.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (!compact) {
        // Legend in the top margin.
        const legendY = 17;
        const items: Array<{ label: string; color: string; dashed: boolean }> = [
          { label: 'f(x)', color: COLORS.accent, dashed: false },
          { label: 'f′(x)', color: COLORS.violet, dashed: true },
          { label: 'tangent', color: COLORS.warning, dashed: false },
        ];
        let lx = padL;
        items.forEach((item) => {
          ctx.save();
          ctx.strokeStyle = item.color;
          ctx.lineWidth = 2;
          if (item.dashed) ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(lx, legendY);
          ctx.lineTo(lx + 18, legendY);
          ctx.stroke();
          ctx.restore();
          drawAxisLabel(ctx, item.label, lx + 24, legendY, { color: 'rgba(226,232,240,0.78)', font: '500 11px "Inter Variable", Inter, sans-serif' });
          lx += 24 + ctx.measureText(item.label).width + 22;
        });
        if (data.integral === null) {
          drawPill(ctx, 'Integral not finite', w - 14, 9, { align: 'right', color: COLORS.warning, border: rgba(COLORS.warning, 0.3) });
        } else {
          drawPill(ctx, `∫ = ${data.integral.toFixed(2)}`, w - 14, 9, {
            align: 'right',
            color: COLORS.accent,
            border: rgba(COLORS.accent, 0.28),
            font: '600 11px "JetBrains Mono Variable", monospace',
          });
        }
      }
    },
    [data, compact],
  );

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      role="img"
      aria-label={data ? `Graph of ${data.resolvedExpression} with its derivative, shaded integral, tangent line at x zero, roots and critical points. ${result.summary}` : 'Function explorer canvas'}
    />
  );
}
