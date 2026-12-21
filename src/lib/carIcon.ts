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
  // halo de color para leerlo sobre cualquier trazada
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, L * 0.75)
  g.addColorStop(0, color + (opts.main ? '55' : '33'))
  g.addColorStop(1, color + '00')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(0, 0, L * 0.75, 0, Math.PI * 2)
  ctx.fill()

  ctx.rotate(angle)
  ctx.globalAlpha = opts.alpha ?? 1

  // sombra
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = L * 0.18
  ctx.shadowOffsetY = L * 0.03
  body(ctx, L)
  ctx.fillStyle = '#000'
  ctx.fill()
  ctx.restore()

  // ruedas (asoman un poco por fuera de la carrocería)
  ctx.fillStyle = '#0b0b12'
  const tl = L * 0.17,
    tw = H * 0.42
  for (const fx of [0.34, -0.27]) for (const sy of [1, -1]) tyre(ctx, fx * L, sy * H * 0.95, tl, tw)

  // carrocería
  body(ctx, L)
  const bg = ctx.createLinearGradient(0, -H, 0, H)
  bg.addColorStop(0, shade(color, -0.25))
  bg.addColorStop(0.5, shade(color, 0.12))
  bg.addColorStop(1, shade(color, -0.25))
  ctx.fillStyle = bg
  ctx.fill()
  ctx.lineWidth = Math.max(1, Math.min(L * 0.025, 2.2))
  ctx.strokeStyle = opts.main ? '#fff' : 'rgba(255,255,255,0.7)'
  ctx.stroke()

  // capó: tomas de aire
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  for (const sy of [1, -1]) {
    ctx.beginPath()
    ctx.ellipse(L * 0.3, sy * H * 0.42, L * 0.07, H * 0.13, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // cabina (burbuja de cristal)
  ctx.beginPath()
  ctx.moveTo(L * 0.2, 0)
  ctx.bezierCurveTo(L * 0.18, H * 0.5, L * 0.02, H * 0.56, -L * 0.1, H * 0.48)
  ctx.lineTo(-L * 0.1, -H * 0.48)
  ctx.bezierCurveTo(L * 0.02, -H * 0.56, L * 0.18, -H * 0.5, L * 0.2, 0)
  ctx.closePath()
  const cg = ctx.createLinearGradient(L * 0.2, 0, -L * 0.1, 0)
  cg.addColorStop(0, '#2a3a7a')
  cg.addColorStop(1, '#070b26')
  ctx.fillStyle = cg
  ctx.fill()
  // reflejo
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'
  ctx.lineWidth = Math.max(0.8, L * 0.015)
  ctx.beginPath()
  ctx.moveTo(L * 0.15, -H * 0.2)
  ctx.quadraticCurveTo(L * 0.1, -H * 0.38, L * 0.02, -H * 0.4)
  ctx.stroke()

  // aleta de tiburón y franja central
  ctx.fillStyle = 'rgba(255,255,255,0.85)'
  ctx.fillRect(-L * 0.4, -H * 0.06, L * 0.3, H * 0.12)
  ctx.fillRect(L * 0.22, -H * 0.05, L * 0.24, H * 0.1)

  // faros
  ctx.fillStyle = '#fffbe0'
  for (const sy of [1, -1]) {
    ctx.beginPath()
    ctx.ellipse(L * 0.455, sy * H * 0.6, L * 0.025, H * 0.16, sy * 0.5, 0, Math.PI * 2)
    ctx.fill()
  }

  // alerón trasero con derivas
  ctx.fillStyle = '#10121e'
  ctx.beginPath()
  ctx.roundRect(-L * 0.53, -H * 0.98, L * 0.08, H * 1.96, L * 0.015)
  ctx.fill()
  ctx.fillStyle = shade(color, -0.1)
  for (const sy of [1, -1]) ctx.fillRect(-L * 0.54, sy > 0 ? H * 0.9 : -H * 1.02, L * 0.12, H * 0.12)
  // pilotos traseros
  ctx.fillStyle = '#ff2a2a'
  for (const sy of [1, -1]) ctx.fillRect(-L * 0.475, sy > 0 ? H * 0.55 : -H * 0.75, L * 0.015, H * 0.2)

  ctx.restore()
}

/** Aclara (k>0) u oscurece (k<0) un color #rrggbb. */
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1, 7), 16)
  const f = (c: number) => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k))
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`
}
