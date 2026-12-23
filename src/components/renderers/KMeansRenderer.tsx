import type { KMeansData } from '../../simulations/kmeansClustering/engine';
import { CLUSTER_COLORS, COLORS, drawArrow, drawAxisLabel, drawMarker, drawPill, rgba, roundedRectPath, useCanvas } from './canvas';
import { localTime, type RendererProps } from './types';

function phaseText(phase: KMeansData['frames'][number]['phase'], iteration: number): string {
  if (phase === 'init') return 'Initial centroids';
  if (phase === 'assign') return `Iter ${iteration} · assign`;
  if (phase === 'update') return `Iter ${iteration} · update`;
  return `Converged · iter ${iteration}`;
}

export function KMeansRenderer({ result, time, frameOverride = null, compact = false }: RendererProps) {
  const data = result.data as KMeansData | undefined;
  const t = localTime(result, time);

  const canvasRef = useCanvas(
    (ctx, w, h) => {
      if (!data || data.frames.length === 0) return;
      const frames = data.frames;
      let frameIndex: number;
      if (frameOverride !== null && frameOverride !== undefined) {
        frameIndex = Math.min(frames.length - 1, Math.max(0, Math.floor(frameOverride)));
      } else {
        frameIndex = Math.min(frames.length - 1, Math.max(0, Math.floor(t / Math.max(data.frameDuration, 1e-6))));
      }
      const frame = frames[frameIndex];
      const prevFrame = frameIndex > 0 ? frames[frameIndex - 1] : null;

      const padX = compact ? 26 : 34;
      const padTop = compact ? 24 : 36;
      const padBottom = compact ? 22 : 28;
      const domain = 10;
      const plotSize = Math.min(w - padX * 2, h - padTop - padBottom);
      const scale = plotSize / domain;
      const ox = (w - plotSize) / 2;
      const oy = padTop + (h - padTop - padBottom - plotSize) / 2;
      const X = (x: number) => ox + x * scale;
      const Y = (y: number) => oy + (domain - y) * scale;

      // Frame/background and integer grid.
      ctx.save();
      roundedRectPath(ctx, ox, oy, plotSize, plotSize, 8);
      ctx.fillStyle = 'rgba(8, 13, 24, 0.35)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.lineWidth = 1;
      for (let i = 0; i <= domain; i += 1) {
        ctx.strokeStyle = i % 5 === 0 ? 'rgba(148, 163, 184, 0.15)' : 'rgba(148, 163, 184, 0.07)';
        ctx.beginPath();
        ctx.moveTo(X(i), Y(0));
        ctx.lineTo(X(i), Y(domain));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(X(0), Y(i));
        ctx.lineTo(X(domain), Y(i));
        ctx.stroke();
      }
      ctx.restore();

      // Axis tick labels.
      ctx.save();
      ctx.font = '500 9px "JetBrains Mono Variable", ui-monospace, monospace';
      ctx.fillStyle = 'rgba(148,163,184,0.68)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const tv of compact ? [0, 5, 10] : [0, 2, 4, 6, 8, 10]) {
        ctx.fillText(String(tv), X(tv), oy + plotSize + 6);
      }
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const tv of compact ? [0, 5, 10] : [0, 2, 4, 6, 8, 10]) {
        ctx.fillText(String(tv), ox - 6, Y(tv));
      }
      ctx.restore();
      if (!compact) {
        drawAxisLabel(ctx, 'feature x₁', ox + plotSize, oy + plotSize + 19, { align: 'right', color: 'rgba(148,163,184,0.7)', font: '500 9px "JetBrains Mono Variable", monospace' });
        drawAxisLabel(ctx, 'x₂', ox - 26, oy - 8, { color: 'rgba(148,163,184,0.7)', font: '500 9px "JetBrains Mono Variable", monospace' });
      }

      const k = frame.centroids.length;
      const clusterColor = (c: number) => CLUSTER_COLORS[c % CLUSTER_COLORS.length];

      // Assignment lines from each assigned point to its centroid.
      for (let i = 0; i < data.points.length; i += 1) {
        const c = frame.assignments[i];
        if (c === undefined || c < 0 || c >= k) continue;
        const p = data.points[i];
        const centroid = frame.centroids[c];
        ctx.save();
        ctx.strokeStyle = rgba(clusterColor(c), 0.13);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(X(p.x), Y(p.y));
        ctx.lineTo(X(centroid.x), Y(centroid.y));
        ctx.stroke();
        ctx.restore();
      }

      // Data points: colour plus a cluster-specific marker shape.
      const highlightChanged = frame.phase === 'assign' && prevFrame && prevFrame.phase === 'update';
      for (let i = 0; i < data.points.length; i += 1) {
        const p = data.points[i];
        const c = frame.assignments[i];
        const assigned = c !== undefined && c >= 0;
        const px = X(p.x);
        const py = Y(p.y);
        const size = compact ? 2.5 : Math.max(2.7, Math.min(4, 120 / Math.sqrt(data.points.length) / 8 + 1.2));
        const fill = assigned ? rgba(clusterColor(c), 0.92) : 'rgba(148, 163, 184, 0.55)';
        drawMarker(ctx, assigned ? c : 0, px, py, size, fill, 'rgba(8, 13, 24, 0.75)', 0.9);
        if (highlightChanged && prevFrame.assignments[i] !== c) {
          ctx.save();
          ctx.strokeStyle = 'rgba(248, 250, 252, 0.6)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(px, py, size + 2.6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Centroid movement arrows + centroid markers.
      frame.centroids.forEach((centroid, c) => {
        const color = clusterColor(c);
        const cx = X(centroid.x);
        const cy = Y(centroid.y);
        if (prevFrame && (frame.phase === 'update' || frame.phase === 'converged')) {
          const before = prevFrame.centroids[c];
          if (before) {
            const dx = X(before.x);
            const dy = Y(before.y);
            if (Math.hypot(cx - dx, cy - dy) > 2.5) {
              drawArrow(ctx, dx, dy, cx, cy, rgba(color, 0.7), 1.6, 7);
            }
          }
        }
        // Halo and white ring separate centroids from data points at a glance.
        ctx.save();
        ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
        ctx.lineWidth = compact ? 1.6 : 2;
        ctx.fillStyle = 'rgba(8, 13, 24, 0.85)';
        ctx.beginPath();
        ctx.arc(cx, cy, compact ? 6.5 : 8.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        drawMarker(ctx, 3, cx, cy, compact ? 4 : 5, color, 'rgba(8, 13, 24, 0.9)', 1.3);
        if (!compact) {
          drawAxisLabel(ctx, `C${c}`, cx, cy - 15, {
            color: 'rgba(248,250,252,0.9)',
            align: 'center',
            font: '700 10px "JetBrains Mono Variable", ui-monospace, monospace',
          });
        }
      });

      if (!compact) {
        // Shape + colour legend for clusters (so colour is never the only cue).
        ctx.save();
        ctx.font = '500 9px "JetBrains Mono Variable", ui-monospace, monospace';
        for (let c = 0; c < k; c += 1) {
          const lx = 16 + c * 34;
          drawMarker(ctx, c, lx, 13, 3.4, clusterColor(c), 'rgba(8, 13, 24, 0.85)', 1);
          ctx.fillStyle = 'rgba(203, 213, 225, 0.82)';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(`C${c}`, lx + 8, 13.5);
        }
        ctx.restore();
        const status = phaseText(frame.phase, frame.iteration);
        const tone = frame.phase === 'converged' ? COLORS.success : COLORS.accent;
        drawPill(ctx, status, w - 14, 10, { align: 'right', color: tone, border: rgba(tone, 0.3), font: '600 10px "JetBrains Mono Variable", ui-monospace, monospace' });
      }
    },
    [data, t, frameOverride, compact, time],
  );

  const frameCount = data?.frames.length ?? 0;
  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      role="img"
      aria-label={
        data
          ? `K-means clustering animation with ${data.params.clusters} clusters. ${result.summary} Frame ${frameOverride !== null && frameOverride !== undefined ? Math.min(frameCount, Math.max(1, Math.floor(frameOverride) + 1)) : 'animating'}. Cluster membership is shown by both colour and marker shape.`
          : 'K-means clustering canvas'
      }
    />
  );
}
