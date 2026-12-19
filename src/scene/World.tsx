import { memo, useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { CAMPUS_BOUNDS, CAMPUS_BUILDINGS, CAMPUS_AREAS, CAMPUS_ROADS, CAMPUS_PATHS } from '../campus/data'
import type { PlaceCategory } from '../campus/data'
import { buildingParts, buildingHeight, smoothClosedPoints, LAKE_POINTS } from '../campus/shapes'
import { PADS } from '../config'

const EXTERIOR: Record<PlaceCategory, string> = {
  教学科研: '#8a9792', 行政文化: '#a69a86', 生活服务: '#738a8a', 体育运动: '#6e8a96', 景观地标: '#9e866a', 校门: '#a3906f',
}
const ADDED = '#b2977a'
const ROOF = '#3a4c4e'
const ACCENT = '#e0a76c'
const WINDOW = '#1f323a'

type Bucket = { color: string; temperature: number; glow: boolean; geos: THREE.BufferGeometry[] }

class Builder {
  buckets = new Map<string, Bucket>()
  private put(key: string, geo: THREE.BufferGeometry, color: string, temperature: number, glow: boolean) {
    let bucket = this.buckets.get(key)
    if (!bucket) { bucket = { color, temperature, glow, geos: [] }; this.buckets.set(key, bucket) }
    bucket.geos.push(geo)
  }
  private matrix(x: number, y: number, z: number, opt?: { rotX?: number; rotY?: number; rotZ?: number; sx?: number; sy?: number; sz?: number }) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(opt?.rotX ?? 0, opt?.rotY ?? 0, opt?.rotZ ?? 0))
    return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(opt?.sx ?? 1, opt?.sy ?? 1, opt?.sz ?? 1))
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, temperature: number, opt: { rotX?: number; rotY?: number; rotZ?: number; glow?: boolean } = {}) {
    const geo = new THREE.BoxGeometry(w, h, d)
    geo.applyMatrix4(this.matrix(x, y, z, opt))
    const glow = !!opt.glow
    this.put(`${color}|${temperature}|${glow ? 1 : 0}`, geo, color, temperature, glow)
  }
  cyl(x: number, y: number, z: number, rTop: number, rBottom: number, h: number, color: string, temperature: number, opt: { rotX?: number; rotY?: number; rotZ?: number; segments?: number; glow?: boolean } = {}) {
    const geo = new THREE.CylinderGeometry(rTop, rBottom, h, opt.segments ?? 12)
    geo.applyMatrix4(this.matrix(x, y, z, opt))
    const glow = !!opt.glow
    this.put(`${color}|${temperature}|${glow ? 1 : 0}`, geo, color, temperature, glow)
  }
  dome(x: number, y: number, z: number, r: number, color: string, temperature: number, opt: { sy?: number; glow?: boolean } = {}) {
    const geo = new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)
    geo.applyMatrix4(this.matrix(x, y, z, { sy: opt.sy ?? 1 }))
    const glow = !!opt.glow
    this.put(`${color}|${temperature}|${glow ? 1 : 0}`, geo, color, temperature, glow)
  }
  flat(points: [number, number][], y: number, color: string, temperature: number, holes: [number, number][][] = [], glow = false) {
    const shape = new THREE.Shape()
    points.forEach(([px, pz], i) => (i ? shape.lineTo(px, -pz) : shape.moveTo(px, -pz)))
    shape.closePath()
    for (const hole of holes) {
      const path = new THREE.Path()
      hole.forEach(([px, pz], i) => (i ? path.lineTo(px, -pz) : path.moveTo(px, -pz)))
      path.closePath(); shape.holes.push(path)
    }
    const geo = new THREE.ShapeGeometry(shape)
    geo.rotateX(-Math.PI / 2)
    geo.translate(0, y, 0)
    this.put(`${color}|${temperature}|${glow ? 1 : 0}`, geo, color, temperature, glow)
  }
}

