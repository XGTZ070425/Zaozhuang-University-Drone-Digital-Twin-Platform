import { BUILDINGS, SIM } from '../config'
import type { Drone, Vec3, Waypoint } from './types'

export const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
export const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => a.map((v, i) => v + (b[i] - v) * t) as Vec3
export const length = (path: Vec3[]) => path.reduce((total, point, i) => total + (i ? distance(path[i - 1], point) : 0), 0)
export function samplePath(path: Vec3[], traveled: number): { position: Vec3; next: Vec3; segment: number } {
  let left = Math.max(0, traveled)
  for (let i = 1; i < path.length; i++) {
    const d = distance(path[i - 1], path[i])
    if (left <= d) return { position: lerp(path[i - 1], path[i], d ? left / d : 1), next: path[i], segment: i }
    left -= d
  }
  return { position: [...path[path.length - 1]], next: path[path.length - 1], segment: path.length - 1 }
}
export function smoothRoute(start: Vec3, waypoints: Waypoint[]): Vec3[] {
  const points = [start, ...waypoints.map(w => w.position)]
  const result: Vec3[] = [[...start]]
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i], a = points[i - 1], b = points[i + 1]
    const vertical = Math.hypot(p[0] - a[0], p[2] - a[2]) < 1 || Math.hypot(b[0] - p[0], b[2] - p[2]) < 1
    if (vertical) { result.push([...p]); continue }
    const r = Math.min(8, distance(a, p) / 4, distance(p, b) / 4)
    const entry = lerp(p, a, r / distance(a, p)), exit = lerp(p, b, r / distance(p, b))
    result.push(entry)
    for (let s = 1; s <= 10; s++) {
      const t = s / 10
      result.push(lerp(lerp(entry, p, t), lerp(p, exit, t), t))
    }
  }
  result.push([...points[points.length - 1]])
  return result
}
export function safeReturn(position: Vec3, home: Vec3): Vec3[] {
  const h = Math.max(position[1], SIM.returnAltitude)
  const corridorZ = SIM.corridorZ
  const path: Vec3[] = [position, [position[0], h, position[2]], [position[0], h, corridorZ], [home[0], h, corridorZ], [home[0], h, home[2]], home]
  const distinct = path.filter((p, i, a) => !i || distance(p, a[i - 1]) > 0.01)
  return smoothRoute(distinct[0], distinct.slice(1).map((position, i) => ({ id: `RTH-${i}`, position, action: 'Safe return corridor' })))
}
export function validatePath(path: Vec3[]): string | null {
  if (path.length < 2) return 'A route needs at least two points.'
  if (path.some(p => p.some(v => !Number.isFinite(v)) || Math.abs(p[0]) > SIM.worldLimit || Math.abs(p[2]) > SIM.worldLimit || p[1] < 1 || p[1] > SIM.maxAltitude)) return `Outside the safe flight volume (±${SIM.worldLimit} m, altitude 1–${SIM.maxAltitude} m).`
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], end = path[i]
    for (const b of BUILDINGS) {
      const min = [b.position[0] - b.size[0] / 2 - SIM.clearance, -1, b.position[1] - b.size[2] / 2 - SIM.clearance]
      const max = [b.position[0] + b.size[0] / 2 + SIM.clearance, b.size[1] + SIM.clearance, b.position[1] + b.size[2] / 2 + SIM.clearance]
      let enter = 0, exit = 1, intersects = true
      for (let axis = 0; axis < 3; axis++) {
        const delta = end[axis] - a[axis]
        if (Math.abs(delta) < 1e-10) {
          if (a[axis] <= min[axis] || a[axis] >= max[axis]) { intersects = false; break }
        } else {
          const t1 = (min[axis] - a[axis]) / delta, t2 = (max[axis] - a[axis]) / delta
          enter = Math.max(enter, Math.min(t1, t2)); exit = Math.min(exit, Math.max(t1, t2))
          if (enter >= exit) { intersects = false; break }
        }
      }
      if (intersects) return `Route conflicts with ${b.name}; maintain ${b.size[1] + SIM.clearance} m clearance.`
    }
  }
  return null
}
// 人工飞行沿用航线的净空标准：建筑占地外扩 7 m 内必须高于楼顶 + 7 m，保证任意合法位置都能安全返航。
export function manualBlocked(position: Vec3): boolean {
  const [x, y, z] = position
  for (const b of BUILDINGS) {
    if (Math.abs(x - b.position[0]) < b.size[0] / 2 + SIM.clearance && Math.abs(z - b.position[1]) < b.size[2] / 2 + SIM.clearance && y < b.size[1] + SIM.clearance) return true
  }
  return false
}
export function landingBlocked(x: number, z: number): boolean {
  return BUILDINGS.some(b => Math.abs(x - b.position[0]) < b.size[0] / 2 + SIM.clearance && Math.abs(z - b.position[1]) < b.size[2] / 2 + SIM.clearance)
}
export function nextWaypointIndex(drone: Drone): number {
  if (drone.mission === 'Completed') return drone.waypoints.length
  let from = 1
  for (let w = 0; w < drone.waypoints.length; w++) {
    let nearest = from, best = Infinity
    for (let i = from; i < drone.path.length; i++) {
      const d = distance(drone.path[i], drone.waypoints[w].position)
      if (d < best) { best = d; nearest = i }
    }
    if (drone.segment <= nearest) return w
    from = nearest + 1
  }
  return drone.waypoints.length - 1
}
export function validateWaypoints(home: Vec3, waypoints: Waypoint[]): string | null {
  if (waypoints.length !== 6) return 'All six mission waypoints are required.'
  if (waypoints.some(w => w.position.some(v => !Number.isFinite(v)) || Math.abs(w.position[0]) > SIM.worldLimit || Math.abs(w.position[2]) > SIM.worldLimit || w.position[1] < 1 || w.position[1] > SIM.maxAltitude)) return `Waypoint must be finite and inside the safe flight volume (±${SIM.worldLimit} m, altitude 1–${SIM.maxAltitude} m).`
  if (distance(waypoints[waypoints.length - 1].position, home) > 0.01) return 'The final waypoint must be the launch pad.'
  const first = waypoints[0].position
  if (first[0] !== home[0] || first[2] !== home[2]) return 'Takeoff must stay inside the launch corridor.'
  if (waypoints.slice(0, -1).some(w => w.position[1] < SIM.minCruise)) return `Cruise altitude must be at least ${SIM.minCruise} m.`
  return validatePath(smoothRoute(home, waypoints))
}
