import type { MatrixData, Vec2 } from '../../simulations/matrixTransformations/engine';
import { COLORS, drawArrow, drawAxisLabel, drawPill, rgba, useCanvas } from './canvas';
import type { RendererProps } from './types';

export function MatrixRenderer({ result, compact = false }: RendererProps) {
  const data = result.data as MatrixData | undefined;

  const canvasRef = useCanvas(
    (ctx, w, h) => {
      if (!data) return;
      const m = data.params;
      const apply = (v: Vec2): Vec2 => ({ x: m.a * v.x + m.b * v.y, y: m.c * v.x + m.d * v.y });
      const R = 3;
      const corners = [
        { x: R, y: R },
        { x: -R, y: R },
        { x: R, y: -R },
        { x: -R, y: -R },
      ].map(apply);
      const maxTransformed = corners.reduce((max, c) => Math.max(max, Math.abs(c.x), Math.abs(c.y)), 0);
      const extent = Math.max(R, maxTransformed * 1.08);
      const scale = (Math.min(w, h) * (compact ? 0.37 : 0.4)) / extent;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const X = (x: number) => cx + x * scale;
      const Y = (y: number) => cy - y * scale;

      // Original reference grid.
      ctx.save();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
      for (let i = -R; i <= R; i += 1) {
        ctx.beginPath();
        ctx.moveTo(X(i), Y(R));
        ctx.lineTo(X(i), Y(-R));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(X(-R), Y(i));
        ctx.lineTo(X(R), Y(i));
        ctx.stroke();
      }
      ctx.restore();

      // Image of the grid under M.
      ctx.save();
      ctx.lineWidth = 1.15;
      ctx.strokeStyle = rgba(COLORS.violet, 0.34);
      for (let i = -R; i <= R; i += 1) {
        const a1 = apply({ x: i, y: -R });
        const a2 = apply({ x: i, y: R });
        ctx.beginPath();
        ctx.moveTo(X(a1.x), Y(a1.y));
        ctx.lineTo(X(a2.x), Y(a2.y));
        ctx.stroke();
        const b1 = apply({ x: -R, y: i });
        const b2 = apply({ x: R, y: i });
        ctx.beginPath();
        ctx.moveTo(X(b1.x), Y(b1.y));
        ctx.lineTo(X(b2.x), Y(b2.y));
        ctx.stroke();
      }
      ctx.restore();

      // Axes of the original coordinate system.
      ctx.save();
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.5)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(X(-extent), Y(0));
      ctx.lineTo(X(extent), Y(0));
      ctx.moveTo(X(0), Y(-extent));
      ctx.lineTo(X(0), Y(extent));
      ctx.stroke();
      ctx.restore();
      drawAxisLabel(ctx, 'x', X(extent) - 4, Y(0) - 12, { color: 'rgba(226,232,240,0.65)', align: 'right', font: '600 11px "JetBrains Mono Variable", monospace' });
      drawAxisLabel(ctx, 'y', X(0) + 10, Y(extent) + 8, { color: 'rgba(226,232,240,0.65)', font: '600 11px "JetBrains Mono Variable", monospace' });
      for (let i = -R; i <= R; i += 1) {
        if (i === 0) continue;
        drawAxisLabel(ctx, String(i), X(i), Y(0) + 11, { color: 'rgba(148,163,184,0.55)', align: 'center', font: '500 9px "JetBrains Mono Variable", monospace' });
        drawAxisLabel(ctx, String(i), X(0) - 11, Y(i), { color: 'rgba(148,163,184,0.55)', align: 'right', font: '500 9px "JetBrains Mono Variable", monospace' });
      }

      // Original unit square (reference) and transformed unit square.
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(X(0), Y(1), scale, scale);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      data.unitSquare.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(X(pt.x), Y(pt.y));
        else ctx.lineTo(X(pt.x), Y(pt.y));
      });
      ctx.closePath();
      ctx.fillStyle = rgba(data.determinant < 0 ? COLORS.warning : COLORS.accent, 0.13);
      ctx.fill();
      ctx.strokeStyle = rgba(data.determinant < 0 ? COLORS.warning : COLORS.accent, 0.9);
      ctx.lineWidth = 1.8;
      ctx.shadowColor = rgba(COLORS.accent, 0.35);
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.restore();

      // Eigenvector lines behind the basis arrows.
      for (const eigen of data.eigenvectors) {
        const color = eigen.eigenvalue >= 0 ? COLORS.success : COLORS.warning;
        const reach = extent * 1.15;
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = rgba(color, 0.7);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(X(-eigen.x * reach), Y(-eigen.y * reach));
        ctx.lineTo(X(eigen.x * reach), Y(eigen.y * reach));
        ctx.stroke();
        ctx.restore();
        const labelT = Math.min(extent * 0.82, reach * 0.8);
        const lx = eigen.x * labelT;
        const ly = eigen.y * labelT;
        const scalar =
          Math.abs(m.a - m.d) < 1e-9 && Math.abs(m.b) < 1e-9 && Math.abs(m.c) < 1e-9;
        drawAxisLabel(ctx, `λ = ${eigen.eigenvalue.toFixed(2)}${scalar ? ' · all directions' : ''}`, X(lx), Y(ly) - 9, {
          color,
          align: 'center',
          font: '600 10px "JetBrains Mono Variable", ui-monospace, monospace',
        });
      }

      // Images of the basis vectors e1 and e2: the two columns of the matrix.
      const originX = X(0);
      const originY = Y(0);
      const e1 = data.basisImages.e1;
      const e2 = data.basisImages.e2;
      const arrow = (vec: Vec2, color: string, label: string) => {
        if (Math.hypot(vec.x, vec.y) < 1e-9) {
          drawAxisLabel(ctx, `${label} = 0`, originX + 8, originY - 10, { color, font: '600 10px "JetBrains Mono Variable", monospace' });
          return;
        }
        const ex = X(vec.x);
        const ey = Y(vec.y);
        const len = Math.hypot(ex - originX, ey - originY);
        const ux = (ex - originX) / (len || 1);
        const uy = (ey - originY) / (len || 1);
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        drawArrow(ctx, originX, originY, ex, ey, color, 2.4, 10);
        ctx.restore();
        drawAxisLabel(ctx, label, ex + ux * 14, ey + uy * 14, {
          color,
          align: ux >= 0 ? 'left' : 'right',
          baseline: uy >= 0 ? 'top' : 'bottom',
          font: '600 11px "JetBrains Mono Variable", ui-monospace, monospace',
        });
      };
      arrow(e1, COLORS.accent, 'M·e₁');
      arrow(e2, COLORS.violet, 'M·e₂');

      // Origin dot.
      ctx.fillStyle = COLORS.ink;
      ctx.beginPath();
      ctx.arc(originX, originY, 2.8, 0, Math.PI * 2);
      ctx.fill();

      if (!compact) {
        drawPill(ctx, data.classification, 14, 14, {
          color: data.orientation === 'reversed' ? COLORS.warning : COLORS.accent,
          border: rgba(data.orientation === 'reversed' ? COLORS.warning : COLORS.accent, 0.3),
          font: '600 11px "Inter Variable", Inter, system-ui, sans-serif',
        });
        drawPill(ctx, `det M = ${data.determinant.toFixed(3)}`, w - 14, 14, {
          align: 'right',
          color: data.determinant < 0 ? COLORS.warning : COLORS.success,
          border: rgba(data.determinant < 0 ? COLORS.warning : COLORS.success, 0.3),
        });
      }
    },
    [data, compact],
  );

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      role="img"
      aria-label={data ? `Linear transformation of the coordinate grid. ${result.summary}` : 'Matrix transformation canvas'}
    />
  );
}
