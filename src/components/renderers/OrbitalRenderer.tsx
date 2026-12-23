import type { OrbitSample, OrbitalResult } from '../../simulations/orbitalMechanics/engine';
import { COLORS, drawArrow, drawAxisLabel, drawPill, rgba, useCanvas } from './canvas';
import { localTime, type RendererProps } from './types';

function sampleAt(samples: OrbitSample[], t: number): OrbitSample {
  if (samples.length === 0) {
    return { t, x: 0, y: 1, vx: 0, vy: 0, r: 1, speed: 0, specificEnergy: 0 };
  }
  const duration = samples[samples.length - 1].t || 1;
  const pos = Math.min(samples.length - 1, Math.max(0, (t / duration) * (samples.length - 1)));
  const i0 = Math.floor(pos);
  const i1 = Math.min(samples.length - 1, i0 + 1);
  const f = pos - i0;
  const a = samples[i0];
  const b = samples[i1];
  return {
    t,
    x: a.x + (b.x - a.x) * f,
    y: a.y + (b.y - a.y) * f,
    vx: a.vx + (b.vx - a.vx) * f,
    vy: a.vy + (b.vy - a.vy) * f,
    r: a.r + (b.r - a.r) * f,
    speed: a.speed + (b.speed - a.speed) * f,
    specificEnergy: a.specificEnergy + (b.specificEnergy - a.specificEnergy) * f,
  };
}

function orbitPeriodLabel(result: OrbitalResult): string | null {
  const m = result.measurements.find((x) => x.label === 'Orbital period');
  if (!m || m.value === 'Unbound') return null;
  return `T = ${m.value} ${m.unit ?? ''}`.trim();
}

