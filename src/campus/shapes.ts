import type { CampusBuilding } from './data'

export type BuildingPart =
  | { round?: false; x: number; z: number; w: number; d: number; y0: number; y1: number }
  | { round: true; x: number; z: number; r: number; y0: number; y1: number }

export const buildingHeight = (b: CampusBuilding) => b.floors * 2.8

export function buildingParts(b: CampusBuilding): BuildingPart[] {
  const h = buildingHeight(b)
  const { x, z, w, d } = b
  const box = (px: number, pz: number, pw: number, pd: number, y0: number, y1: number): BuildingPart => ({ x: px, z: pz, w: pw, d: pd, y0, y1 })
  switch (b.shape) {
    case 'u': {
      const t = Math.min(8, d * 0.3)
      const tw = Math.min(7, w * 0.3)
      return [
        box(x, z - d / 2 + t / 2, w, t, 0, h),
        box(x, z + d / 2 - t / 2, w, t, 0, h * 0.9),
        box(x - w / 2 + tw / 2, z, tw, Math.max(1, d - 2 * t), 0, h),
      ]
    }
    case 'ring': {
      const t = Math.min(w, d) * 0.24
      return [
        box(x, z - d / 2 + t / 2, w, t, 0, h),
        box(x, z + d / 2 - t / 2, w, t, 0, h * 0.94),
        box(x - w / 2 + t / 2, z, t, Math.max(1, d - 2 * t), 0, h * 0.98),
        box(x + w / 2 - t / 2, z, t, Math.max(1, d - 2 * t), 0, h * 0.98),
      ]
    }
    case 'comb': {
      const t = d * 0.2
      const spine = w * 0.15
      return [
        box(x + w * 0.055, z - d * 0.34, w * 0.79, t, 0, h),
        box(x + w * 0.055, z, w * 0.79, t, 0, h * 0.96),
        box(x + w * 0.055, z + d * 0.34, w * 0.79, t, 0, h),
        box(x - w / 2 + spine / 2, z, spine, d, 0, h * 1.02),
      ]
    }
    case 'h': {
      const t = d * 0.3
      return [
        box(x, z - d / 2 + t / 2, w, t, 0, h),
        box(x, z + d / 2 - t / 2, w, t, 0, h),
        box(x, z, w * 0.3, Math.max(1, d - 2 * t), 0, h * 0.96),
      ]
    }
    case 'dome': {
      const barD = d * 0.62
      const r = w * 0.115
      return [
        box(x, z + d * 0.14, w, barD, 0, h * 0.88),
        box(x - w / 2 + w * 0.08, z, w * 0.16, d * 0.94, 0, h * 0.95),
        box(x + w / 2 - w * 0.08, z, w * 0.16, d * 0.94, 0, h * 0.95),
        { round: true, x, z: z - d * 0.15, r, y0: h * 0.86, y1: h * 1.02 },
        box(x, z + d / 2 + 1.1, w * 0.42, 2.2, 0, 0.6),
      ]
    }
    case 'rotunda': {
      return [
        box(x, z, w * 0.7, d * 0.7, 0, h),
        { round: true, x, z, r: w * 0.27, y0: 0, y1: h * 1.1 },
        box(x - w * 0.37, z, w * 0.2, d * 0.46, 0, h * 0.78),
        box(x + w * 0.37, z, w * 0.2, d * 0.46, 0, h * 0.78),
        box(x, z - d * 0.33, w * 0.22, d * 0.18, 0, h * 0.7),
      ]
    }
    case 'arena': {
      return [
        box(x, z, w, d * 0.86, 0, h * 0.74),
        box(x, z - d * 0.43 + d * 0.06, w * 0.94, d * 0.1, 0, h * 0.46),
        box(x, z + d * 0.43 - d * 0.06, w * 0.94, d * 0.1, 0, h * 0.46),
      ]
    }
    case 'gate': {
      return [
        box(x - w * 0.42, z, w * 0.16, d * 1.3, 0, h * 1.15),
        box(x + w * 0.42, z, w * 0.16, d * 1.3, 0, h * 1.15),
        box(x, z, w, d, h * 0.76, h * 1.08),
        box(x, z, w * 0.3, d * 0.8, 0, h * 0.86),
      ]
    }
    default:
      return [box(x, z, w, d, 0, h)]
  }
}

export const LAKE_POINTS: [number, number][] = [
  [89, -28.5], [93.5, -27], [97.5, -22.5], [99, -16], [100.2, -9.5], [98.4, -3.8], [94.6, -0.6], [92, 2.2],
  [88.5, 3.8], [85.4, 1], [84.2, -4], [81, -7.2], [78.6, -12.5], [79, -18.5], [81.4, -23.5], [85, -27],
]

/** 将闭合多段线转换为经过平滑的 SVG path（x→x, z→y） */
export function smoothClosedPath(points: [number, number][], tension = 0.22): string {
  const n = points.length
  if (!n) return ''
  const at = (i: number) => points[(i + n) % n]
  let d = `M${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2)
    const c1x = p1[0] + (p2[0] - p0[0]) * tension, c1y = p1[1] + (p2[1] - p0[1]) * tension
    const c2x = p2[0] - (p3[0] - p1[0]) * tension, c2y = p2[1] - (p3[1] - p1[1]) * tension
    d += ` C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`
  }
  return d + 'Z'
}

/** 平滑闭合曲线采样点（供 Three.js Shape 使用），坐标保持 (x, z) */
export function smoothClosedPoints(points: [number, number][], tension = 0.22, steps = 6): [number, number][] {
  const n = points.length
  const at = (i: number) => points[(i + n) % n]
  const out: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2)
    const c1 = [p1[0] + (p2[0] - p0[0]) * tension, p1[1] + (p2[1] - p0[1]) * tension]
    const c2 = [p2[0] - (p3[0] - p1[0]) * tension, p2[1] - (p3[1] - p1[1]) * tension]
    for (let s = 0; s < steps; s++) {
      const t = s / steps, u = 1 - t
      const x = u * u * u * p1[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p2[0]
      const z = u * u * u * p1[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p2[1]
      out.push([x, z])
    }
  }
  return out
}