function roundedRect(cx: number, cz: number, w: number, d: number, r: number, seg = 7): [number, number][] {
  const rr = Math.max(0.01, Math.min(r, w / 2, d / 2))
  const pts: [number, number][] = []
  const corners: [number, number, number][] = [
    [cx + w / 2 - rr, cz - d / 2 + rr, -Math.PI / 2], [cx + w / 2 - rr, cz + d / 2 - rr, 0],
    [cx - w / 2 + rr, cz + d / 2 - rr, Math.PI / 2], [cx - w / 2 + rr, cz - d / 2 + rr, Math.PI],
  ]
  for (const [ox, oz, start] of corners) for (let i = 0; i <= seg; i++) {
    const a = start + (i / seg) * (Math.PI / 2)
    pts.push([ox + Math.cos(a) * rr, oz + Math.sin(a) * rr])
  }
  return pts
}

function merge(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertices = 0, indices = 0
  for (const g of geos) { vertices += g.getAttribute('position').count; indices += g.index ? g.index.count : g.getAttribute('position').count }
  const position = new Float32Array(vertices * 3), normal = new Float32Array(vertices * 3), uv = new Float32Array(vertices * 2), index = new Uint32Array(indices)
  let vo = 0, io = 0
  for (const g of geos) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv')
    position.set(p.array as Float32Array, vo * 3)
    if (n) normal.set(n.array as Float32Array, vo * 3)
    if (u) uv.set(u.array as Float32Array, vo * 2)
    const gi = g.index
    if (gi) for (let i = 0; i < gi.count; i++) index[io++] = gi.getX(i) + vo
    else for (let i = 0; i < p.count; i++) index[io++] = i + vo
    vo += p.count
  }
  const merged = new THREE.BufferGeometry()
  merged.setAttribute('position', new THREE.BufferAttribute(position, 3))
  merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  merged.setIndex(new THREE.BufferAttribute(index, 1))
  geos.forEach(g => g.dispose())
  return merged
}

function rng(seed: number) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const segDist = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz
  const t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l)) : 0
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t))
}

function groundTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#16282b'; ctx.fillRect(0, 0, 256, 256)
  const r = rng(77)
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)'
    ctx.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2)
  }
  ctx.strokeStyle = 'rgba(120,170,170,0.06)'; ctx.lineWidth = 1
  for (let i = 0; i <= 256; i += 32) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke() }
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(14, 14); texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function addTrees(B: Builder) {
  const rand = rng(20261217)
  const obstacles: [number, number, number, number][] = []
  for (const b of CAMPUS_BUILDINGS) obstacles.push([b.x - b.w / 2 - 2.4, b.z - b.d / 2 - 2.4, b.x + b.w / 2 + 2.4, b.z + b.d / 2 + 2.4])
  for (const a of CAMPUS_AREAS) {
    if (a.kind === 'track') obstacles.push([a.x - a.w / 2 - 2, a.z - a.d / 2 - 2, a.x + a.w / 2 + 2, a.z + a.d / 2 + 2])
    if (a.kind === 'courts') obstacles.push([a.x - a.w / 2 - 1.2, a.z - a.d / 2 - 1.2, a.x + a.w / 2 + 1.2, a.z + a.d / 2 + 1.2])
    if (a.kind === 'reserve') obstacles.push([a.x - a.w / 2 - 1, a.z - a.d / 2 - 1, a.x + a.w / 2 + 1, a.z + a.d / 2 + 1])
    if (a.kind === 'plaza') obstacles.push([a.x - a.w / 2 + 4, a.z - 3, a.x + a.w / 2 - 4, a.z + a.d / 2])
  }
  const placed: [number, number][] = []
  const allowed = (x: number, z: number, minGap = 3.1) => {
    if (x < CAMPUS_BOUNDS.x + 3 || x > CAMPUS_BOUNDS.x + CAMPUS_BOUNDS.w - 3 || z < CAMPUS_BOUNDS.z + 3 || z > CAMPUS_BOUNDS.z + CAMPUS_BOUNDS.d - 3) return false
    for (const [x0, z0, x1, z1] of obstacles) if (x > x0 && x < x1 && z > z0 && z < z1) return false
    if (x > 77 && x < 101 && z > -29.5 && z < 5) return false
    if (x > 75 && x < 108 && z > -41 && z < 13 && (Math.abs(z + 41) < 2.6 || Math.abs(z - 13) < 2.6 || Math.abs(x - 75) < 2.6 || Math.abs(x - 108) < 2.6)) return false
    for (const road of CAMPUS_ROADS) for (let i = 1; i < road.points.length; i++) if (segDist(x, z, road.points[i - 1][0], road.points[i - 1][1], road.points[i][0], road.points[i][1]) < road.width / 2 + 1.5) return false
    for (const path of CAMPUS_PATHS) for (let i = 1; i < path.length; i++) if (segDist(x, z, path[i - 1][0], path[i - 1][1], path[i][0], path[i][1]) < 1.6) return false
    for (const pad of PADS) if (Math.hypot(x - pad.position[0], z - pad.position[2]) < 4.6) return false
    for (const [px, pz] of placed) if (Math.hypot(x - px, z - pz) < minGap) return false
    return true
  }
  const colors = ['#2f5d4c', '#3a6b52', '#28503f', '#3f6f58']
  const tree = (x: number, z: number, s = 1) => {
    placed.push([x, z])
    const t = 19
    B.cyl(x, 0.2 + 0.75 * s, z, 0.16 * s, 0.24 * s, 1.5 * s, '#4b3b2d', 20, { segments: 6 })
    const c = colors[Math.floor(rand() * colors.length)]
    B.cyl(x, 0.2 + 2.1 * s, z, 0.02, 1.35 * s, 2.5 * s, c, t, { segments: 7 })
    B.cyl(x, 0.2 + 3.25 * s, z, 0.02, 0.92 * s, 1.8 * s, c, t, { segments: 7 })
  }
  // 诗泉湖公园密林
  let tries = 0, count = 0
  while (count < 62 && tries++ < 900) {
    const x = 69 + rand() * 42, z = -47 + rand() * 62
    if (!allowed(x, z, 2.7)) continue
    tree(x, z, 0.85 + rand() * 0.75); count++
  }
  // 中轴花园
  tries = 0; count = 0
  while (count < 30 && tries++ < 500) {
    const x = -21 + rand() * 42, z = -82 + rand() * 58
    if (!allowed(x, z, 2.9)) continue
    tree(x, z, 0.8 + rand() * 0.6); count++
  }
  // 校园其余绿地
  tries = 0; count = 0
  while (count < 120 && tries++ < 2600) {
    const x = CAMPUS_BOUNDS.x + 4 + rand() * (CAMPUS_BOUNDS.w - 8), z = CAMPUS_BOUNDS.z + 4 + rand() * (CAMPUS_BOUNDS.d - 8)
    if (!allowed(x, z, 3.4)) continue
    tree(x, z, 0.75 + rand() * 0.7); count++
  }
  // 中轴大道行道树
  for (const x of [-7, 7]) for (const z of [30, 37, 44, 51, 58]) if (allowed(x, z, 2.2)) tree(x, z, 0.9)
}

