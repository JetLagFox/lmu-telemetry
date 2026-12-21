import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cursor } from '../../lib/cursor'
import type { TrackOutline } from '../../lib/analysis'
import { drawCarIcon } from '../../lib/carIcon'
import Icon from '../ui/Icon'
import { t } from '../../lib/i18n'

export type ColorMode = 'inputs' | 'speed' | 'gear' | 'delta'

export interface MapPath {
  X: ArrayLike<number>
  Y: ArrayLike<number>
  color: string
}

export interface MapMain {
  X: ArrayLike<number>
  Y: ArrayLike<number>
  throttle?: ArrayLike<number>
  brake?: ArrayLike<number>
  speed?: ArrayLike<number>
  gear?: ArrayLike<number>
  /** ganancia/pérdida respecto a la referencia */
  deltaRate?: ArrayLike<number>
}

interface Props {
  background?: MapPath | null
  outline?: TrackOutline | null
  main: MapMain | null
  others: MapPath[]
  colorMode: ColorMode
  markersAt: (x: number) => CarMarker[]
  corners?: MapCorner[]
  onPick?: (index: number) => void
  points?: { x: number; y: number; color: string }[]
  children?: ReactNode
  extraControls?: ReactNode
  /** zonas tapadas por capas superpuestas: el coche se centra en el hueco libre */
  inset?: { top: number; right: number; bottom: number; left: number }
}

const GEAR_COLORS = ['#888', '#ff1d43', '#ff4a0f', '#ffc531', '#2fe07a', '#4fc3ff', '#7a7aff', '#d17bff', '#ffffff']
const FOLLOW_METERS = 220 // ancho de pista visible al seguir al coche

function speedColor(v: number, min: number, max: number) {
  const f = Math.max(0, Math.min(1, (v - min) / (max - min || 1)))
  const stops = [
    [40, 80, 255],
    [0, 210, 255],
    [47, 224, 122],
    [255, 197, 49],
    [255, 29, 67],
  ]
  const p = f * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(p))
  const t = p - i
  const c = stops[i].map((a, k) => Math.round(a + (stops[i + 1][k] - a) * t))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}

interface Bounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
}

