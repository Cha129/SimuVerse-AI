import type { PendulumResult, PendulumSample } from '../../simulations/simplePendulum/engine';
import { COLORS, drawArrow, drawAxisLabel, drawPill, rgba, useCanvas } from './canvas';
import { localTime, type RendererProps } from './types';

function sampleAt(samples: PendulumSample[], t: number): PendulumSample {
  if (samples.length === 0) {
    return { t, theta: 0, thetaDeg: 0, omega: 0, ke: 0, pe: 0, total: 0 };
  }
  const duration = samples[samples.length - 1].t || 1;
  const position = Math.min(samples.length - 1, Math.max(0, (t / duration) * (samples.length - 1)));
  const i0 = Math.floor(position);
  const i1 = Math.min(samples.length - 1, i0 + 1);
  const frac = position - i0;
  const a = samples[i0];
  const b = samples[i1];
  return {
    t,
    theta: a.theta + (b.theta - a.theta) * frac,
    thetaDeg: a.thetaDeg + (b.thetaDeg - a.thetaDeg) * frac,
    omega: a.omega + (b.omega - a.omega) * frac,
    ke: a.ke + (b.ke - a.ke) * frac,
    pe: a.pe + (b.pe - a.pe) * frac,
    total: a.total + (b.total - a.total) * frac,
  };
}

export function PendulumRenderer({ result, time, compact = false }: RendererProps) {
  const data = result.data as PendulumResult | undefined;
  const t = localTime(result, time);
  const current = data ? sampleAt(data.samples, t) : null;

  const canvasRef = useCanvas(
    (ctx, w, h) => {
      if (!data || !current) return;
      const pivotX = w * 0.5;
      const pivotY = h * 0.3;
      const maxLen = Math.max(60, Math.min(h * 0.5, w * 0.3));
      const scale = maxLen / data.params.length;
      const lengthPx = data.params.length * scale;
      const theta = current.theta;
      const theta0 = (data.params.initialAngle * Math.PI) / 180;
      const bobX = pivotX + lengthPx * Math.sin(theta);
      const bobY = pivotY + lengthPx * Math.cos(theta);
      const bobRadius = compact ? 9 : Math.min(19, 11 + data.params.mass * 1.8);

      // Equilibrium line and amplitude arc.
      ctx.save();
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(pivotX, pivotY + lengthPx + 26);
      ctx.stroke();
      ctx.setLineDash([3, 6]);
      ctx.strokeStyle = rgba(COLORS.accent, 0.22);
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, lengthPx, Math.PI / 2 - theta0, Math.PI / 2 + theta0);
      ctx.stroke();
      ctx.setLineDash([]);
      // Tick marks at the turning points.
      for (const sign of [-1, 1]) {
        const a = Math.PI / 2 - sign * theta0;
        const tx = pivotX + Math.cos(a) * lengthPx;
        const ty = pivotY + Math.sin(a) * lengthPx;
        ctx.fillStyle = rgba(COLORS.accent, 0.45);
        ctx.beginPath();
        ctx.arc(tx, ty, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Support bar and hatching.
      ctx.save();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pivotX - 44, pivotY - 10);
      ctx.lineTo(pivotX + 44, pivotY - 10);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      for (let x = -38; x <= 38; x += 10) {
        ctx.beginPath();
        ctx.moveTo(pivotX + x, pivotY - 10);
        ctx.lineTo(pivotX + x - 6, pivotY - 19);
        ctx.stroke();
      }
      ctx.restore();

      // Angle arc between the vertical and the rod.
      ctx.save();
      const arcRadius = Math.min(58, Math.max(26, lengthPx * 0.3));
      ctx.strokeStyle = rgba(COLORS.warning, 0.75);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, arcRadius, Math.PI / 2 - theta, Math.PI / 2);
      ctx.stroke();
      const midAngle = Math.PI / 2 - theta / 2;
      const labelR = arcRadius + 20;
      drawAxisLabel(ctx, `θ ${current.thetaDeg.toFixed(1)}°`, pivotX + Math.cos(midAngle) * labelR, pivotY + Math.sin(midAngle) * labelR, {
        color: COLORS.warning,
        align: Math.cos(midAngle) >= 0 ? 'left' : 'right',
        font: '600 11px "JetBrains Mono Variable", ui-monospace, monospace',
      });
      ctx.restore();

      // Rod.
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(bobX, bobY);
      ctx.stroke();
      ctx.restore();

      // Velocity vector tangent to the arc.
      const speedVisual = Math.min(78, Math.abs(current.omega) * lengthPx * 0.1);
      if (speedVisual > 6) {
        const dir = Math.sign(current.omega);
        const tx = Math.cos(theta) * dir;
        const ty = -Math.sin(theta) * dir;
        drawArrow(ctx, bobX + tx * (bobRadius + 4), bobY + ty * (bobRadius + 4), bobX + tx * (bobRadius + 8 + speedVisual), bobY + ty * (bobRadius + 8 + speedVisual), COLORS.success, 2, 8);
        drawAxisLabel(ctx, 'v', bobX + tx * (bobRadius + 22 + speedVisual), bobY + ty * (bobRadius + 22 + speedVisual), {
          color: COLORS.success,
          align: 'center',
          font: '600 11px "JetBrains Mono Variable", ui-monospace, monospace',
        });
      }

      // Pivot.
      ctx.save();
      ctx.fillStyle = '#0b1322';
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Bob with a soft glow.
      ctx.save();
      ctx.shadowColor = rgba(COLORS.accent, 0.8);
      ctx.shadowBlur = compact ? 12 : 22;
      const gradient = ctx.createRadialGradient(bobX - bobRadius * 0.3, bobY - bobRadius * 0.35, 1, bobX, bobY, bobRadius);
      gradient.addColorStop(0, '#e0fbff');
      gradient.addColorStop(0.35, COLORS.accent);
      gradient.addColorStop(1, '#0e7490');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(bobX, bobY, bobRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(bobX, bobY, bobRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if (!compact) {
        drawPill(ctx, `T = ${data.periodMeasured.toFixed(3)} s`, 14, 14, { color: COLORS.accent, border: rgba(COLORS.accent, 0.28) });
        drawPill(ctx, `g = ${data.params.gravity.toFixed(2)} m/s²`, w - 14, 14, {
          align: 'right',
          color: COLORS.muted,
        });
      }
    },
    [data, current, time, compact],
  );

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      role="img"
      aria-label={
        data && current
          ? `Pendulum with length ${data.params.length.toFixed(2)} metres and gravity ${data.params.gravity.toFixed(2)} metres per second squared. Current angle ${current.thetaDeg.toFixed(1)} degrees; measured period ${data.periodMeasured.toFixed(3)} seconds.`
          : 'Pendulum simulation canvas'
      }
    />
  );
}