function createCampus() {
  const B = new Builder()
  const T = 22

  // 大地与校园基座
  B.box(-2, -0.35, -56, 980, 0.5, 980, '#15272a', T)
  B.box(-1, -0.08, -56, CAMPUS_BOUNDS.w, 0.42, CAMPUS_BOUNDS.d, '#1e332f', 21)
  B.box(-1, 0.05, -56, CAMPUS_BOUNDS.w + 3, 0.26, CAMPUS_BOUNDS.d + 3, '#31474a', 21)
  B.box(-1, 0.11, -56, CAMPUS_BOUNDS.w - 1.2, 0.2, CAMPUS_BOUNDS.d - 1.2, '#1f3631', 21)
  // 校外环境体块
  const outside: [number, number, number, number, number][] = [
    [-170, 40, 46, 20, 14], [-176, -60, 40, 26, 20], [-168, -150, 44, 22, 12], [164, 30, 48, 22, 18], [170, -80, 42, 24, 22],
    [162, -160, 44, 20, 13], [-70, 138, 56, 24, 18], [20, 142, 50, 20, 15], [96, 140, 44, 22, 12], [-150, 132, 40, 22, 10], [150, 128, 46, 20, 16],
    [-50, -246, 50, 22, 14], [40, -250, 56, 24, 18], [130, -244, 42, 20, 11], [-140, -242, 46, 24, 16],
  ]
  for (const [x, z, w, d, h] of outside) {
    B.box(x, h / 2, z, w, h, d, '#1d3034', 23)
    B.box(x, h + 0.2, z, w + 0.6, 0.4, d + 0.6, '#2c4347', 23)
  }
  // 校外环路
  for (const [x, z, w, d] of [[0, 92, 360, 9], [0, -212, 360, 9], [-152, -60, 9, 310], [152, -60, 9, 310]]) B.box(x, 0.02, z, w, 0.12, d, '#22353a', 22)

  // 绿地（在建筑之下打底）
  for (const a of CAMPUS_AREAS) {
    if (a.kind === 'park') {
      B.flat(roundedRect(a.x, a.z, a.w, a.d, Math.min(a.w, a.d) * 0.24), 0.21, a.id === 'lake-park' ? '#1d4037' : '#204036', 20)
      if (a.id === 'lake-park') {
        // 湖滨公园步道
        for (const [x, z, w, d] of [[75, -14, 1.3, 55], [91.5, -41, 34, 1.3], [91.5, 13, 36, 1.3], [108, -14, 1.3, 55]]) B.box(x, 0.23, z, w, 0.06, d, '#6f6a55', 21)
      }
      if (a.id === 'garden-axis') {
        B.flat(roundedRect(0, -55, 6, 27, 1), 0.235, '#5d5b4c', 22)
        B.cyl(0, 0.26, -55, 4.2, 4.2, 0.07, '#7c745f', 22, { segments: 24 })
        B.cyl(0, 0.3, -55, 2.8, 2.8, 0.07, '#2c5a47', 21, { segments: 20 })
      }
    }
    if (a.kind === 'reserve') {
      B.flat(roundedRect(a.x, a.z, a.w, a.d, 1.2), 0.225, '#253d3b', 22)
      for (let i = -4; i <= 4; i++) B.box(a.x, 0.26, a.z + i * 4, a.w - 2, 0.04, 0.5, '#365652', 22, { rotY: 0.5 })
    }
    if (a.kind === 'plaza') {
      B.flat(roundedRect(a.x, a.z + 1, a.w, a.d - 2, 2.4), 0.2, '#3d3b33', 24)
      B.box(0, 0.24, 43, 5, 0.06, 28, '#8a7d63', 24)
      for (const zz of [48, 54, 38]) B.box(0, 0.27, zz, 4.4, 0.04, 0.35, '#c9b68d', 24)
      for (const sx of [-11.5, 11.5]) for (const zz of [34, 52]) {
        B.flat(roundedRect(sx, zz, 6.5, 4.2, 0.7), 0.24, '#2e5a44', 21)
        B.box(sx, 0.29, zz, 5.2, 0.06, 2.9, '#4c4a3d', 22)
      }
      B.cyl(0, 0.25, 35, 3.4, 3.4, 0.08, '#716a57', 24, { segments: 22 })
      B.cyl(0, 0.3, 35, 2.3, 2.3, 0.08, '#2c5a47', 21, { segments: 20 })
    }
  }

  // 湖体与湖心亭、曲桥
  const lakePts = smoothClosedPoints(LAKE_POINTS, 0.22, 5)
  B.flat(lakePts, 0.3, '#2f8fa3', 20)
  const inner = lakePts.map(([x, z]) => [89 + (x - 89) * 0.72, -12 + (z + 12) * 0.72] as [number, number])
  B.flat(inner, 0.315, '#3fa6b7', 20)
  B.cyl(88.3, 0.4, -11.2, 2.4, 2.7, 0.32, '#64755a', 21, { segments: 14 })
  for (const [dx, dz] of [[-1.1, -0.8], [1.1, -0.8], [-1.1, 0.8], [1.1, 0.8]]) B.box(88.3 + dx, 1.3, -11.2 + dz, 0.22, 1.7, 0.22, '#7e5a3d', 22)
  B.cyl(88.3, 2.25, -11.2, 0.06, 2.5, 1.1, '#d99d5e', 24, { segments: 4, rotY: Math.PI / 4, glow: true })
  B.cyl(88.3, 2.95, -11.2, 0.16, 0.16, 0.3, '#e9c185', 24, { segments: 8, glow: true })
  for (let i = 0; i < 4; i++) B.box(91.1 + i * 1.25, 0.5 + Math.sin((i / 3) * Math.PI) * 0.35, -9.2 - i * 0.7, 1.5, 0.14, 1.2, '#8a7a5f', 21, { rotY: -0.5 })
  // 湖岸景石
  for (const [x, z, r] of [[78.4, -17, 0.9], [81.5, -25, 0.7], [99.8, -12, 0.8], [92.2, 3.6, 0.7], [84.4, 2.2, 0.6]]) B.cyl(x, 0.42, z, r * 0.7, r, 0.7, '#6b6f68', 21, { segments: 6 })

  // 田径场
  for (const a of CAMPUS_AREAS) {
    if (a.kind !== 'track') continue
    const { x, z, w, d } = a
    const outer = roundedRect(x, z, w, d, w / 2 - 0.4, 12)
    const win = w * 0.56, din = d * 0.72
    const innerRing = roundedRect(x, z, win, din, win / 2 - 0.4, 12)
    B.flat(outer, 0.225, '#a9553e', 23, [innerRing])
    B.flat(roundedRect(x, z, win - 1.2, din - 1.2, (win - 1.2) / 2 - 0.3, 12), 0.24, '#2f5d47', 21)
    B.box(x, 0.265, z, 0.16, 0.03, din - 3, '#d7d2c2', 22)
    B.cyl(x, 0.265, z, 2.3, 2.3, 0.03, '#d7d2c2', 22, { segments: 22 })
    B.cyl(x, 0.27, z, 1.95, 1.95, 0.03, '#2f5d47', 21, { segments: 22 })
    for (const s of [-1, 1]) {
      B.box(x, 0.27, z + s * (din / 2 - 2.4), 6.4, 0.03, 2.6, '#d7d2c2', 22)
      B.box(x, 0.275, z + s * (din / 2 - 2.4), 5.4, 0.03, 1.9, '#2f5d47', 21)
    }
  }

  // 球类场地
  for (const a of CAMPUS_AREAS) {
    if (a.kind !== 'courts') continue
    const { x, z, w, d } = a
    const rows = a.rows ?? 1, cols = a.cols ?? 1
    B.flat(roundedRect(x, z, w, d, 0.5), 0.235, '#2c6274', 22)
    const cw = w / cols, cd = d / rows
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const cx = x - w / 2 + cw * (c + 0.5), cz = z - d / 2 + cd * (r + 0.5)
      const lw = cw - 1.5, ld = cd - 1.5, t = 0.12, white = '#d7ddda'
      const line = (lx: number, lz: number, lw2: number, ld2: number) => B.box(cx + lx, 0.268, cz + lz, lw2, 0.03, ld2, white, 22)
      line(0, -ld / 2, lw, t); line(0, ld / 2, lw, t); line(-lw / 2, 0, t, ld); line(lw / 2, 0, t, ld)
      if (a.rows && a.cols) line(0, 0, lw, t)
    }
    B.flat(roundedRect(x, z, w + 0.9, d + 0.9, 0.7), 0.22, '#48605d', 22, [roundedRect(x, z, w, d, 0.5)])
  }

  // 道路
  for (const road of CAMPUS_ROADS) {
    for (let i = 1; i < road.points.length; i++) {
      const [ax, az] = road.points[i - 1], [bx, bz] = road.points[i]
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), angle = -Math.atan2(dz, dx)
      const mx = (ax + bx) / 2, mz = (az + bz) / 2
      B.box(mx, 0.2, mz, len + road.width, 0.1, road.width + 1.6, '#40565a', 22, { rotY: angle })
      B.box(mx, 0.235, mz, len, 0.08, road.width, '#28393c', 22, { rotY: angle })
      if (road.id !== 'axis') for (let s = 2; s < len - 1; s += 5.5) B.box(ax + (dx / len) * s, 0.28, az + (dz / len) * s, 1.8, 0.02, 0.18, '#c8b88f', 22, { rotY: angle })
    }
  }
  // 中轴大道铺装细节
  for (const z of [30, 36, 42, 48, 54, 60]) B.box(0, 0.285, z, 9.2, 0.02, 0.32, '#cab992', 22)
  for (const x of [-4.6, 4.6]) B.box(x, 0.26, 43.5, 0.7, 0.1, 39, '#4d6462', 22)
  // 校园步道
  for (const path of CAMPUS_PATHS) for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1], [bx, bz] = path[i]
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz), angle = -Math.atan2(dz, dx)
    B.box((ax + bx) / 2, 0.22, (az + bz) / 2, len + 1, 0.05, 1.15, '#67634f', 21, { rotY: angle })
  }

  // 建筑
  const roofRand = rng(9182)
  CAMPUS_BUILDINGS.forEach((b, index) => {
    const temp = b.temperature ?? 24
    const added = b.source === 'satellite'
    const color = added ? ADDED : EXTERIOR[b.category]
    const h = buildingHeight(b)
    const parts = buildingParts(b)
    for (const part of parts) {
      if (part.round) {
        const ch = part.y1 - part.y0
        B.cyl(part.x, (part.y0 + part.y1) / 2, part.z, part.r, part.r, ch, color, temp, { segments: 28 })
        B.cyl(part.x, part.y1 + 0.15, part.z, part.r + 0.25, part.r + 0.25, 0.3, ROOF, temp, { segments: 28 })
        if (b.shape === 'dome') {
          B.cyl(part.x, part.y1 + 0.55, part.z, part.r * 1.02, part.r * 1.02, 0.5, '#b7a58a', temp, { segments: 28 })
          B.dome(part.x, part.y1 + 0.8, part.z, part.r * 1.0, '#c7a878', temp, { sy: 0.72, glow: true })
          B.cyl(part.x, part.y1 + 0.8 + part.r * 0.72 + 0.5, part.z, 0.12, 0.3, 1.0, '#e6c07f', temp, { segments: 6, glow: true })
        }
        if (b.shape === 'rotunda') {
          B.dome(part.x, part.y1 + 0.2, part.z, part.r * 0.94, '#7d9aa4', 23, { sy: 0.4 })
          B.cyl(part.x, part.y1 + 0.2 + part.r * 0.4 + 0.45, part.z, 0.08, 0.2, 0.9, ACCENT, 24, { segments: 6, glow: true })
        }
        continue
      }
      const { x, z, w, d, y0, y1 } = part
      const ph = y1 - y0
      B.box(x, (y0 + y1) / 2, z, w, ph, d, color, temp)
      // 屋面与女儿墙
      B.box(x, y1 + 0.16, z, w + 0.35, 0.32, d + 0.35, added ? ACCENT : ROOF, temp, { glow: added })
      B.box(x, y1 + 0.55, z, w + 0.5, 0.45, 0.28, added ? ACCENT : '#465a5c', temp, { glow: added })
      B.box(x, y1 + 0.55, z + d / 2, w + 0.5, 0.45, 0.28, added ? ACCENT : '#465a5c', temp, { glow: added })
      B.box(x, y1 + 0.55, z - d / 2, w + 0.5, 0.45, 0.28, added ? ACCENT : '#465a5c', temp, { glow: added })
      // 立面窗带
      if (ph >= 6 && d >= 3.6) {
        const floors = Math.max(1, Math.round(ph / 2.8))
        const cols = w > 26 ? 3 : w > 12 ? 2 : 1
        for (let f = 0; f < floors; f++) {
          const wy = y0 + ((f + 0.55) / floors) * ph
          if (wy > y1 - 1.1) continue
          for (const side of [-1, 1]) {
            B.box(x, wy, z + side * (d / 2 + 0.04), w * 0.86, 0.9, 0.08, WINDOW, Math.min(temp, 28))
          }
          if (cols > 1 || w >= 9) B.box(w > 12 ? x - w / 2 - 0.04 : x, wy, z, 0.08, 0.9, d * 0.72, WINDOW, Math.min(temp, 28))
          if (w > 12) B.box(x + w / 2 + 0.04, wy, z, 0.08, 0.9, d * 0.72, WINDOW, Math.min(temp, 28))
        }
      }
      // 屋面设备与光伏
      if (!b.shape && y1 >= 8.4 && w > 12 && d > 6) {
        const hv = 1 + Math.floor(roofRand() * 2)
        for (let k = 0; k < hv; k++) {
          const hx = x + (roofRand() - 0.5) * (w * 0.5), hz = z + (roofRand() - 0.5) * (d * 0.35)
          B.box(hx, y1 + 0.75, hz, 1.6, 1.1, 1.3, '#58696b', 31)
        }
        if (roofRand() > 0.45) B.box(x + (roofRand() - 0.5) * w * 0.3, y1 + 0.52, z, w * 0.34, 0.1, d * 0.34, '#1c3d4c', 32)
      }
    }
    if (b.shape === 'arena') {
      // 拱形屋盖
      B.cyl(b.x, h * 0.74 + 0.4, b.z, b.d * 0.24, b.d * 0.24, b.w * 0.9, '#77939e', temp, { rotZ: Math.PI / 2, segments: 22 })
      B.box(b.x, h * 0.74 + 0.4 + b.d * 0.24, b.z, b.w * 0.86, 0.22, 0.7, ACCENT, temp, { glow: true })
    }
    if (b.shape === 'gate') {
      B.box(b.x, h * 1.02, b.z + 1.0, b.w * 0.4, 0.9, 0.3, ACCENT, 26, { glow: true })
      B.box(b.x, h * 1.02, b.z - 1.0, b.w * 0.4, 0.9, 0.3, ACCENT, 26, { glow: true })
    }
    if (b.id === 'mozi') {
      // 墨子楼屋顶校训标识（发光字带）
      B.box(b.x, h + 1.5, b.z - b.d / 2 + 2.2, b.w * 0.46, 0.75, 0.35, '#f0c583', 27, { glow: true })
      B.box(b.x, h + 1.5, b.z + 2.2, b.w * 0.28, 0.6, 0.3, '#f0c583', 27, { glow: true })
    }
    if (index === 0) B.box(b.x, h + 4.2, b.z - b.d * 0.15, 0.14, 3.2, 0.14, '#d8c59c', 25)
  })

  // 起降点
  for (const pad of PADS) {
    const [px, , pz] = pad.position
    B.cyl(px, 0.3, pz, 2.5, 2.5, 0.12, '#405a5c', 23, { segments: 26 })
    B.cyl(px, 0.37, pz, 2.15, 2.15, 0.1, '#16292e', 23, { segments: 26 })
    B.cyl(px, 0.43, pz, 2.45, 2.45, 0.05, ACCENT, 26, { segments: 26, glow: true })
    B.cyl(px, 0.44, pz, 2.1, 2.1, 0.05, '#16292e', 23, { segments: 26 })
    B.box(px - 0.55, 0.48, pz, 0.24, 0.04, 1.7, ACCENT, 26, { glow: true })
    B.box(px + 0.55, 0.48, pz, 0.24, 0.04, 1.7, ACCENT, 26, { glow: true })
    B.box(px, 0.48, pz, 0.9, 0.04, 0.24, ACCENT, 26, { glow: true })
  }

  // 围墙立柱与路灯
  const fence = (x: number, z: number) => { B.box(x, 0.95, z, 0.3, 1.5, 0.3, '#4f6463', 21) }
  for (let x = CAMPUS_BOUNDS.x + 1; x <= CAMPUS_BOUNDS.x + CAMPUS_BOUNDS.w - 1; x += 8) { fence(x, CAMPUS_BOUNDS.z + 1); if (Math.abs(x) > 12) fence(x, CAMPUS_BOUNDS.z + CAMPUS_BOUNDS.d - 1) }
  for (let z = CAMPUS_BOUNDS.z + 1; z <= CAMPUS_BOUNDS.z + CAMPUS_BOUNDS.d - 1; z += 8) { fence(CAMPUS_BOUNDS.x + 1, z); fence(CAMPUS_BOUNDS.x + CAMPUS_BOUNDS.w - 1, z) }
  B.box(-1, 0.9, CAMPUS_BOUNDS.z + 1, CAMPUS_BOUNDS.w, 0.12, 0.12, '#3a4f51', 21)
  B.box(-1, 0.9, CAMPUS_BOUNDS.z + CAMPUS_BOUNDS.d - 1, CAMPUS_BOUNDS.w, 0.12, 0.12, '#3a4f51', 21)
  const lamp = (x: number, z: number) => {
    B.box(x, 2.0, z, 0.16, 3.6, 0.16, '#33494c', 22)
    B.box(x, 3.85, z, 0.55, 0.16, 0.55, '#ffd9a2', 30, { glow: true })
  }
  for (let z = 28; z <= 62; z += 8) { lamp(-5.6, z); lamp(5.6, z) }
  for (let x = -100; x <= 100; x += 14) { if (Math.abs(x) > 12) lamp(x, 61.5) }
  for (let x = -96; x <= 100; x += 18) { if (Math.abs(x) > 8) { lamp(x, -80.8); lamp(x, -87.2) } }
  for (let z = -30; z <= 20; z += 12) lamp(70.4, z)

  addTrees(B)

  const buckets = [...B.buckets.entries()].map(([key, bucket]) => ({ key, ...bucket, geometry: merge(bucket.geos) }))
  return { buckets }
}

