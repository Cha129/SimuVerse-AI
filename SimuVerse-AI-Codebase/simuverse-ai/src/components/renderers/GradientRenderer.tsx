import type { GradientData } from '../../simulations/gradientDescent/engine';
import { COLORS, drawArrow, drawAxisLabel, drawPill, drawMarker, niceStep, rgba, roundedRectPath, tickLabel, useCanvas } from './canvas';
import { localTime, type RendererProps } from './types';

function fmt(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1000) return value.toExponential(1);
  return value.toFixed(digits);
}

export function GradientRenderer({ result, time, compact = false }: RendererProps) {
  const data = result.data as GradientData | undefined;
  const t = localTime(result, time);

  const canvasRef = useCanvas(
    (ctx, w, h) => {
      if (!data) return;
      const run = data.run;
      const points = run.points;
      const progress = Math.min(1, Math.max(0, t / Math.max(data.duration, 1e-6)));
      const floatIndex = progress * (points.length - 1);
      const idx = Math.min(points.length - 1, Math.floor(floatIndex));
      const frac = Math.min(1, floatIndex - idx);
      const next = points[Math.min(points.length - 1, idx + 1)];
      const cur = points[idx];
      const curX = cur.x + (next.x - cur.x) * frac;
      const curLoss = cur.loss + (next.loss - cur.loss) * frac;
      const curGrad = cur.gradient + (next.gradient - cur.gradient) * frac;

      const padL = compact ? 34 : 46;
      const padR = 16;
      const padT = compact ? 14 : 38;
      const padB = compact ? 24 : 32;
      const plotL = padL;
      const plotR = w - padR;
      const plotT = padT;
      const plotB = h - padB;
      const plotW = Math.max(20, plotR - plotL);
      const plotH = Math.max(20, plotB - plotT);
      const [xLo, xHi] = data.xDomain;
      const [yLo, yHi] = data.yDomain;
      const xSpan = xHi - xLo || 1;
      const ySpan = yHi - yLo || 1;
      const X = (x: number) => plotL + ((x - xLo) / xSpan) * plotW;
      const Y = (y: number) => plotB - ((y - yLo) / ySpan) * plotH;
      const clampX = (x: number) => Math.min(xHi, Math.max(xLo, x));
      const clampY = (y: number) => Math.min(yHi, Math.max(yLo, y));

      // Grid and ticks.
      ctx.save();
      const xStep = niceStep(xSpan, compact ? 4 : 7);
      const yStep = niceStep(ySpan, compact ? 4 : 5);
      ctx.font = '500 10px "JetBrains Mono Variable", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let x = Math.ceil(xLo / xStep - 1e-9) * xStep; x <= xHi + 1e-9; x += xStep) {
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
      for (let y = Math.ceil(yLo / yStep - 1e-9) * yStep; y <= yHi + 1e-9; y += yStep) {
        const py = Y(y);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
        ctx.beginPath();
        ctx.moveTo(plotL, py);
        ctx.lineTo(plotR, py);
        ctx.stroke();
        ctx.fillStyle = 'rgba(148,163,184,0.75)';
        ctx.fillText(tickLabel(Math.abs(y) < yStep * 1e-6 ? 0 : y, yStep), plotL - 8, py);
      }
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      roundedRectPath(ctx, plotL, plotT, plotW, plotH, 6);
      ctx.stroke();
      ctx.restore();

      // Loss landscape curve and soft area fill.
      ctx.save();
      roundedRectPath(ctx, plotL, plotT, plotW, plotH, 6);
      ctx.clip();
      ctx.beginPath();
      data.curve.forEach((pt, i) => {
        const px = X(pt.x);
        const py = Y(clampY(pt.y));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.lineTo(X(xHi), plotB);
      ctx.lineTo(X(xLo), plotB);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, plotT, 0, plotB);
      fill.addColorStop(0, rgba(COLORS.accent, 0.14));
      fill.addColorStop(1, rgba(COLORS.accent, 0.015));
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.beginPath();
      data.curve.forEach((pt, i) => {
        const px = X(pt.x);
        const py = Y(clampY(pt.y));
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = 'round';
      ctx.shadowColor = rgba(COLORS.accent, 0.5);
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.restore();

      // Minima markers.
      for (const minimum of data.loss.minimizers) {
        if (minimum.x < xLo || minimum.x > xHi || minimum.y < yLo || minimum.y > yHi) continue;
        drawMarker(ctx, 3, X(minimum.x), Y(minimum.y), compact ? 3.5 : 4.5, COLORS.success, '#0a1220', 1.2);
        if (!compact) {
          drawAxisLabel(ctx, 'minimum', X(minimum.x), Y(minimum.y) + 14, {
            color: rgba(COLORS.success, 0.9),
            align: 'center',
            font: '600 9px "JetBrains Mono Variable", monospace',
          });
        }
      }

      // Gradient-descent path travelled so far.
      ctx.save();
      ctx.strokeStyle = COLORS.violet;
      ctx.lineWidth = compact ? 2 : 2.4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.shadowColor = rgba(COLORS.violet, 0.5);
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.moveTo(X(clampX(points[0].x)), Y(clampY(points[0].loss)));
      for (let i = 1; i <= idx; i += 1) {
        ctx.lineTo(X(clampX(points[i].x)), Y(clampY(points[i].loss)));
      }
      ctx.lineTo(X(clampX(curX)), Y(clampY(curLoss)));
      ctx.stroke();
      ctx.restore();

      // Visited iterates as small dots (hidden when too many to stay legible).
      if (points.length <= 45) {
        for (let i = 0; i <= idx; i += 1) {
          const pt = points[i];
          const px = X(clampX(pt.x));
          const py = Y(clampY(pt.loss));
          ctx.save();
          ctx.fillStyle = rgba(COLORS.violet, 0.95);
          ctx.strokeStyle = 'rgba(10, 18, 32, 0.9)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(px, py, compact ? 2.2 : 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Downhill step arrow at the current iterate.
      const bx = X(clampX(curX));
      const by = Y(clampY(curLoss));
      const grad = cur.gradient;
      if (Number.isFinite(grad) && Math.abs(grad) > 1e-3) {
        const dir = -Math.sign(grad);
        const pixelSlope = (-grad * (plotH / ySpan)) / (plotW / xSpan);
        const norm = Math.hypot(1, pixelSlope);
        const length = compact ? 26 : 36;
        const dx = (dir / norm) * length;
        const dy = (pixelSlope * dx * 1) / 1;
        drawArrow(ctx, bx + (dir * 6), by + (pixelSlope * dir * 6) / 1, bx + dx, by + dy, COLORS.warning, 2, 7.5);
        if (!compact) {
          drawAxisLabel(ctx, '−η f′(x)', bx + dx + dir * 6, by + dy - 10, {
            color: COLORS.warning,
            align: dir > 0 ? 'left' : 'right',
            font: '600 10px "JetBrains Mono Variable", monospace',
          });
        }
      }

      // Current iterate as a glowing marker.
      ctx.save();
      ctx.shadowColor = rgba(COLORS.ink, 0.85);
      ctx.shadowBlur = 15;
      ctx.fillStyle = COLORS.ink;
      ctx.beginPath();
      ctx.arc(bx, by, compact ? 4.2 : 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = COLORS.violet;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(bx, by, compact ? 7 : 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if (!compact) {
        drawPill(ctx, data.loss.label, 14, 10, { color: COLORS.accent, border: rgba(COLORS.accent, 0.3), font: '600 11px "Inter Variable", Inter, system-ui, sans-serif' });
        drawPill(ctx, `η = ${run.learningRate.toFixed(2)}`, w - 14, 10, { align: 'right', color: COLORS.violet, border: rgba(COLORS.violet, 0.3) });
        const readout = `k = ${cur.iteration} · x = ${fmt(curX)} · f = ${fmt(curLoss)}`;
        drawPill(ctx, readout, w / 2, 40, { align: 'center', color: 'rgba(226,232,240,0.9)', font: '500 10px "JetBrains Mono Variable", ui-monospace, monospace' });
      }
    },
    [data, t, compact, time],
  );

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      role="img"
      aria-label={
        data
          ? `Animated gradient descent on the ${data.loss.label.toLowerCase()}. ${result.summary}`
          : 'Gradient descent simulation canvas'
      }
    />
  );
}