export function OrbitalRenderer({ result, time, compact = false }: RendererProps) {
  const data = result as unknown as OrbitalResult;
  const hasData = Array.isArray(data?.samples) && Boolean(data?.elements);
  const t = localTime(result, time);
  const current = hasData ? sampleAt(data.samples, t) : null;

  const canvasRef = useCanvas(
    (ctx, w, h) => {
      if (!hasData || !current) return;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const fit = Math.min(w, h) * (compact ? 0.39 : 0.43);
      const scale = fit / Math.max(data.maxRadius, 1);
      const mapX = (x: number) => cx + x * scale;
      const mapY = (y: number) => cy - y * scale;

      // Full trajectory in a faint dashed line.
      ctx.save();
      ctx.setLineDash([3, 6]);
      ctx.strokeStyle = rgba(COLORS.accent, 0.2);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      data.samples.forEach((s, i) => {
        const px = mapX(s.x);
        const py = mapY(s.y);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();

      // Travelled portion, from the launch point to the current satellite position.
      const duration = data.duration || 1;
      const progress = Math.max(0, Math.min(1, t / duration));
      const count = Math.max(2, Math.floor(progress * (data.samples.length - 1)));
      ctx.save();
      ctx.strokeStyle = rgba(COLORS.accent, 0.9);
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.shadowColor = rgba(COLORS.accent, 0.55);
      ctx.shadowBlur = 10;
      ctx.beginPath();
      for (let i = 0; i <= count; i += 1) {
        const s = data.samples[i];
        const px = mapX(s.x);
        const py = mapY(s.y);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.lineTo(mapX(current.x), mapY(current.y));
      ctx.stroke();
      ctx.restore();

      // Central body glow + sphere.
      const bodyColor = data.params.centralMass < 0.25 ? '#FB923C' : data.params.centralMass > 2.5 ? '#A78BFA' : '#38BDF8';
      const bodyRadius = Math.max(compact ? 9 : 12, Math.min(compact ? 16 : 26, data.bodyRadiusM * scale));
      const glow = ctx.createRadialGradient(cx, cy, bodyRadius * 0.6, cx, cy, bodyRadius * 4.2);
      glow.addColorStop(0, rgba(bodyColor, 0.24));
      glow.addColorStop(0.45, rgba(bodyColor, 0.08));
      glow.addColorStop(1, rgba(bodyColor, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, bodyRadius * 4.2, 0, Math.PI * 2);
      ctx.fill();
      const sphere = ctx.createRadialGradient(cx - bodyRadius * 0.35, cy - bodyRadius * 0.4, 1, cx, cy, bodyRadius);
      sphere.addColorStop(0, '#e0f2fe');
      sphere.addColorStop(0.35, bodyColor);
      sphere.addColorStop(1, '#0b3b5c');
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(cx, cy, bodyRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(248,250,252,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      if (!compact) {
        drawAxisLabel(ctx, `${data.params.centralMass.toFixed(2)} M⊕ central body`, cx, cy + bodyRadius * 3.1, {
          color: 'rgba(148,163,184,0.85)',
          align: 'center',
          font: '500 10px "JetBrains Mono Variable", ui-monospace, monospace',
        });
      }

      // Launch point marker.
      const launchX = mapX(0);
      const launchY = mapY(data.params.initialDistance * 1e7);
      ctx.save();
      ctx.strokeStyle = 'rgba(226,232,240,0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(launchX, launchY, 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const satX = mapX(current.x);
      const satY = mapY(current.y);

      // Velocity vector (green) and gravitational force vector (amber), drawn to scale-like lengths.
      const vc0 = Math.sqrt(data.elements.mu / data.elements.r0);
      const vLength = Math.max(22, Math.min(compact ? 52 : 82, (current.speed / Math.max(vc0, 1)) * 36));
      const vNorm = current.speed || 1;
      drawArrow(ctx, satX, satY, satX + (current.vx / vNorm) * vLength, satY - (current.vy / vNorm) * vLength, COLORS.success, 2, 7.5);
      drawAxisLabel(ctx, 'v', satX + (current.vx / vNorm) * (vLength + 13), satY - (current.vy / vNorm) * (vLength + 13), {
        color: COLORS.success,
        align: 'center',
        font: '700 11px "JetBrains Mono Variable", ui-monospace, monospace',
      });
      const forceRatio = Math.max(0.08, Math.min(2.2, (data.elements.r0 / current.r) ** 2));
      const fLength = Math.max(16, Math.min(compact ? 42 : 66, 30 * forceRatio));
      const rNorm = current.r || 1;
      drawArrow(ctx, satX, satY, satX - (current.x / rNorm) * fLength, satY + (current.y / rNorm) * fLength, COLORS.warning, 1.8, 7);
      drawAxisLabel(ctx, 'Fg', satX - (current.x / rNorm) * (fLength + 13), satY + (current.y / rNorm) * (fLength + 13), {
        color: COLORS.warning,
        align: 'center',
        font: '700 10px "JetBrains Mono Variable", ui-monospace, monospace',
      });

      // Satellite glow dot.
      ctx.save();
      ctx.shadowColor = rgba(COLORS.ink, 0.9);
      ctx.shadowBlur = 16;
      ctx.fillStyle = COLORS.ink;
      ctx.beginPath();
      ctx.arc(satX, satY, compact ? 4 : 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = rgba(COLORS.accent, 0.8);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(satX, satY, compact ? 7 : 9.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if (!compact) {
        const tone = data.elements.bound ? COLORS.accent : COLORS.warning;
        drawPill(ctx, data.elements.label, 14, 14, { color: tone, border: rgba(tone, 0.32), font: '600 11px "Inter Variable", Inter, system-ui, sans-serif' });
        const period = orbitPeriodLabel(data);
        if (period) drawPill(ctx, period, w - 14, 14, { align: 'right', color: COLORS.violet, border: rgba(COLORS.violet, 0.32) });
        else drawPill(ctx, 'Unbound · ε ≥ 0', w - 14, 14, { align: 'right', color: COLORS.warning, border: rgba(COLORS.warning, 0.32) });

        // Distance scale bar, bottom-left.
        const candidates = [1e7, 2e7, 5e7, 1e8, 2e8, 5e8, 1e9];
        const targetPx = 60;
        let barMeters = candidates[0];
        for (const c of candidates) {
          if (c * scale <= 110) barMeters = c;
          if (c * scale >= targetPx && c * scale <= 130) {
            barMeters = c;
            break;
          }
        }
        const barPx = barMeters * scale;
        const bx = 16;
        const by = h - 18;
        ctx.save();
        ctx.strokeStyle = 'rgba(226,232,240,0.65)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(bx, by - 4);
        ctx.lineTo(bx, by + 4);
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + barPx, by);
        ctx.moveTo(bx + barPx, by - 4);
        ctx.lineTo(bx + barPx, by + 4);
        ctx.stroke();
        ctx.restore();
        const exponent = Math.log10(barMeters / 1e7);
        const label = exponent === 0 ? '10⁷ m' : exponent === 1 ? '10⁸ m' : exponent === 2 ? '10⁹ m' : `${(barMeters / 1e7).toFixed(exponent < 1 ? 1 : 0)} × 10⁷ m`;
        drawAxisLabel(ctx, label, bx + barPx / 2, by + 13, { color: 'rgba(148,163,184,0.85)', align: 'center', font: '500 9px "JetBrains Mono Variable", monospace' });
      }
    },
    [data, current, time, compact, hasData],
  );

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      role="img"
      aria-label={
        hasData && current
          ? `${data.elements.label} simulation. ${result.summary} Current distance ${(current.r / 1e7).toFixed(2)} times ten to the seventh metres, speed ${(current.speed / 1000).toFixed(2)} kilometres per second.`
          : 'Orbital mechanics simulation canvas'
      }
    />
  );
}
