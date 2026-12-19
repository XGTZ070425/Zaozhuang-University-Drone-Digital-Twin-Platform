import type { CameraMode, Connection, Flight, MissionState, Result } from './simulation/types'

export const FLIGHT_ZH: Record<Flight, string> = {
  Grounded: '地面待命', 'Taking Off': '起飞爬升', Flying: '巡航飞行', Holding: '悬停保持', Returning: '返航中', Landing: '降落中',
}
export const MISSION_ZH: Record<MissionState, string> = {
  Idle: '待命', Preflight: '起飞前检查', 'In Progress': '任务进行中', Holding: '悬停中', Returning: '返航中', Completed: '已完成', Manual: '人工驾驶',
}
export const RESULT_ZH: Record<Result, string> = { Succeeded: '任务成功', 'Returned Early': '提前返航', Aborted: '任务中止', Manual: '人工降落完成' }
export const CONNECTION_ZH: Record<Connection, string> = { Online: '在线', Offline: '链路中断' }
export const CAMERA_ZH: Record<CameraMode, string> = { RGB: '可见光', Night: '夜间增强', Thermal: '红外热成像' }
export const SHOT_ZH: Record<string, string> = { overview: '校园全景', chase: '跟踪航空器', orbit: '环绕视角', onboard: '机载第一视角' }

const RESULT_EN: Record<string, string> = { Succeeded: '任务成功', 'Returned Early': '提前返航', Aborted: '任务中止', Manual: '人工降落完成' }

