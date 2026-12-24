import { sampleWaves, type WaveData } from '../../simulations/waveInterference/engine';
import { COLORS, drawAxisLabel, drawPill, rgba, useCanvas } from './canvas';
import { localTime, type RendererProps } from './types';

function kindColor(kind: WaveData['classification']['kind']): string {
  if (kind === 'constructive') return COLORS.success;
  if (kind === 'destructive') return COLORS.warning;
  if (kind === 'beats') return COLORS.violet;
  return COLORS.accent;
}

export function WaveRenderer({ result, time, compact = false }: RendererProps) {
  const data = result.data as WaveData | undefined;
  const t = localTime(result, time);

  const canvasRef = useCanvas(
    (ctx, w, h) => {
      if (!data) return;
      const p = data.params;
      const count = Math.max(120, Math.min(420, Math.round(w / 2.2)));
      const { points } = sampleWaves(p, t, count);
      const left = 18;
      const right = w - 18;
      const usableTop = compact ? 34 : 52;
      const usableBottom = h - 34;
      const plotH = Math.max(80, usableBottom - usableTop);
      const lane1Y = usableTop + plotH * 0.26;
      const lane2Y = usableTop + plotH * 0.73;
      const half1 = plotH * 0.17;
      const half2 = plotH * 0.2;
      const ampRef1 = Math.max(0.2, p.amplitude1, p.amplitude2);
      const ampRef2 = Math.max(0.4, p.amplitude1 + p.amplitude2);
      const mapX = (x: number) => left + (x / data.domainLength) * (right - left);

      const badgeColor = kindColor(data.classification.kind);
      if (!compact) {
        drawPill(ctx, data.classification.label, 14, 12, { color: badgeColor, border: rgba(badgeColor, 0.32), font: '600 11px "Inter Variable", Inter, system-ui, sans-serif' });
        drawPill(ctx, `φ = ${(((p.phaseDiff % 360) + 360) % 360).toFixed(0)}°`, w - 14, 12, { align: 'right', color: COLORS.accent, border: rgba(COLORS.accent, 0.28) });
      }

      const drawLaneBase = (y: number) => {
        ctx.save();
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
        ctx.stroke();
        ctx.restore();
      };
      drawLaneBase(lane1Y);
      drawLaneBase(lane2Y);

      // Lane titles
      const titleY1 = Math.max(30, lane1Y - half1 - 15);
      if (!compact) {
        drawAxisLabel(ctx, 'Individual waves', left, titleY1, { color: 'rgba(226,232,240,0.72)', font: '600 11px "Inter Variable", Inter, sans-serif' });
        const lx = left + 118;
        ctx.save();
        ctx.lineWidth = 2;
        ctx.strokeStyle = COLORS.accent;
        ctx.beginPath();
        ctx.moveTo(lx, titleY1);
        ctx.lineTo(lx + 16, titleY1);
        ctx.stroke();
        drawAxisLabel(ctx, 'Wave 1', lx + 22, titleY1, { color: COLORS.muted, font: '500 11px "Inter Variable", Inter, sans-serif' });
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = COLORS.violet;
        ctx.beginPath();
        ctx.moveTo(lx + 72, titleY1);
        ctx.lineTo(lx + 88, titleY1);
        ctx.stroke();
        ctx.setLineDash([]);
        drawAxisLabel(ctx, 'Wave 2 (dashed)', lx + 94, titleY1, { color: COLORS.muted, font: '500 11px "Inter Variable", Inter, sans-serif' });
        ctx.restore();
        drawAxisLabel(ctx, 'Resultant  y₁ + y₂', left, Math.max(30, lane2Y - half2 - 14), {
          color: rgba(COLORS.success, 0.9),
          font: '600 11px "Inter Variable", Inter, sans-serif',
        });
      }

      // Component wave 1
      const drawWave = (
        key: 'y1' | 'y2' | 'sum',
        centerY: number,
        halfHeight: number,
        amplitudeRef: number,
        color: string,
        lineWidth: number,
        glow: number,
        dashed = false,
      ) => {
        const scale = halfHeight / amplitudeRef;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        if (dashed) ctx.setLineDash([6, 5]);
        ctx.shadowColor = rgba(color, 0.65);
        ctx.shadowBlur = glow;
        ctx.beginPath();
        for (let i = 0; i < points.length; i += 1) {
          const x = mapX(points[i].x);
          const y = centerY - points[i][key] * scale;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      };

      // Soft fill under the resultant curve.
      const sumScale = half2 / ampRef2;
      ctx.save();
      ctx.beginPath();
      points.forEach((pt, i) => {
        const x = mapX(pt.x);
        const y = lane2Y - pt.sum * sumScale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.lineTo(right, lane2Y);
      ctx.lineTo(left, lane2Y);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, lane2Y - half2, 0, lane2Y + half2);
      fill.addColorStop(0, rgba(COLORS.success, 0.14));
      fill.addColorStop(0.5, rgba(COLORS.success, 0.04));
      fill.addColorStop(1, rgba(COLORS.success, 0.1));
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();

      drawWave('y1', lane1Y, half1, ampRef1, COLORS.accent, 2.6, 8, false);
      drawWave('y2', lane1Y, half1, ampRef1, COLORS.violet, 2.2, 8, true);
      drawWave('sum', lane2Y, half2, ampRef2, COLORS.success, 2.6, 14);

      // Baseline tick marks and x-axis labels.
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, usableBottom);
      ctx.lineTo(right, usableBottom);
      ctx.stroke();
      const ticks = 4;
      for (let i = 0; i <= ticks; i += 1) {
        const xWorld = (i / ticks) * data.domainLength;
        const xPx = mapX(xWorld);
        ctx.beginPath();
        ctx.moveTo(xPx, usableBottom);
        ctx.lineTo(xPx, usableBottom + 4);
        ctx.stroke();
        if (!compact) {
          drawAxisLabel(ctx, `${xWorld.toFixed(1)} m`, xPx, usableBottom + 15, {
            color: COLORS.muted,
            align: i === 0 ? 'left' : i === ticks ? 'right' : 'center',
            font: '500 10px "JetBrains Mono Variable", ui-monospace, monospace',
          });
        }
      }
      ctx.restore();

      if (!compact) {
        // Separate vertical scales are labelled for each band so the constructive 2× amplitude is unambiguous.
        drawAxisLabel(ctx, `+${ampRef1.toFixed(1)} m`, left + 2, lane1Y - half1, { color: 'rgba(148,163,184,0.7)', font: '500 9px "JetBrains Mono Variable", monospace' });
        drawAxisLabel(ctx, `−${ampRef1.toFixed(1)} m`, left + 2, lane1Y + half1, { color: 'rgba(148,163,184,0.7)', font: '500 9px "JetBrains Mono Variable", monospace' });
        drawAxisLabel(ctx, `+${ampRef2.toFixed(1)} m`, left + 2, lane2Y - half2, { color: 'rgba(148,163,184,0.7)', font: '500 9px "JetBrains Mono Variable", monospace' });
        drawAxisLabel(ctx, `−${ampRef2.toFixed(1)} m`, left + 2, lane2Y + half2, { color: 'rgba(148,163,184,0.7)', font: '500 9px "JetBrains Mono Variable", monospace' });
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
          ? `Animated superposition of two travelling waves. ${data.classification.label}. Phase difference ${(((data.params.phaseDiff % 360) + 360) % 360).toFixed(0)} degrees. ${result.summary}`
          : 'Wave interference simulation canvas'
      }
    />
  );
}
