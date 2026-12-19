import { CAMPUS_BUILDINGS, CORRIDOR_Z, CATEGORY_COLORS } from './campus/data'
import { buildingHeight } from './campus/shapes'
import type { Vec3, Waypoint } from './simulation/types'

export const BRAND = {
  name: '枣庄学院 · 市中校区',
  short: 'ZZU · 市中校区',
  subtitle: '校园数字孪生运营台',
  workspace: 'ZZU CAMPUS TWIN',
  location: '山东省枣庄市市中区北安路 1 号',
  mission: '校园数字孪生巡检',
  version: '2.0.0',
}
export const COLORS = { background: '#0d1a1f', panel: '#122329', cyan: '#56ced5', green: '#8fc5a4', amber: '#e6b478', red: '#ed7c7c' }
export const SIM = {
  seed: 1207, step: 0.05, publish: 0.2, historyInterval: 1, historyLimit: 120, eventLimit: 180,
  lowBattery: 25, startBattery: 28, cruiseSpeed: 10, verticalSpeed: 6, cruiseAltitude: 46, returnAltitude: 58,
  capacityAh: 8, worldLimit: 190, clearance: 7, corridorZ: CORRIDOR_Z, minCruise: 32, maxAltitude: 65,
  manualAltitude: 38, manualClimbSpeed: 9, manualSpeed: 14, manualVerticalSpeed: 5, manualYawRate: 85,
}

// 校园建筑体块（避障校验 / 扫描热场 / 标注共用）
export const BUILDINGS = CAMPUS_BUILDINGS.map(b => ({
  id: b.id,
  name: b.name,
  position: [b.x, b.z] as [number, number],
  size: [b.w, buildingHeight(b), b.d] as [number, number, number],
  color: CATEGORY_COLORS[b.category],
  temperature: b.temperature ?? 24,
  floors: b.floors,
  source: b.source,
}))

// 演示起降点：全部避开建筑 7 m 安全净空
export const PADS: { id: string; name: string; position: Vec3 }[] = [
  { id: 'H1', name: '南门广场东', position: [22, 1, 44] },
  { id: 'H2', name: '综合楼广场西', position: [-18, 1, 42] },
  { id: 'H3', name: '诗泉湖西岸', position: [72, 1, 0] },
  { id: 'H4', name: '主运动场北', position: [46, 1, -79] },
  { id: 'H5', name: '西门南', position: [-103, 1, 24] },
]

export const FLEET = [
  { id: 'AX-01', name: '墨子一号', model: 'ZZU X4 校园巡检型', task: '南门中轴—墨子楼—诗泉湖巡检', battery: 84, pad: 0 },
  { id: 'AX-02', name: '尚贤二号', model: 'ZZU X4 校园巡检型', task: '综合实验楼—煤化工学院复测', battery: 96, pad: 2 },
  { id: 'AX-03', name: '博物三号', model: 'ZZU X4 热成像型', task: '环校夜巡 · 宿舍组团热成像', battery: 62, pad: 3 },
  { id: 'AX-04', name: '戴行四号', model: 'ZZU X4 热成像型', task: '世界语博物馆 · 图书馆文物库房热检', battery: 22, pad: 1 },
  { id: 'AX-05', name: '兼爱五号', model: 'ZZU X4 校园巡检型', task: '西门—西区运动场安防巡查', battery: 78, pad: 4 },
]

const ROUTE_SPECS: { alt: number; legs: { at: [number, number]; action: string }[] }[] = [
  { alt: 46, legs: [{ at: [22, 44], action: '起飞 · 垂直爬升' }, { at: [-44, 26], action: '理工楼—西区上空' }, { at: [-4, -72], action: '图书馆上空巡检' }, { at: [92, -22], action: '诗泉湖生态巡查' }, { at: [22, 44], action: '返航走廊待命' }, { at: [22, 44], action: '降落 · 完成站点' }] },
  { alt: 46, legs: [{ at: [72, 0], action: '起飞 · 垂直爬升' }, { at: [98, 46], action: '东南片区（综合实验楼东南）' }, { at: [98, -30], action: '诗泉湖东岸 · 墨子创新创业学院' }, { at: [49, 23], action: '墨子楼上空复测' }, { at: [72, 0], action: '返航走廊待命' }, { at: [72, 0], action: '降落 · 完成站点' }] },
  { alt: 50, legs: [{ at: [46, -79], action: '起飞 · 夜巡爬升' }, { at: [-20, -112], action: '西区学生公寓热成像' }, { at: [-5, -150], action: '北苑学生公寓热成像' }, { at: [68, -146], action: '东北学生公寓热成像' }, { at: [46, -79], action: '返航走廊待命' }, { at: [46, -79], action: '降落 · 完成站点' }] },
  { alt: 46, legs: [{ at: [-18, 42], action: '起飞 · 垂直爬升' }, { at: [10, -45], action: '世界语博物馆热检' }, { at: [-4, -72], action: '图书馆热检' }, { at: [39, -61], action: '体育馆上空扫描' }, { at: [-18, 42], action: '返航走廊待命' }, { at: [-18, 42], action: '降落 · 完成站点' }] },
  { alt: 46, legs: [{ at: [-103, 24], action: '起飞 · 垂直爬升' }, { at: [-88, -14], action: '西区运动场巡查' }, { at: [-78, -58], action: '学生食堂巡查' }, { at: [-75, -114], action: '西苑公寓巡查' }, { at: [-103, 24], action: '返航走廊待命' }, { at: [-103, 24], action: '降落 · 完成站点' }] },
]

export const MISSION_ROUTES: Waypoint[][] = ROUTE_SPECS.map((spec, f) => spec.legs.map((leg, i) => {
  const last = i === spec.legs.length - 1
  return { id: `WP-0${i + 1}`, position: [leg.at[0], last ? 1 : spec.alt, leg.at[1]] as Vec3, action: leg.action }
}))

export function presetRoute(home: Vec3, fleetIndex = 0): Waypoint[] {
  const template = MISSION_ROUTES[fleetIndex] ?? MISSION_ROUTES[0]
  return template.map((w, i) => {
    const first = i === 0, last = i === template.length - 1
    const x = first || last ? home[0] : w.position[0]
    const z = first || last ? home[2] : w.position[2]
    return { ...w, position: [x, last ? home[1] : w.position[1], z] }
  })
}