const EXACT: [RegExp, (...m: string[]) => string][] = [
  [/^Local simulator initialized · no real devices connected$/, () => '本地模拟器已启动 · 未连接任何真实设备'],
  [/^Preflight passed · link, battery, route and launch pad verified$/, () => '起飞前检查通过 · 链路、电量、航线与起降点均已校验'],
  [/^Takeoff authorized · autonomous route started$/, () => '起飞已授权 · 自主航线任务开始'],
  [/^Hold accepted · maintaining position; flight clock continues$/, () => '已接受悬停指令 · 保持当前位置，任务计时继续'],
  [/^Mission resumed from held position$/, () => '任务已从悬停位置继续执行'],
  [/^Return to home · safe altitude corridor activated$/, () => '开始返航 · 已启用安全高度返航走廊'],
  [/^Abort intent recorded · safe return initiated$/, () => '已记录中止意图 · 启动安全返航'],
  [/^Simulated fault injection · battery reduced to 19%$/, () => '模拟故障注入 · 电量降至 19%'],
  [/^Simulated fault injection · communication interrupted$/, () => '模拟故障注入 · 通信链路中断'],
  [/^Low battery threshold reached · return to home recommended$/, () => '电量低于阈值 · 建议立即返航'],
  [/^Alerts acknowledged · underlying conditions remain active$/, () => '告警已确认 · 触发条件仍然存在'],
  [/^Route updated · safe volume and building clearances validated$/, () => '航线已更新 · 已通过安全空域与建筑净空校验'],
  [/^Landed at home · mission Succeeded$/, () => '已降落至起降点 · 任务成功完成'],
  [/^Landed at home · mission Returned Early$/, () => '已降落至起降点 · 任务提前返航'],
  [/^Landed at home · mission Aborted$/, () => '已降落至起降点 · 任务已中止'],
  [/^Manual control engaged · auto climb to ([\d.]+) m, pilot input enabled$/, (_, altitude) => `人工驾驶已接管 · 自动爬升至 ${altitude} m，随后响应操控`],
  [/^Manual takeoff complete · pilot control enabled$/, () => '人工起飞完成 · 手动操控已启用'],
  [/^Manual landing initiated · vertical descent to ground$/, () => '已启动人工降落 · 垂直下降至地面'],
  [/^Manual landing complete at launch pad · control released$/, () => '已在起降点人工降落 · 已退出人工驾驶'],
  [/^Manual landing complete · control released$/, () => '人工降落完成 · 已退出人工驾驶'],
  [/^Manual control released · safe return to home in progress$/, () => '已退出人工驾驶 · 安全返航进行中'],
  [/^Manual control is available for grounded aircraft between missions\.$/, () => '人工驾驶仅可在航空器落地且无进行中任务时接管。'],
  [/^Use return to home to end manual flight\.$/, () => '请使用“返航”安全结束人工驾驶。'],
  [/^Landing is available only during manual flight\.$/, () => '仅在人工驾驶飞行中可执行降落。'],
  [/^Aircraft is already on the ground\.$/, () => '航空器已在地面。'],
  [/^Cannot land near a building; move to open ground or return to home\.$/, () => '建筑净空范围内无法降落；请移至开阔地面或使用返航。'],
  [/^Telemetry restored · ([\d.]+) s data gap retained · result: (.+)$/, (_, gap, result) => `遥测已恢复 · 保留 ${gap} 秒数据缺口 · 结果：${RESULT_EN[result] ?? result}`],
  [/^Telemetry restored · ([\d.]+) s data gap retained · autonomous state synchronized$/, (_, gap) => `遥测已恢复 · 保留 ${gap} 秒数据缺口 · 已同步自主飞行状态`],
  [/^Signal lost · last known telemetry only$/, () => '信号丢失 · 仅显示最后已知遥测'],
  [/^Low battery · return to home recommended$/, () => '电量偏低 · 建议立即返航'],
  [/^Resume the demo to operate\.$/, () => '请先继续演示，再执行操作。'],
  [/^Resume the demo before injecting a scenario\.$/, () => '请先继续演示，再注入演示场景。'],
  [/^Resume the demo before editing\.$/, () => '请先继续演示，再编辑航线。'],
  [/^No control link\. Restore telemetry first\.$/, () => '无控制链路，请先恢复遥测。'],
  [/^Available when grounded with no active mission\.$/, () => '仅在地面且无进行中任务时可用。'],
  [/^Preflight blocked: battery must be at least ([\d.]+)%\.$/, (_, v) => `起飞前检查未通过：电量需不低于 ${v}%。`],
  [/^Preflight blocked: not on the launch pad\.$/, () => '起飞前检查未通过：航空器不在起降点。'],
  [/^Available during an active outbound mission\.$/, () => '仅在去程任务进行中可用。'],
  [/^Only a held mission can resume\.$/, () => '仅悬停中的任务可以继续。'],
  [/^Available while flying or holding; not during return\.$/, () => '仅在飞行或悬停中可用，返航阶段不可用。'],
  [/^Unknown aircraft\.$/, () => '未知航空器。'],
  [/^Restore telemetry before battery injection\.$/, () => '请先恢复遥测，再注入低电量场景。'],
  [/^Low battery is already active\.$/, () => '低电量状态已处于激活状态。'],
  [/^Route editing is available only before mission start, with a live link\.$/, () => '仅可在任务开始前且链路正常时编辑航线。'],
  [/^Route conflicts with (.+); maintain ([\d.]+) m clearance\.$/, (_, name, m) => `航线与“${name}”冲突，需保持 ${m} m 净空。`],
  [/^Outside the safe flight volume \(±(\d+) m, altitude 1–(\d+) m\)\.$/, (_, w, h) => `超出安全飞行空域（水平 ±${w} m，高度 1–${h} m）。`],
  [/^Waypoint must be finite and inside the safe flight volume \(±(\d+) m, altitude 1–(\d+) m\)\.$/, (_, w, h) => `航点坐标必须有效且位于安全空域内（水平 ±${w} m，高度 1–${h} m）。`],
  [/^All six mission waypoints are required\.$/, () => '任务必须包含全部 6 个航点（起飞、3 个巡航点、返航走廊、降落）。'],
  [/^The final waypoint must be the launch pad\.$/, () => '最终航点必须为起降点。'],
  [/^Takeoff must stay inside the launch corridor\.$/, () => '起飞航点必须位于起降点所在的垂直起飞走廊内。'],
  [/^Cruise altitude must be at least (\d+) m\.$/, (_, v) => `巡航高度不得低于 ${v} m。`],
  [/^A route needs at least two points\.$/, () => '航线至少需要两个点。'],
]

export function zh(text: string): string {
  for (const [pattern, render] of EXACT) {
    const match = pattern.exec(text)
    if (match) return render(...match)
  }
  return text
}

export const zhResult = (result?: Result | string) => (result ? RESULT_EN[result] ?? result : '—')