export const World = memo(function World() {
  const data = useMemo(() => createCampus(), [])
  const texture = useMemo(() => groundTexture(), [])
  useEffect(() => () => { data.buckets.forEach(b => b.geometry.dispose()); texture.dispose() }, [data, texture])
  return <group name="campus-world">
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2, -0.03, -56]} receiveShadow userData={{ temperature: 21 }}>
      <planeGeometry args={[980, 980]} /><meshStandardMaterial map={texture} color="#8fa3a3" roughness={0.96} metalness={0.02} />
    </mesh>
    {data.buckets.map(bucket => (
      <mesh key={bucket.key} geometry={bucket.geometry} castShadow={!bucket.glow} receiveShadow userData={{ temperature: bucket.temperature }}>
        {bucket.glow
          ? <meshStandardMaterial color={bucket.color} emissive={bucket.color} emissiveIntensity={0.45} roughness={0.55} metalness={0.15} />
          : <meshStandardMaterial color={bucket.color} roughness={bucket.color.startsWith('#2f8f') || bucket.color.startsWith('#3fa6') ? 0.22 : 0.84} metalness={bucket.color.startsWith('#2f8f') || bucket.color.startsWith('#3fa6') ? 0.35 : 0.08} emissive={bucket.color.startsWith('#2f8f') || bucket.color.startsWith('#3fa6') ? '#0d4452' : '#000000'} emissiveIntensity={bucket.color.startsWith('#2f8f') || bucket.color.startsWith('#3fa6') ? 0.5 : 0} />}
      </mesh>
    ))}
  </group>
})
