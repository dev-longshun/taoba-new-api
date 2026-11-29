/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { useEffect, useRef } from 'react'

import { useTheme } from '@/context/theme-provider'

const CELL = 12
const LEVELS = 26
const SPEED = 6

const LINE_RGB = { dark: '99,118,255', light: '59,79,224' } as const

// A few slowly drifting hills plus low-frequency waves make the terrain.
const HILLS = [
  { x: 0.18, y: 0.12, r: 0.16, h: 1.25, sx: 0.021, sy: 0.017, p: 0 },
  { x: 0.78, y: 0.72, r: 0.24, h: -1.1, sx: 0.015, sy: 0.023, p: 2 },
  { x: 0.52, y: 0.45, r: 0.32, h: 0.7, sx: 0.012, sy: 0.01, p: 4 },
  { x: 0.95, y: 0.15, r: 0.2, h: -0.8, sx: 0.019, sy: 0.014, p: 1 },
]

/**
 * Animated topographic contour lines (marching squares on a canvas).
 * Runs at the display refresh rate; time and pointer smoothing are
 * time-based so motion feels the same at 60 Hz and 120 Hz. Pauses when
 * off screen or in a background tab, and draws a single still frame when
 * the user prefers reduced motion.
 */
export function ContourBackground(props: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const { resolvedTheme } = useTheme()
  const rgbRef = useRef<string>(LINE_RGB[resolvedTheme])
  const redrawRef = useRef<() => void>(() => {})

  useEffect(() => {
    rgbRef.current = LINE_RGB[resolvedTheme]
    redrawRef.current()
  }, [resolvedTheme])

  useEffect(() => {
    const cv = canvasRef.current
    const ctx = cv?.getContext('2d')
    const host = cv?.parentElement
    if (!cv || !ctx || !host) return

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let W = 0
    let H = 0
    let dpr = 1
    let cols = 0
    let rows = 0
    let field = new Float32Array(0)
    let colX = new Float32Array(0)
    let rowY = new Float32Array(0)
    let sinX = new Float32Array(0)
    let t = 0
    const mouse = { x: 0, y: 0, tx: 0, ty: 0, a: 0, ta: 0, seen: false }
    const hs = HILLS.map(() => ({ x: 0, y: 0, k: 0, h: 0 }))

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      W = cv.clientWidth
      H = cv.clientHeight || 1
      cv.width = Math.round(W * dpr)
      cv.height = Math.round(H * dpr)
      cols = Math.ceil(W / CELL) + 2
      rows = Math.ceil(H / CELL) + 2
      field = new Float32Array(cols * rows)
      colX = new Float32Array(cols)
      rowY = new Float32Array(rows)
      sinX = new Float32Array(cols)
      for (let i = 0; i < cols; i++) colX[i] = (i * CELL) / H
      for (let j = 0; j < rows; j++) rowY[j] = (j * CELL) / H
    }

    const sample = () => {
      const asp = W / H
      for (let n = 0; n < HILLS.length; n++) {
        const h = HILLS[n]
        const o = hs[n]
        o.x = (h.x + Math.sin(t * h.sx + h.p) * 0.08) * asp
        o.y = h.y + Math.cos(t * h.sy * 1.3 + h.p) * 0.07
        o.k = 1 / (h.r * h.r * 2)
        o.h = h.h
      }
      for (let i = 0; i < cols; i++) {
        sinX[i] = Math.sin(colX[i] * 2.1 + t * 0.05) * 0.35
      }
      const mx = mouse.x / H
      const my = mouse.y / H
      const ma = mouse.a * 0.45
      const useMouse = mouse.a > 0.002
      for (let j = 0; j < rows; j++) {
        const y = rowY[j]
        const base = j * cols
        for (let i = 0; i < cols; i++) {
          const x = colX[i]
          let v =
            sinX[i] +
            Math.sin(y * 2.7 - x * 1.2 - t * 0.04) * 0.3 +
            Math.sin((x + y) * 1.3 + t * 0.03) * 0.25
          for (let n = 0; n < hs.length; n++) {
            const o = hs[n]
            const dx = x - o.x
            const dy = y - o.y
            v += o.h * Math.exp(-(dx * dx + dy * dy) * o.k)
          }
          if (useMouse) {
            const dx = x - mx
            const dy = y - my
            v += ma * Math.exp(-(dx * dx + dy * dy) * 83)
          }
          field[base + i] = v
        }
      }
    }

    const draw = () => {
      if (!W) return
      sample()
      let lo = Infinity
      let hi = -Infinity
      for (let k = 0; k < field.length; k++) {
        const v = field[k]
        if (v < lo) lo = v
        if (v > hi) hi = v
      }
      const step = (hi - lo) / LEVELS
      const minor = new Path2D()
      const major = new Path2D()
      // One pass: each cell only handles the iso levels inside its value
      // range; all segments go into two paths stroked once each.
      for (let j = 0; j < rows - 1; j++) {
        const y = j * CELL
        const r0 = j * cols
        const r1 = r0 + cols
        for (let i = 0; i < cols - 1; i++) {
          const a = field[r0 + i]
          const b = field[r0 + i + 1]
          const c = field[r1 + i + 1]
          const d = field[r1 + i]
          let L0 = Math.ceil((Math.min(a, b, c, d) - lo) / step)
          let L1 = Math.floor((Math.max(a, b, c, d) - lo) / step)
          if (L0 < 1) L0 = 1
          if (L1 > LEVELS - 1) L1 = LEVELS - 1
          if (L0 > L1) continue
          const x = i * CELL
          const X1 = x + CELL
          const Y1 = y + CELL
          for (let L = L0; L <= L1; L++) {
            const iso = lo + step * L
            const p = L % 5 === 0 ? major : minor
            const idx =
              (a > iso ? 1 : 0) |
              (b > iso ? 2 : 0) |
              (c > iso ? 4 : 0) |
              (d > iso ? 8 : 0)
            if (idx === 0 || idx === 15) continue
            const tx = x + (CELL * (iso - a)) / (b - a)
            const ry = y + (CELL * (iso - b)) / (c - b)
            const bx = x + (CELL * (iso - d)) / (c - d)
            const ly = y + (CELL * (iso - a)) / (d - a)
            switch (idx) {
              case 1:
              case 14:
                p.moveTo(x, ly)
                p.lineTo(tx, y)
                break
              case 2:
              case 13:
                p.moveTo(tx, y)
                p.lineTo(X1, ry)
                break
              case 3:
              case 12:
                p.moveTo(x, ly)
                p.lineTo(X1, ry)
                break
              case 4:
              case 11:
                p.moveTo(X1, ry)
                p.lineTo(bx, Y1)
                break
              case 6:
              case 9:
                p.moveTo(tx, y)
                p.lineTo(bx, Y1)
                break
              case 7:
              case 8:
                p.moveTo(x, ly)
                p.lineTo(bx, Y1)
                break
              case 5:
                p.moveTo(x, ly)
                p.lineTo(tx, y)
                p.moveTo(X1, ry)
                p.lineTo(bx, Y1)
                break
              case 10:
                p.moveTo(tx, y)
                p.lineTo(X1, ry)
                p.moveTo(bx, Y1)
                p.lineTo(x, ly)
                break
            }
          }
        }
      }
      const rgb = rgbRef.current
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      ctx.strokeStyle = `rgba(${rgb},0.2)`
      ctx.lineWidth = 0.8
      ctx.stroke(minor)
      ctx.strokeStyle = `rgba(${rgb},0.55)`
      ctx.lineWidth = 1.15
      ctx.stroke(major)
    }

    let running = false
    let lastT = 0
    let onScreen = true
    let rafId = 0

    const frame = (now: number) => {
      if (!running) return
      const dt = Math.min((now - lastT) / 1000, 0.1)
      lastT = now
      t += dt * SPEED
      const k = 1 - Math.exp(-dt / 0.07)
      const ka = 1 - Math.exp(-dt / 0.25)
      mouse.x += (mouse.tx - mouse.x) * k
      mouse.y += (mouse.ty - mouse.y) * k
      mouse.a += (mouse.ta - mouse.a) * ka
      draw()
      rafId = requestAnimationFrame(frame)
    }

    const setRunning = () => {
      const want = onScreen && !document.hidden && !reduce
      if (want && !running) {
        running = true
        lastT = performance.now()
        rafId = requestAnimationFrame(frame)
      } else if (!want && running) {
        running = false
        cancelAnimationFrame(rafId)
      }
    }

    const onMove = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect()
      mouse.tx = e.clientX - r.left
      mouse.ty = e.clientY - r.top
      if (!mouse.seen) {
        mouse.x = mouse.tx
        mouse.y = mouse.ty
        mouse.seen = true
      }
      mouse.ta = 1
    }
    const onLeave = () => {
      mouse.ta = 0
    }
    const onResize = () => {
      resize()
      draw()
    }

    const io = new IntersectionObserver((entries) => {
      onScreen = entries[0]?.isIntersecting ?? true
      setRunning()
    })
    const ro = new ResizeObserver(onResize)

    resize()
    draw()
    redrawRef.current = draw
    io.observe(cv)
    ro.observe(cv)
    document.addEventListener('visibilitychange', setRunning)
    host.addEventListener('pointermove', onMove, { passive: true })
    host.addEventListener('pointerleave', onLeave)
    setRunning()

    return () => {
      running = false
      cancelAnimationFrame(rafId)
      redrawRef.current = () => {}
      io.disconnect()
      ro.disconnect()
      document.removeEventListener('visibilitychange', setRunning)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerleave', onLeave)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden='true'
      className={props.className}
      style={{ display: 'block', width: '100%', height: '100%' }}
    />
  )
}