function boundsOf(X: ArrayLike<number>, Y: ArrayLike<number>, into?: Bounds): Bounds {
  const b = into ?? { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
  for (let i = 0; i < X.length; i++) {
    const x = X[i],
      y = Y[i]
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    if (x < b.minX) b.minX = x
    if (x > b.maxX) b.maxX = x
    if (y < b.minY) b.minY = y
    if (y > b.maxY) b.maxY = y
  }
  return b
}

export interface MapCorner {
  label: string
  major: boolean
  /** posición de la etiqueta T# */
  lx: number
  ly: number
  /** líneas de distancia a lo ancho de la pista (200/150/100/50 m antes del giro) */
  lines: { ax: number; ay: number; bx: number; by: number; tx: number; ty: number; text: string }[]
}

export interface CarMarker {
  x: number
  y: number
  color: string
  /** Rumbo en radianes (coordenadas del circuito, 0 = +X). */
  heading?: number
  label?: string
}

/** Meta a cuadros, más ancha que la pista, con su rótulo y una flecha con el sentido de la marcha. */
function drawFinish(ctx: CanvasRenderingContext2D, o: TrackOutline, px: (x: number) => number, py: (y: number) => number, s: number) {
  const nb = o.cx.length
  if (nb < 30) return
  // sentido de la marcha en pantalla y línea perpendicular por el centro, con el ancho real de la pista
  let fx = px(o.cx[3]) - px(o.cx[nb - 3]),
    fy = py(o.cy[3]) - py(o.cy[nb - 3])
  const fl = Math.hypot(fx, fy) || 1
  fx /= fl
  fy /= fl
  const ux = -fy,
    uy = fx
  const cx0 = (px(o.lx[0]) + px(o.rx[0])) / 2,
    cy0 = (py(o.ly[0]) + py(o.ry[0])) / 2
  // semiancho medido en perpendicular a la marcha
  const half = Math.abs((px(o.lx[0]) - px(o.rx[0])) * -fy + (py(o.ly[0]) - py(o.ry[0])) * fx) / 2
  const w = half * 2
  if (!w) return
  const ax = cx0 - ux * half,
    ay = cy0 - uy * half
  const ext = Math.max(5, w * 0.12)
  const x0 = ax - ux * ext,
    y0 = ay - uy * ext
  const len = w + ext * 2
  const sq = Math.max(3, Math.min(8, len / 10))
  const rows = 2
  ctx.save()
  ctx.lineCap = 'butt'
  // sombra
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.beginPath()
  ctx.moveTo(x0 - fx * 2, y0 - fy * 2)
  ctx.lineTo(x0 + ux * len - fx * 2, y0 + uy * len - fy * 2)
  ctx.lineTo(x0 + ux * len + fx * (sq * rows + 2), y0 + uy * len + fy * (sq * rows + 2))
  ctx.lineTo(x0 + fx * (sq * rows + 2), y0 + fy * (sq * rows + 2))
  ctx.closePath()
  ctx.fill()
  // cuadros
  const n = Math.round(len / sq)
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = (i + r) % 2 ? '#0a0e2e' : '#fff'
      const cx0 = x0 + ux * i * sq + fx * r * sq,
        cy0 = y0 + uy * i * sq + fy * r * sq
      ctx.beginPath()
      ctx.moveTo(cx0, cy0)
      ctx.lineTo(cx0 + ux * sq, cy0 + uy * sq)
      ctx.lineTo(cx0 + ux * sq + fx * sq, cy0 + uy * sq + fy * sq)
      ctx.lineTo(cx0 + fx * sq, cy0 + fy * sq)
      ctx.closePath()
      ctx.fill()
    }
  // flecha de sentido, unos metros después de la meta, en el centro de la pista
  const k = Math.min(nb - 1, Math.max(8, Math.round(Math.max(30, 26 / Math.max(s, 0.05)) / 2)))
  const hx = px(o.cx[k]),
    hy = py(o.cy[k])
  let dx = px(o.cx[Math.min(nb - 1, k + 3)]) - px(o.cx[k - 3]),
    dy = py(o.cy[Math.min(nb - 1, k + 3)]) - py(o.cy[k - 3])
  const dl = Math.hypot(dx, dy) || 1
  dx /= dl
  dy /= dl
  const L = Math.max(14, Math.min(w * 0.9, 34)),
    H = L * 0.55
  const tipx = hx + dx * L * 0.5,
    tipy = hy + dy * L * 0.5
  const bx2 = hx - dx * L * 0.5,
    by2 = hy - dy * L * 0.5
  ctx.beginPath()
  ctx.moveTo(tipx, tipy)
  ctx.lineTo(bx2 - dy * H, by2 + dx * H)
  ctx.lineTo(hx - dx * L * 0.15, hy - dy * L * 0.15)
  ctx.lineTo(bx2 + dy * H, by2 - dx * H)
  ctx.closePath()
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = 'rgba(6,10,40,0.85)'
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.fill()
  // rótulo por fuera de la pista, junto al extremo de la línea
  const lx = x0 + ux * len + ux * 8,
    ly = y0 + uy * len + uy * 8
  const label = t('META')
  ctx.font = "italic 700 12px Oswald, sans-serif"
  const tw = ctx.measureText(label).width + 14
  const lxc = lx + ux * (tw / 2 - 2),
    lyc = ly + uy * 4
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.roundRect(lxc - tw / 2, lyc - 9, tw, 18, 4)
  ctx.fill()
  ctx.fillStyle = '#0a0e2e'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, lxc, lyc + 0.5)
  ctx.restore()
}

