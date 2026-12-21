// Coche de resistencia (prototipo/GT) visto desde arriba, dibujado en canvas.
// Apunta a +X, centrado en el origen. L = largo total en píxeles.

function body(ctx: CanvasRenderingContext2D, L: number) {
  const x = (f: number) => f * L
  const y = (f: number) => f * L * 0.24 // semiancho
  ctx.beginPath()
  ctx.moveTo(x(0.5), y(0))
  // morro y splitter
  ctx.bezierCurveTo(x(0.5), y(0.35), x(0.49), y(0.62), x(0.46), y(0.74))
  // paso de rueda delantero
  ctx.bezierCurveTo(x(0.42), y(0.98), x(0.36), y(1.0), x(0.27), y(0.98))
  // cintura
  ctx.bezierCurveTo(x(0.18), y(0.95), x(0.12), y(0.88), x(0.02), y(0.88))
  // paso de rueda trasero
  ctx.bezierCurveTo(x(-0.1), y(0.88), x(-0.16), y(1.0), x(-0.26), y(1.0))
  ctx.bezierCurveTo(x(-0.36), y(1.0), x(-0.44), y(0.96), x(-0.47), y(0.82))
  // zaga
  ctx.lineTo(x(-0.47), y(-0.82))
  ctx.bezierCurveTo(x(-0.44), y(-0.96), x(-0.36), y(-1.0), x(-0.26), y(-1.0))
  ctx.bezierCurveTo(x(-0.16), y(-1.0), x(-0.1), y(-0.88), x(0.02), y(-0.88))
  ctx.bezierCurveTo(x(0.12), y(-0.88), x(0.18), y(-0.95), x(0.27), y(-0.98))
  ctx.bezierCurveTo(x(0.36), y(-1.0), x(0.42), y(-0.98), x(0.46), y(-0.74))
  ctx.bezierCurveTo(x(0.49), y(-0.62), x(0.5), y(-0.35), x(0.5), y(0))
  ctx.closePath()
}

function tyre(ctx: CanvasRenderingContext2D, cx: number, cy: number, l: number, w: number) {
  ctx.beginPath()
  ctx.roundRect(cx - l / 2, cy - w / 2, l, w, w * 0.35)
  ctx.fill()
}

export function drawCarIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angle: number,
  L: number,
  color: string,
  opts: { main: boolean; alpha?: number },
) {
  const H = L * 0.24
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)
  ctx.globalAlpha = opts.alpha ?? 1

  // ruedas
  ctx.fillStyle = '#0b0b12'
  const tl = L * 0.17,
    tw = H * 0.42
  for (const fx of [0.32, -0.28]) for (const sy of [1, -1]) tyre(ctx, fx * L, sy * H * 1.02, tl, tw)

  // carrocería: color plano y borde fino
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = L * 0.12
  body(ctx, L)
  ctx.fillStyle = color
  ctx.fill()
  ctx.shadowBlur = 0
  ctx.lineWidth = Math.max(1, Math.min(L * 0.025, 2))
  ctx.strokeStyle = opts.main ? '#fff' : 'rgba(255,255,255,0.6)'
  ctx.stroke()

  // lunas delantera y trasera: indican hacia dónde mira
  ctx.fillStyle = 'rgba(5,10,40,0.82)'
  const glass = (x0: number, x1: number, w0: number, w1: number) => {
    ctx.beginPath()
    ctx.moveTo(L * x0, -H * w0)
    ctx.lineTo(L * x1, -H * w1)
    ctx.lineTo(L * x1, H * w1)
    ctx.lineTo(L * x0, H * w0)
    ctx.closePath()
    ctx.fill()
  }
  glass(0.06, 0.2, 0.62, 0.48)
  glass(-0.2, -0.12, 0.5, 0.58)

  ctx.restore()
}