function drawCorners(
  ctx: CanvasRenderingContext2D,
  corners: MapCorner[],
  px: (x: number) => number,
  py: (y: number) => number,
  s: number,
  vis: (x: number, y: number) => boolean,
) {
  const close = s > 1.2 // con zoom suficiente se ven las líneas de distancia
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const c of corners) {
    if (close && c.major) {
      for (const l of c.lines) {
        if (!vis(l.ax, l.ay) && !vis(l.bx, l.by)) continue
        ctx.lineCap = 'butt'
        ctx.lineWidth = 2
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'
        ctx.setLineDash([6, 4])
        ctx.beginPath()
        ctx.moveTo(px(l.ax), py(l.ay))
        ctx.lineTo(px(l.bx), py(l.by))
        ctx.stroke()
        ctx.setLineDash([])
        ctx.font = '700 11px Inter, sans-serif'
        const x = px(l.tx),
          y = py(l.ty)
        ctx.lineWidth = 3
        ctx.strokeStyle = 'rgba(6,10,40,0.9)'
        ctx.strokeText(l.text, x, y)
        ctx.fillStyle = '#fff'
        ctx.fillText(l.text, x, y)
      }
    }
    // número de curva
    if (!vis(c.lx, c.ly)) continue
    if (!close && !c.major) continue
    const x = px(c.lx),
      y = py(c.ly)
    const r = close ? 13 : 10
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = c.major ? 'rgba(6,10,40,0.9)' : 'rgba(6,10,40,0.6)'
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = c.major ? '#ffc531' : 'rgba(255,255,255,0.35)'
    ctx.stroke()
    ctx.font = `700 ${close ? 11 : 9}px Inter, sans-serif`
    ctx.fillStyle = c.major ? '#ffc531' : 'rgba(255,255,255,0.7)'
    ctx.fillText(c.label, x, y + 0.5)
  }
  ctx.restore()
}

function drawTag(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string, main: boolean, below: boolean) {
  ctx.save()
  ctx.font = `${main ? 700 : 600} 11px Inter, sans-serif`
  const w = ctx.measureText(text).width + 14
  const h = 19
  const ty = below ? y + 6 : y - 6 - h
  ctx.beginPath()
  ctx.roundRect(x - w / 2, ty, w, h, 6)
  ctx.fillStyle = main ? color : 'rgba(6,10,40,0.92)'
  ctx.fill()
  if (!main) {
    ctx.lineWidth = 1.5
    ctx.strokeStyle = color
    ctx.stroke()
  }
  ctx.fillStyle = main ? '#fff' : color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x, ty + h / 2 + 0.5)
  ctx.restore()
}

export default function TrackMap({ background, outline, main, others, colorMode, markersAt, onPick, points, children, extraControls, inset, corners }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const miniRef = useRef<HTMLCanvasElement>(null)
  const [follow, setFollow] = useState(true)
  const props = useRef({ background, outline, main, others, colorMode, markersAt, points, follow, inset, corners })
  props.current = { background, outline, main, others, colorMode, markersAt, points, follow, inset, corners }
  // centro óptico (en px) y tamaño libre del área visible
  const view = () => {
    const wrap = wrapRef.current!
    const W = wrap.clientWidth, H = wrap.clientHeight
    const i = props.current.inset ?? { top: 0, right: 0, bottom: 0, left: 0 }
    const aw = Math.max(80, W - i.left - i.right), ah = Math.max(80, H - i.top - i.bottom)
    return { W, H, aw, ah, ox: i.left + aw / 2, oy: i.top + ah / 2 }
  }

  // cámara: valores actuales y objetivo (se interpolan para un movimiento suave)
  const cam = useRef({ x: 0, y: 0, s: 1, tx: 0, ty: 0, ts: 1, init: false, zoom: 1 })
  const raf = useRef(0)
  const dirty = useRef(true)

  const fit = () => {
    const wrap = wrapRef.current
    const { outline, background, main } = props.current
    if (!wrap) return null
    const b = outline
      ? boundsOf(outline.lx, outline.ly, boundsOf(outline.rx, outline.ry))
      : background
        ? boundsOf(background.X, background.Y)
        : main
          ? boundsOf(main.X, main.Y)
          : null
    if (!b || !Number.isFinite(b.minX)) return null
    const pad = 30
    const v = view()
    const s = Math.min((v.aw - pad * 2) / (b.maxX - b.minX || 1), (v.ah - pad * 2) / (b.maxY - b.minY || 1))
    return { s, x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, b }
  }

  const carPos = () => {
    const xc = cursor.get().x
    if (xc == null) return null
    const m = props.current.markersAt(xc)[0]
    return m && Number.isFinite(m.x) && Number.isFinite(m.y) ? m : null
  }

  const updateTarget = () => {
    const c = cam.current
    const f = fit()
    if (!f) return
    if (props.current.follow) {
      const car = carPos()
      // el lado corto del hueco libre muestra ~90 m: la pista se ve ancha aunque la ventana sea baja
      c.ts = Math.min(view().aw / FOLLOW_METERS, Math.max(view().ah, 120) / 90) * c.zoom
      if (car) {
        c.tx = car.x
        c.ty = car.y
      } else if (!c.init) {
        c.tx = f.x
        c.ty = f.y
      }
    } else if (!c.init) {
      c.tx = f.x
      c.ty = f.y
      c.ts = f.s
    }
    if (!c.init) {
      c.x = c.tx
      c.y = c.ty
      c.s = c.ts
      c.init = true
    }
  }

  const draw = () => {
    const cv = canvasRef.current
    const wrap = wrapRef.current
    if (!cv || !wrap) return
    const { outline, background, main, others, colorMode, points, markersAt, corners } = props.current
    const dpr = window.devicePixelRatio || 1
    const W = wrap.clientWidth
    const H = wrap.clientHeight
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr)
      cv.height = Math.round(H * dpr)
      cv.style.width = W + 'px'
      cv.style.height = H + 'px'
    }
    const ctx = cv.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const c = cam.current
    const s = c.s
    const { ox, oy } = view()
    const px = (x: number) => ox + (x - c.x) * s
    const py = (y: number) => oy - (y - c.y) * s
    // límites visibles (para no dibujar lo que queda fuera)
    const m = 40 / s
    const vx0 = c.x - ox / s - m,
      vx1 = c.x + (W - ox) / s + m,
      vy0 = c.y - (H - oy) / s - m,
      vy1 = c.y + oy / s + m
    const vis = (x: number, y: number) => x > vx0 && x < vx1 && y > vy0 && y < vy1

    const polyline = (X: ArrayLike<number>, Y: ArrayLike<number>, closed = false) => {
      ctx.beginPath()
      let pen = false
      for (let i = 0; i < X.length; i++) {
        const x = X[i],
          y = Y[i]
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
          pen = false
          continue
        }
        if (!pen) {
          ctx.moveTo(px(x), py(y))
          pen = true
        } else ctx.lineTo(px(x), py(y))
      }
      if (closed) ctx.closePath()
    }
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    if (outline) {
      const n = outline.lx.length
      ctx.beginPath()
      ctx.moveTo(px(outline.lx[0]), py(outline.ly[0]))
      for (let i = 1; i < n; i++) ctx.lineTo(px(outline.lx[i]), py(outline.ly[i]))
      ctx.closePath()
      ctx.moveTo(px(outline.rx[0]), py(outline.ry[0]))
      for (let i = 1; i < n; i++) ctx.lineTo(px(outline.rx[i]), py(outline.ry[i]))
      ctx.closePath()
      ctx.fillStyle = s > 1 ? '#161c44' : 'rgba(120,135,200,0.16)'
      ctx.fill('evenodd')
      ctx.strokeStyle = 'rgba(255,255,255,0.42)'
      ctx.lineWidth = s > 1 ? 1.5 : 1
      polyline(outline.lx, outline.ly, true)
      ctx.stroke()
      polyline(outline.rx, outline.ry, true)
      ctx.stroke()
      if (s > 1.5) {
        ctx.setLineDash([8, 10])
        ctx.strokeStyle = 'rgba(255,255,255,0.1)'
        ctx.lineWidth = 1
        polyline(outline.cx, outline.cy, true)
        ctx.stroke()
        ctx.setLineDash([])
      }
      drawFinish(ctx, outline, px, py, s)
    } else if (background ?? main) {
      const ref = (background ?? main)!
      polyline(ref.X, ref.Y)
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'
      ctx.lineWidth = 12
      ctx.stroke()
    }

    if (background) {
      polyline(background.X, background.Y)
      ctx.strokeStyle = 'rgba(255,255,255,0.1)'
      ctx.lineWidth = 1
      ctx.stroke()
    }

    // grosor ≈ ancho del coche (2 m) al acercar
    const lineW = Math.max(2.5, Math.min(0.9 * s, 5))
    for (const o of others) {
      polyline(o.X, o.Y)
      ctx.strokeStyle = o.color
      ctx.globalAlpha = 0.9
      ctx.lineWidth = Math.max(1.5, lineW * 0.75)
      ctx.setLineDash([lineW * 2, lineW * 1.4])
      ctx.stroke()
      ctx.setLineDash([])
      ctx.globalAlpha = 1
    }

    if (main) {
      let vmin = Infinity,
        vmax = -Infinity,
        dmax = 0
      if (colorMode === 'speed' && main.speed)
        for (let i = 0; i < main.speed.length; i++) {
          vmin = Math.min(vmin, main.speed[i])
          vmax = Math.max(vmax, main.speed[i])
        }
      if (colorMode === 'delta' && main.deltaRate) for (let i = 0; i < main.deltaRate.length; i++) dmax = Math.max(dmax, Math.abs(main.deltaRate[i] || 0))
      ctx.lineWidth = lineW
      const n = main.X.length
      // tramos consecutivos del mismo color en un único trazo
      let curCol = ''
      let open = false
      for (let i = 1; i < n; i++) {
        const x0 = main.X[i - 1],
          y0 = main.Y[i - 1],
          x1 = main.X[i],
          y1 = main.Y[i]
        if (!Number.isFinite(x0) || !Number.isFinite(x1) || (!vis(x0, y0) && !vis(x1, y1))) {
          if (open) ctx.stroke()
          open = false
          continue
        }
        let col = '#fff'
        if (colorMode === 'inputs') {
          const br = main.brake?.[i] ?? 0
          const th = main.throttle?.[i] ?? 0
          if (br > 2) col = br > 60 ? '#ff3b52' : br > 25 ? '#ff6b7a' : '#ff9aa4'
          else if (th > 98) col = '#22e39a'
          else if (th > 50) col = '#74efc0'
          else if (th > 2) col = '#b3f5dc'
          else col = '#8f9ad0'
        } else if (colorMode === 'speed' && main.speed) col = speedColor(main.speed[i], vmin, vmax)
        else if (colorMode === 'gear' && main.gear) col = GEAR_COLORS[Math.max(0, Math.min(8, Math.round(main.gear[i])))]
        else if (colorMode === 'delta' && main.deltaRate) {
          const d = main.deltaRate[i] || 0
          const k = Math.min(1, Math.abs(d) / (dmax * 0.5 || 1))
          col = k < 0.15 ? '#9aa3c7' : d > 0 ? (k > 0.6 ? '#ff1d43' : '#ff8095') : k > 0.6 ? '#2fe07a' : '#a6f0c5'
        }
        if (col !== curCol || !open) {
          if (open) ctx.stroke()
          ctx.beginPath()
          ctx.strokeStyle = col
          ctx.moveTo(px(x0), py(y0))
          curCol = col
          open = true
        }
        ctx.lineTo(px(x1), py(y1))
      }
      if (open) ctx.stroke()
    }

    for (const p of points ?? []) {
      if (!vis(p.x, p.y)) continue
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(px(p.x), py(p.y), Math.max(4, Math.min(8, s * 1.5)), 0, Math.PI * 2)
      ctx.fill()
    }

    // curvas: carteles, puntos de frenada y número
    if (corners?.length) drawCorners(ctx, corners, px, py, s, vis)

    // coches
    const xc = cursor.get().x
    if (xc != null) {
      const ms = markersAt(xc)
      const L = props.current.follow ? Math.max(46, Math.min(5.5 * s, 72)) : Math.max(22, Math.min(5.5 * s, 40))
      const pts = ms.map((mk) => (Number.isFinite(mk.x) && Number.isFinite(mk.y) ? { sx: px(mk.x), sy: py(mk.y) } : null))
      // el comparado se dibuja debajo; tu coche siempre encima
      for (let i = ms.length - 1; i >= 0; i--) {
        const mk = ms[i]
        const p = pts[i]
        if (!p) continue
        const ang = mk.heading != null ? -mk.heading : 0
        drawCarIcon(ctx, p.sx, p.sy, ang, i === 0 ? L : L * 0.88, mk.color, { main: i === 0, alpha: i === 0 ? 1 : 0.9 })
      }
      if (ms.length > 1) {
        const p0 = pts[0]
        for (let i = ms.length - 1; i >= 0; i--) {
          const p = pts[i]
          if (!p || !ms[i].label) continue
          // si están cerca, tu etiqueta arriba y la del comparado abajo
          const near = p0 && i > 0 && Math.hypot(p.sx - p0.sx, p.sy - p0.sy) < 60
          drawTag(ctx, p.sx, p.sy + (near ? L * 0.55 : -L * 0.55), ms[i].label!, ms[i].color, i === 0, !!near)
        }
      }
    }
    drawMini()
  }

  const drawMini = () => {
    const cv = miniRef.current
    const f = fit()
    if (!cv || !f) return
    const W = 180,
      H = 130
    const dpr = window.devicePixelRatio || 1
    if (cv.width !== W * dpr) {
      cv.width = W * dpr
      cv.height = H * dpr
    }
    const ctx = cv.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    const { outline, main } = props.current
    const b = f.b
    const s = Math.min((W - 16) / (b.maxX - b.minX || 1), (H - 16) / (b.maxY - b.minY || 1))
    const px = (x: number) => W / 2 + (x - f.x) * s
    const py = (y: number) => H / 2 - (y - f.y) * s
    const X = outline?.cx ?? main?.X
    const Y = outline?.cy ?? main?.Y
    if (X && Y) {
      ctx.beginPath()
      for (let i = 0; i < X.length; i++) (i ? ctx.lineTo : ctx.moveTo).call(ctx, px(X[i]), py(Y[i]))
      if (outline) ctx.closePath()
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'
      ctx.lineWidth = 2
      ctx.lineJoin = 'round'
      ctx.stroke()
    }
    // meta: pequeña marca blanca cruzando la pista
    if (outline && outline.cx.length > 4) {
      const mx = px(outline.cx[0]),
        my = py(outline.cy[0])
      let dx = px(outline.cx[3]) - mx,
        dy = py(outline.cy[3]) - my
      const dl = Math.hypot(dx, dy) || 1
      dx /= dl
      dy /= dl
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2.5
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(mx - dy * 6, my + dx * 6)
      ctx.lineTo(mx + dy * 6, my - dx * 6)
      ctx.stroke()
    }
    // coche: punto con halo, sin recuadro
    const car = carPos()
    if (car) {
      const x = px(car.x),
        y = py(car.y)
      ctx.fillStyle = 'rgba(255,29,67,0.25)'
      ctx.beginPath()
      ctx.arc(x, y, 9, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ff1d43'
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, y, 4.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  }

  // bucle de animación: interpola la cámara hacia su objetivo
  const tick = () => {
    raf.current = 0
    const c = cam.current
    updateTarget()
    const k = 0.2
    const dx = c.tx - c.x,
      dy = c.ty - c.y,
      ds = c.ts - c.s
    const moving = Math.abs(dx) * c.s > 0.3 || Math.abs(dy) * c.s > 0.3 || Math.abs(ds) / c.s > 0.002
    if (moving) {
      c.x += dx * k
      c.y += dy * k
      c.s += ds * k
    } else {
      c.x = c.tx
      c.y = c.ty
      c.s = c.ts
    }
    if (moving || dirty.current) {
      dirty.current = false
      draw()
    }
    if (moving) raf.current = requestAnimationFrame(tick)
  }
  const kick = () => {
    dirty.current = true
    if (!raf.current) raf.current = requestAnimationFrame(tick)
  }

  useEffect(() => {
    kick()
  })

  useEffect(() => {
    const unsub = cursor.subscribe(kick)
    const ro = new ResizeObserver(() => {
      if (!props.current.follow) {
        const f = fit()
        if (f) {
          cam.current.ts = f.s * cam.current.zoom
          cam.current.tx = f.x
          cam.current.ty = f.y
        }
      }
      kick()
    })
    if (wrapRef.current) ro.observe(wrapRef.current)
    return () => {
      unsub()
      ro.disconnect()
      cancelAnimationFrame(raf.current)
      raf.current = 0
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setMode = (followOn: boolean) => {
    const c = cam.current
    c.zoom = 1
    props.current.follow = followOn
    setFollow(followOn)
    if (!followOn) {
      const f = fit()
      if (f) {
        c.tx = f.x
        c.ty = f.y
        c.ts = f.s
      }
    }
    kick()
  }

  const zoomBy = (k: number) => {
    const c = cam.current
    c.zoom = Math.max(0.15, Math.min(12, c.zoom * k))
    if (!props.current.follow) c.ts = c.ts * k
    kick()
  }
  const zoomRef = useRef(zoomBy)
  zoomRef.current = zoomBy

  // rueda = zoom, arrastrar = mover (sale del modo seguir), clic = ir al punto
  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      zoomRef.current(Math.exp(-e.deltaY * 0.0015))
    }
    let drag: { x: number; y: number; moved: boolean } | null = null
    const onDown = (e: MouseEvent) => {
      drag = { x: e.clientX, y: e.clientY, moved: false }
    }
    const onMove = (e: MouseEvent) => {
      if (!drag) return
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 4) {
        drag.moved = true
        if (props.current.follow) {
          props.current.follow = false
          setFollow(false)
        }
      }
      if (drag.moved) {
        const c = cam.current
        c.x -= dx / c.s
        c.y += dy / c.s
        c.tx = c.x
        c.ty = c.y
        c.ts = c.s
        drag.x = e.clientX
        drag.y = e.clientY
        kick()
      }
    }
    const onUp = (e: MouseEvent) => {
      if (drag && !drag.moved && onPickRef.current) {
        const main = props.current.main
        const wrap = wrapRef.current
        if (main && wrap) {
          const rect = el.getBoundingClientRect()
          const c = cam.current
          const wx = c.x + (e.clientX - rect.left - view().ox) / c.s
          const wy = c.y - (e.clientY - rect.top - view().oy) / c.s
          let best = -1,
            bd = Infinity
          for (let i = 0; i < main.X.length; i++) {
            const d = (main.X[i] - wx) ** 2 + (main.Y[i] - wy) ** 2
            if (d < bd) {
              bd = d
              best = i
            }
          }
          if (best >= 0) onPickRef.current(best)
        }
      }
      drag = null
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('mousedown', onDown)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('mousedown', onDown)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const onPickRef = useRef(onPick)
  onPickRef.current = onPick

  return (
    <div className="track-map" ref={wrapRef}>
      <canvas ref={canvasRef} />
      {children}
      <div className="map-controls">
        {extraControls}
        <div className="glass-group">
          <button className={`glass-btn ${follow ? 'on' : ''}`} onClick={() => setMode(true)} title={t('Seguir al coche')}>
            <Icon name="follow" />
          </button>
          <button className={`glass-btn ${!follow ? 'on' : ''}`} onClick={() => setMode(false)} title={t('Ver el circuito completo')}>
            <Icon name="circuit" />
          </button>
        </div>
      </div>
      <canvas
        ref={miniRef}
        className={`minimap ${follow ? 'show' : ''}`}
        style={{ width: 180, height: 130 }}
        onClick={() => setMode(false)}
        title={t('Ver el circuito completo')}
      />
    </div>
  )
}
