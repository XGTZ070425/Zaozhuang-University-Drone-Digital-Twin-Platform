import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  Activity, AlertTriangle, ArrowDownToLine, Battery, Camera, Check,
  CheckCircle2, ChevronDown, CornerDownLeft, createLucideIcon,
  FlaskConical, Joystick, LockKeyhole, Moon, Pause, Play, Radio, Search, Thermometer,
  Wifi, WifiOff, X, XCircle,
} from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { SIM } from '../config'
import { CAMERA_ZH, FLIGHT_ZH, MISSION_ZH, zh, zhResult } from '../i18n'
import { commandReason, engine } from '../simulation/engine'
import { distance, length } from '../simulation/routes'
import type { CameraMode, Command, Drone, Snapshot, Vec3 } from '../simulation/types'
import './panels.css'

// The pinned Lucide release predates Drone; use its native icon factory.
const DroneIcon = createLucideIcon('Drone', [
  ['circle', { cx: '5.5', cy: '5.5', r: '3.5', key: 'front-left' }],
  ['circle', { cx: '18.5', cy: '5.5', r: '3.5', key: 'front-right' }],
  ['circle', { cx: '5.5', cy: '18.5', r: '3.5', key: 'rear-left' }],
  ['circle', { cx: '18.5', cy: '18.5', r: '3.5', key: 'rear-right' }],
  ['path', { d: 'm8 8 2 2m4 0 2-2m-2 6 2 2m-6-2-2 2', key: 'arms' }],
  ['rect', { x: '9', y: '9', width: '6', height: '6', rx: '2', key: 'body' }],
])

const clock = (seconds: number) => {
  const total = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(total / 60)
  return `${String(minutes).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}
const percent = (value: number) => Math.min(100, Math.max(0, value))
const oneDecimal = (value: number) => value.toFixed(1)
type Tone = 'normal' | 'cyan' | 'warning' | 'muted' | 'danger'

function aircraftStatus(drone: Drone): { text: string; tone: Tone } {
  if (drone.connection === 'Offline') return { text: '链路中断', tone: 'muted' }
  if (drone.mission === 'Manual') return { text: `人工驾驶 · ${FLIGHT_ZH[drone.flight]}`, tone: 'cyan' }
  if (drone.mission === 'Completed') return { text: drone.result ? zhResult(drone.result) : '已完成', tone: drone.result === 'Aborted' ? 'danger' : drone.result === 'Returned Early' ? 'warning' : drone.result === 'Manual' ? 'cyan' : 'normal' }
  if (drone.battery <= SIM.lowBattery) return { text: '电量偏低', tone: 'warning' }
  if (drone.mission === 'Idle') return { text: '待命就绪', tone: 'normal' }
  if (drone.mission === 'Holding' || drone.mission === 'Returning') return { text: MISSION_ZH[drone.mission], tone: 'warning' }
  if (drone.mission === 'Preflight') return { text: '起飞前检查', tone: 'cyan' }
  return { text: FLIGHT_ZH[drone.flight], tone: 'normal' }
}

function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`p-badge p-tone-${tone}`}><span className="p-status-dot" aria-hidden="true" />{children}</span>
}

function Progress({ value, label, tone = 'cyan' }: { value: number; label: string; tone?: Tone }) {
  return <div className={`p-progress p-tone-${tone}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent(value))}>
    <span style={{ width: `${percent(value)}%` }} />
  </div>
}

function PanelTabs<T extends string>({ id, label, items, value, onChange, labels }: { id: string; label: string; items: readonly T[]; value: T; onChange: (value: T) => void; labels?: Partial<Record<T, string>> }) {
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index
    if (event.key === 'ArrowRight') next = (index + 1) % items.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + items.length) % items.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = items.length - 1
    else return
    event.preventDefault()
    onChange(items[next])
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }
  return <div className="p-tabs" role="tablist" aria-label={label}>
    {items.map((item, index) => <button key={item} type="button" role="tab" id={`${id}-${item}`} aria-controls={`${id}-panel`} aria-selected={item === value} tabIndex={item === value ? 0 : -1} onClick={() => onChange(item)} onKeyDown={event => onKeyDown(event, index)}>{labels?.[item] ?? item}</button>)}
  </div>
}

export function FleetPanel({ snapshot }: { snapshot: Snapshot }) {
  const [view, setView] = useState<'Fleet' | 'Missions'>('Fleet')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const tabsId = useId()
  const query = search.trim().toLocaleLowerCase()
  const matches = snapshot.drones.filter(drone => {
    const matchesText = [drone.id, drone.name, drone.task, MISSION_ZH[drone.mission], FLIGHT_ZH[drone.flight], drone.result ? zhResult(drone.result) : '', aircraftStatus(drone).text].join(' ').toLocaleLowerCase().includes(query)
    const matchesStatus = filter === 'all'
      || (filter === 'online' && drone.connection === 'Online')
      || (filter === 'offline' && drone.connection === 'Offline')
      || (filter === 'active' && ['Preflight', 'In Progress', 'Holding', 'Returning', 'Manual'].includes(drone.mission))
      || (filter === 'manual' && drone.mission === 'Manual')
      || (filter === 'idle' && drone.mission === 'Idle')
      || (filter === 'holding' && drone.mission === 'Holding')
      || (filter === 'returning' && drone.mission === 'Returning')
      || (filter === 'completed' && drone.mission === 'Completed')
      || (filter === 'battery' && drone.battery <= SIM.lowBattery)
    return matchesText && matchesStatus
  })
  const online = snapshot.drones.filter(drone => drone.connection === 'Online').length
  return <aside className="fleet-panel" aria-label="机队管理">
    <header className="p-fleet-heading">
      <h2>机队列表</h2>
      <PanelTabs id={tabsId} label="机队视图" items={['Fleet', 'Missions'] as const} value={view} onChange={setView} labels={{ Fleet: '机队', Missions: '任务' }} />
    </header>
    <div className="p-fleet-tools">
      <label className="p-search"><Search size={14} aria-hidden="true" /><span className="p-sr-only">搜索航空器或任务</span><input type="search" value={search} placeholder="搜索机队…" onChange={event => setSearch(event.target.value)} data-testid="fleet-search" /></label>
      <label className="p-sr-only" htmlFor={`${tabsId}-filter`}>按状态筛选机队</label><select id={`${tabsId}-filter`} value={filter} onChange={event => setFilter(event.target.value)} data-testid="fleet-status-filter">
        <option value="all">全部状态</option><option value="online">在线</option><option value="offline">链路中断</option><option value="active">执行中任务</option><option value="manual">人工驾驶</option><option value="idle">待命 / 空闲</option><option value="holding">悬停中</option><option value="returning">返航中</option><option value="completed">已完成</option><option value="battery">低电量</option>
      </select>
    </div>
    <div className="p-fleet-content" id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${view}`} tabIndex={0}>
      {matches.length === 0 ? <div className="p-empty"><Search size={20} aria-hidden="true" /><strong>未找到匹配的{view === 'Fleet' ? '航空器' : '任务'}</strong><p>请尝试其他搜索词或状态。</p><button type="button" className="p-button" onClick={() => { setSearch(''); setFilter('all') }}>清除筛选</button></div> : <ul className="p-fleet-list">
        {matches.map(drone => {
          const status = aircraftStatus(drone)
          const offline = drone.connection === 'Offline'
          const missionText = drone.result ? zhResult(drone.result) : MISSION_ZH[drone.mission]
          return <li key={drone.id}><button type="button" className={`p-aircraft-row${snapshot.selectedId === drone.id ? ' p-selected' : ''}`} aria-pressed={snapshot.selectedId === drone.id} aria-label={`选择 ${drone.id}，${drone.name}，${status.text}，电量 ${Math.round(drone.battery)}%${offline ? '，最后已知遥测' : ''}`} title={`${drone.name} · ${drone.task} · ${missionText} · ${Math.floor(percent(drone.progress))}% · 已用时 ${clock(drone.elapsed)}${offline ? ' · 最后已知' : ''}`} onClick={() => engine.select(drone.id)} data-testid={`fleet-${drone.id}`}>
            <span className="p-aircraft-id"><DroneIcon size={15} strokeWidth={1.5} aria-hidden="true" />{drone.id}</span>
            <span className={`p-aircraft-state${view === 'Missions' ? ' p-mission-row-state' : ''}`}>
              {view === 'Missions' && <span className="p-task-name">{drone.task}</span>}
              <Badge tone={status.tone}>{view === 'Fleet' ? status.text : offline ? '离线 · 最后已知' : missionText}</Badge>
            </span>
            <span className={`p-aircraft-battery p-tone-${offline ? 'muted' : drone.battery <= SIM.lowBattery ? 'warning' : 'normal'}`}><Battery size={14} aria-hidden="true" />{Math.round(drone.battery)}%</span>
          </button></li>
        })}
      </ul>}
    </div>
    <footer className="p-site-status"><span><Radio size={12} aria-hidden="true" />{online}/{snapshot.drones.length} 架在线</span><span role="status">{filter !== 'all' || query ? `显示 ${matches.length} / ${snapshot.drones.length}` : snapshot.paused ? '演示已暂停' : '模拟运行中'}</span></footer>
  </aside>
}

function TelemetrySparkline({ points, label, tone = 'cyan', domain }: { points: { time: number; value: number | null }[]; label: string; tone?: Tone; domain?: [number, number] }) {
  const values = points.flatMap(point => point.value === null ? [] : [point.value])
  const low = domain?.[0] ?? Math.min(0, ...values)
  const high = domain?.[1] ?? Math.max(1, ...values)
  const start = points[0]?.time ?? 0
  const duration = Math.max(0.01, (points[points.length - 1]?.time ?? start) - start)
  let connected = false
  const path = points.map(point => {
    if (point.value === null) { connected = false; return '' }
    const x = 2 + (point.time - start) / duration * 92
    const y = 25 - (point.value - low) / Math.max(0.01, high - low) * 21
    const command = connected ? 'L' : 'M'
    connected = true
    return `${command}${x.toFixed(2)},${y.toFixed(2)}`
  }).join(' ')
  const onlyPoint = values.length === 1 ? points.find(point => point.value !== null) : undefined
  return <svg className={`p-sparkline p-tone-${tone}`} viewBox="0 0 96 30" role="img" aria-label={label}>
    <title>{label}</title>
    <path className="p-spark-baseline" d="M2 26H94" />
    {path && <path d={path} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />}
    {onlyPoint && onlyPoint.value !== null && <circle cx={2 + (onlyPoint.time - start) / duration * 92} cy={25 - (onlyPoint.value - low) / Math.max(0.01, high - low) * 21} r="1.8" fill="currentColor" />}
  </svg>
}

export function TelemetryPanel({ snapshot, drone }: { snapshot: Snapshot; drone: Drone }) {
  const offline = drone.connection === 'Offline'
  const history = drone.history.slice(-SIM.historyLimit)
  // The engine records receipt gaps, not historical RSSI. Keep that distinction explicit.
  const rows = [
    { label: '地速', value: oneDecimal(drone.speed), unit: 'm/s', points: history.map(sample => ({ time: sample.time, value: sample.speed })), description: '记录的地速（米/秒）' },
    { label: '高度', value: oneDecimal(drone.position[1]), unit: 'm', points: history.map(sample => ({ time: sample.time, value: sample.altitude })), description: '记录的飞行高度（米）' },
    { label: '链路', value: String(drone.signal), unit: '%', points: history.map(sample => ({ time: sample.time, value: sample.speed !== null || sample.altitude !== null || sample.battery !== null ? 1 : 0 })), description: '遥测样本接收情况：1 为收到，0 为缺失；不代表历史信号强度。', domain: [0, 1] as [number, number] },
  ]
  return <section className="telemetry-panel" aria-label={`${drone.id} 实时遥测`}>
    <header className="p-heading-row"><h2>实时遥测</h2><Badge tone={offline || snapshot.paused ? 'warning' : 'normal'}>{offline ? '最后已知' : snapshot.paused ? '已暂停' : '实时'}</Badge></header>
    <div className="p-live-rows" title={offline ? `最后已知遥测 · T+${clock(drone.lastSeen)} · ${Math.max(0, Math.floor(snapshot.time - drone.lastSeen))} 秒前` : `${drone.id} · 模拟遥测`}>
      {rows.map(row => <div className="p-live-row" key={row.label}><span className="p-live-label">{row.label}</span><span className={`p-live-number${offline ? ' p-secondary' : ''}`}>{row.value}<span className="p-unit">{row.unit}</span></span><TelemetrySparkline points={row.points} label={row.description} domain={row.domain} tone={offline ? 'muted' : 'cyan'} /></div>)}
    </div>
  </section>
}

export function PowerPanel({ snapshot, drone }: { snapshot: Snapshot; drone: Drone }) {
  const id = useId().replace(/:/g, '')
  const offline = drone.connection === 'Offline'
  const low = drone.battery <= SIM.lowBattery
  const charge = percent(drone.battery)
  const color = low ? '#e7b679' : '#8ade9c'
  return <section className="power-panel" aria-label={`${drone.id} 动力系统`}>
    <header className="p-heading-row"><h2>动力系统</h2><span className="p-small p-secondary">{offline ? '最后已知 · 模拟' : snapshot.paused ? '已暂停 · 模拟' : '模拟数据'}</span></header>
    <div className="p-power-visual">
      <div className="p-charge-readout"><span className="p-small p-secondary">电池电量</span><strong className={low ? 'p-tone-warning' : 'p-tone-normal'}>{oneDecimal(charge)}<span>%</span></strong><span className={`p-small p-tone-${low ? 'warning' : 'muted'}`}>{offline ? `T+${clock(drone.lastSeen)}` : low ? '电量偏低' : '电量正常'}</span></div>
      <svg className="p-battery-pack" viewBox="0 0 190 108" role="img" aria-label={`模拟电池组，电量 ${oneDecimal(charge)}%${offline ? '，最后已知' : ''}`}>
        <defs>
          <linearGradient id={`${id}-case`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#7c9291" stopOpacity=".8" /><stop offset=".45" stopColor="#354746" /><stop offset="1" stopColor="#192c2d" /></linearGradient>
          <linearGradient id={`${id}-face`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#617778" /><stop offset=".2" stopColor="#2a3c3d" /><stop offset="1" stopColor="#112427" /></linearGradient>
          <linearGradient id={`${id}-cells`} x1="0" y1="0" x2="0" y2="1"><stop stopColor={color} stopOpacity=".3" /><stop offset=".5" stopColor={color} /><stop offset="1" stopColor={color} stopOpacity=".45" /></linearGradient>
          <radialGradient id={`${id}-glow`}><stop stopColor={color} stopOpacity=".23" /><stop offset="1" stopColor={color} stopOpacity="0" /></radialGradient>
          <clipPath id={`${id}-charge`}><rect x="0" y="0" width={106 * charge / 100} height="36" /></clipPath>
        </defs>
        <ellipse cx="101" cy="88" rx="77" ry="14" fill="#0c1718" opacity=".45" />
        <ellipse cx="98" cy="59" rx="88" ry="48" fill={`url(#${id}-glow)`} />
        <path d="M25 51 120 16 169 38 74 75Z" fill={`url(#${id}-case)`} stroke="#adc2be" strokeOpacity=".55" />
        <path d="M74 75 169 38 169 68 74 104Z" fill={`url(#${id}-face)`} stroke="#7c9691" strokeOpacity=".6" />
        <path d="M25 51 74 75 74 104 25 80Z" fill="#223638" stroke="#90aaa3" strokeOpacity=".65" />
        <path d="M33 50 120 23 158 39 74 68Z" fill="#142629" stroke="#738e87" />
        <g transform="matrix(.78 -.28 .68 .33 40 49)">
          <rect x="0" y="0" width="106" height="36" rx="4" fill="#354c49" />
          <g clipPath={`url(#${id}-charge)`}><rect width="106" height="36" rx="4" fill={`url(#${id}-cells)`} /></g>
          {[0, 18, 36, 54, 72, 90].map(x => <rect key={x} x={x + 2} y="2" width="13" height="32" rx="3" fill="none" stroke="#b6d9c5" strokeOpacity=".6" />)}
        </g>
        <path d="M81 79 161 48M81 85 161 54M81 91 161 60" stroke="#8daf9e" strokeOpacity=".25" />
        <path d="M34 60 58 72 58 89 34 77Z" fill="#122529" stroke="#7c9994" />
        <path d="m39 67 5 2v5l-5-2Zm9 5 5 2v5l-5-2Z" fill={color} opacity=".85" />
        <path d="m120 16 9-4 11 5-9 4m10 1 9-4 11 5-9 4" fill="#536662" stroke="#9eafa5" strokeWidth=".8" />
        <path d="M25 51 74 75 169 38M74 75V104" fill="none" stroke="#b1c6ba" strokeOpacity=".55" />
      </svg>
    </div>
    <dl className="p-power-metrics"><Metric label="电压" value={oneDecimal(drone.voltage)} unit="V" /><Metric label="电流" value={oneDecimal(drone.current)} unit="A" /><Metric label="温度" value={oneDecimal(drone.temperature)} unit="°C" /><Metric label="续航" value={clock(drone.endurance)} /></dl>
  </section>
}

function Metric({ label, value, unit }: { label: string; value: ReactNode; unit?: string }) {
  return <div className="p-metric"><dt>{label}</dt><dd>{value}{unit && <span className="p-unit">{unit}</span>}</dd></div>
}

export function Modal({ title, children, onClose, testId }: { title: string; children: ReactNode; onClose: () => void; testId?: string }) {
  const titleId = useId()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const dialog = ref.current
    ;(dialog?.querySelector<HTMLElement>('[data-autofocus="true"]') ?? dialog)?.focus()
    return () => { if (previous?.isConnected) previous.focus() }
  }, [])
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); return }
    if (event.key !== 'Tab') return
    const elements = ref.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]')
    if (!elements?.length) { event.preventDefault(); ref.current?.focus(); return }
    const first = elements[0], last = elements[elements.length - 1]
    if (event.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && (document.activeElement === last || document.activeElement === ref.current)) { event.preventDefault(); first.focus() }
  }
  return createPortal(<div className="modal-overlay" onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <div ref={ref} className="p-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onKeyDown={onKeyDown} data-testid={testId}>
      <header className="p-modal-heading"><h2 id={titleId}>{title}</h2><button type="button" className="p-icon-button" aria-label="关闭对话框" onClick={onClose}><X size={18} aria-hidden="true" /></button></header>
      {children}
    </div>
  </div>, document.body)
}

const commandLabels: Record<Command, string> = { start: '开始任务', hold: '悬停', resume: '继续任务', return: '返航', abort: '中止任务', land: '降落' }
const acceptedMessages: Record<Command, string> = { start: '起飞前检查通过，等待自主起飞。', hold: '已接受悬停，保持当前位置。', resume: '任务已从悬停位置继续执行。', return: '已接受返航，将沿安全走廊返回起降点。', abort: '已接受中止，启动受控返航。', land: '已启动人工降落，垂直下降。' }

export function FlightOperations({ snapshot, drone }: { snapshot: Snapshot; drone: Drone }) {
  return <FlightControlCard key={drone.id} snapshot={snapshot} drone={drone} />
}

function FlightControlCard({ snapshot, drone }: { snapshot: Snapshot; drone: Drone }) {
  const [confirmation, setConfirmation] = useState<'return' | 'abort' | null>(null)
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const reasonId = useId()
  const primary: Command = drone.mission === 'Holding' ? 'resume' : drone.mission === 'In Progress' ? 'hold' : 'start'
  const commands: Command[] = [primary, 'return', 'abort']
  const reasons = commands.map(command => { const reason = commandReason(drone, command, snapshot.paused); return reason ? zh(reason) : null })
  const uniqueReasons = [...new Set(reasons.filter((reason): reason is string => Boolean(reason)))]
  const execute = (command: Command) => {
    const error = engine.command(drone.id, command)
    if (confirmation && error) { setConfirmError(zh(error)); return }
    setFeedback({ text: error ? zh(error) : acceptedMessages[command], error: Boolean(error) })
    if (!error) { setConfirmation(null); setConfirmError(null) }
  }
  const confirmReasonRaw = confirmation ? commandReason(drone, confirmation, snapshot.paused) : null
  const confirmReason = confirmReasonRaw ? zh(confirmReasonRaw) : null
  if (drone.mission === 'Manual') return <section className="p-flight-operations flight-operations" aria-label="飞行控制">
    <div className="p-heading-row"><h2>飞行控制</h2><span className="p-small p-secondary">{drone.id} · {FLIGHT_ZH[drone.flight]}</span></div>
    <p className="p-pilot-active-note"><Joystick size={15} aria-hidden="true" /><span>人工驾驶接管中，自动指令已暂停；操控请使用下方“人工驾驶”面板或键盘，降落或返航后恢复自动流程。</span></p>
  </section>
  return <section className="p-flight-operations flight-operations" aria-label="飞行控制">
    <div className="p-heading-row"><h2>飞行控制</h2><span className="p-small p-secondary">{drone.id} · {FLIGHT_ZH[drone.flight]}</span></div>
    <div className="p-command-grid">
      {commands.map((command, index) => <button key={command} type="button" className={`p-button ${index === 0 ? 'p-primary p-main-command' : command === 'abort' ? 'p-abort-button' : ''}`} disabled={Boolean(reasons[index])} title={reasons[index] ?? commandLabels[command]} aria-describedby={reasons[index] ? `${reasonId}-${uniqueReasons.indexOf(reasons[index]!)}` : undefined} onClick={() => {
        setFeedback(null)
        if (command === 'return' || command === 'abort') { setConfirmError(null); setConfirmation(command) }
        else execute(command)
      }} data-testid={`command-${command}`}>
        {command === 'hold' ? <Pause size={15} aria-hidden="true" /> : command === 'return' ? <CornerDownLeft size={15} aria-hidden="true" /> : command === 'abort' ? <XCircle size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}{commandLabels[command]}
      </button>)}
    </div>
    <div className="p-action-reasons">{uniqueReasons.map((reason, index) => <p className="p-helper" id={`${reasonId}-${index}`} key={reason}>{reason}</p>)}</div>
    {feedback && <p className={`p-feedback ${feedback.error ? 'p-tone-warning' : 'p-tone-normal'}`} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
    {confirmation && <Modal title={confirmation === 'return' ? '确认返航？' : '确认中止任务？'} onClose={() => setConfirmation(null)} testId="command-confirm-dialog">
      <div className="p-modal-body"><p className="p-modal-aircraft"><DroneIcon size={18} aria-hidden="true" />{drone.id} · {drone.name}</p>
        <p>{confirmation === 'return' ? '结束本次巡检，沿安全高度走廊返回起降点。' : '停止本次巡检，并启动受控返航回到起降点。此操作不是紧急停桨。'}</p>
        <p className="p-secondary">降落后任务结果将记为 <strong className={confirmation === 'abort' ? 'p-tone-danger' : 'p-tone-warning'}>{confirmation === 'return' ? '提前返航' : '任务中止'}</strong>。</p>
        {(confirmReason || confirmError) && <p className="p-feedback p-tone-warning" role="alert">{confirmReason ?? confirmError}</p>}
      </div>
      <footer className="p-modal-actions"><button type="button" className="p-button" onClick={() => setConfirmation(null)} data-autofocus="true">取消</button><button type="button" className={`p-button ${confirmation === 'abort' ? 'p-danger' : 'p-primary'}`} disabled={Boolean(confirmReason)} title={confirmReason ?? undefined} onClick={() => execute(confirmation)} data-testid="confirm-command">确认{commandLabels[confirmation]}</button></footer>
    </Modal>}
  </section>
}

type Scenario = 'battery' | 'disconnect' | 'restore'
function scenarioReason(drone: Drone, scenario: Scenario, paused: boolean): string | null {
  if (paused) return '请先继续演示，再注入演示场景。'
  if (scenario === 'battery' && drone.connection === 'Offline') return '请先恢复遥测，再注入低电量场景。'
  if (scenario === 'battery' && drone.battery <= SIM.lowBattery) return '低电量状态已处于激活状态。'
  if (scenario === 'disconnect' && drone.connection === 'Offline') return '通信链路已处于断开状态。'
  if (scenario === 'restore' && drone.connection === 'Online') return '遥测链路已处于连接状态。'
  return null
}
const scenarios = [
  { value: 'battery', label: '低电量', note: '将模拟电量降至 19%。', Icon: Battery },
  { value: 'disconnect', label: '通信中断', note: '断开遥测；自主飞行继续。', Icon: WifiOff },
  { value: 'restore', label: '恢复遥测', note: '与航空器状态重新同步。', Icon: Wifi },
] as const

function DemoScenarios({ snapshot, drone }: { snapshot: Snapshot; drone: Drone }) {
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null)
  const id = useId()
  const inject = (scenario: Scenario) => {
    const current = engine.getSnapshot()
    const aircraft = current.drones.find(item => item.id === drone.id)
    const error = aircraft ? scenarioReason(aircraft, scenario, current.paused) ?? engine.inject(drone.id, scenario) : '未知航空器。'
    const messages: Record<Scenario, string> = { battery: '已应用低电量场景：电量设为 19%。', disconnect: '链路已断开，仅显示最后已知遥测。', restore: '遥测已恢复，已同步自主飞行状态。' }
    setFeedback({ text: error ? zh(error) : messages[scenario], error: Boolean(error) })
  }
  return <details className="p-demo" data-testid="demo-scenarios">
    <summary><FlaskConical size={15} aria-hidden="true" /><span>演示场景</span><ChevronDown className="p-disclosure-arrow" size={15} aria-hidden="true" /></summary>
    <div className="p-demo-body"><p className="p-helper">本地故障注入，并非真实飞控指令。未连接任何真实航空器。</p>
      {scenarios.map(({ value, label, note, Icon }) => {
        const reason = scenarioReason(drone, value, snapshot.paused)
        return <div className="p-scenario" key={value}><button type="button" className="p-button" disabled={Boolean(reason)} title={reason ?? note} aria-describedby={`${id}-${value}`} onClick={() => inject(value)} data-testid={`scenario-${value}`}><Icon size={15} aria-hidden="true" />{label}</button><p id={`${id}-${value}`} className="p-helper">{reason ?? note}</p></div>
      })}
      {feedback && <p className={`p-feedback ${feedback.error ? 'p-tone-warning' : 'p-tone-normal'}`} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
    </div>
  </details>
}

function Alarms({ snapshot, drone }: { snapshot: Snapshot; drone: Drone }) {
  if (!drone.alerts.length) return null
  const pending = drone.alerts.filter(alert => !alert.acknowledged).length
  const reason = snapshot.paused ? '请先继续演示，再确认告警。' : pending === 0 ? '当前告警均已确认。' : null
  return <section className="p-alarms" aria-label="航空器告警">
    <div className="p-heading-row"><h3 className="p-eyebrow"><AlertTriangle size={14} aria-hidden="true" />告警 <span className="p-tone-warning">{pending > 0 ? pending : ''}</span></h3><button className="p-text-button" type="button" disabled={Boolean(reason)} title={reason ?? '确认当前告警；触发条件仍然存在'} onClick={() => engine.acknowledge(drone.id)} data-testid="acknowledge-alarms">{pending ? '确认告警' : '已确认'}</button></div>
    <ul>{[...drone.alerts].sort((a, b) => Number(b.kind === 'link') - Number(a.kind === 'link')).map(alert => <li key={alert.id}><p>{zh(alert.text)}</p><span className="p-small p-secondary">T+{clock(alert.at)} · {alert.acknowledged ? '已确认 · 条件仍存在' : '待确认'}</span></li>)}</ul>
    {snapshot.paused && pending > 0 && <p className="p-helper">{reason}</p>}
  </section>
}

export function DetailsPanel({ snapshot, drone, cameraMode, onCameraMode }: { snapshot: Snapshot; drone: Drone; cameraMode: CameraMode; onCameraMode: (m: CameraMode) => void }) {
  const [tab, setTab] = useState<'Flight' | 'Power' | 'Payload'>('Flight')
  const tabsId = useId()
  const offline = drone.connection === 'Offline'
  const manual = drone.mission === 'Manual'
  const flightMode = drone.manual ? '人工 · 手动操控' : drone.mission === 'Holding' ? '位置悬停' : drone.mission === 'Returning' ? '自动 · 返航' : ['Idle', 'Completed'].includes(drone.mission) ? '待命' : '自动 · 航线'
  const resultTone: Tone = drone.result === 'Succeeded' ? 'normal' : drone.result === 'Aborted' ? 'danger' : drone.result === 'Manual' ? 'cyan' : 'warning'
  return <aside className="details-panel" aria-label={`${drone.id} 航空器详情`}>
    <header className="p-details-heading" title={`${drone.name} · ${drone.model}`}><h2>机载视角</h2><Badge tone={offline ? 'warning' : 'normal'}>{drone.id}{offline ? ' · 离线' : ''}</Badge></header>
    <section className="p-camera-section" aria-label="模拟机载相机">
      <div className="p-camera-preview" data-testid="onboard-preview"><canvas id="onboard-camera" width={320} height={176} role="img" aria-label={`${drone.id} 模拟${CAMERA_ZH[cameraMode]}机载画面${offline ? '，信号丢失' : ''}`}>模拟机载相机画面，由三维场景渲染。</canvas>
        <span className="p-camera-label"><Camera size={12} aria-hidden="true" />模拟 · {CAMERA_ZH[cameraMode]}</span>
        {!offline && <div className="p-camera-readout"><span>T+{clock(snapshot.time)}</span><span>高度 {oneDecimal(drone.position[1])} m</span></div>}
        {offline && <div className="p-camera-offline" role="status"><WifiOff size={23} aria-hidden="true" /><strong>信号中断</strong><span>最后已知 · T+{clock(drone.lastSeen)}</span></div>}
      </div>
      <div className="p-camera-modes" role="group" aria-label="相机成像模式">
        {(['RGB', 'Night', 'Thermal'] as const).map(mode => <button key={mode} type="button" aria-pressed={cameraMode === mode} disabled={offline} title={offline ? '恢复遥测后可切换相机模式。' : `${CAMERA_ZH[mode]}模拟相机预设`} onClick={() => {
          const current = engine.getSnapshot().drones.find(item => item.id === drone.id)
          if (!offline && current?.connection === 'Online') onCameraMode(mode)
        }} data-testid={`camera-${mode.toLowerCase()}`}>{mode === 'RGB' ? <Camera size={14} aria-hidden="true" /> : mode === 'Night' ? <Moon size={14} aria-hidden="true" /> : <Thermometer size={14} aria-hidden="true" />}{CAMERA_ZH[mode]}</button>)}
      </div>
    </section>
    <div className="p-details-scroll" tabIndex={0} aria-label="航空器遥测、告警与演示场景">
      {cameraMode === 'Night' && <p className="p-camera-note p-helper">模拟低照度增强 · 非红外成像</p>}
      {cameraMode === 'Thermal' && <div className="p-thermal-legend" aria-label="模拟预设温标，16 至 58 摄氏度"><div className="p-heading-row p-small p-secondary"><span>预设温度</span><span>16–58 °C</span></div><div className="p-thermal-bar" aria-hidden="true" /><div className="p-heading-row p-small p-secondary"><span>16 °C</span><span>30 °C</span><span>44 °C</span><span>58 °C</span></div><p className="p-helper">材质温度预设，并非传感器实测值。</p></div>}
      <section className="p-telemetry-details" aria-label="航空器遥测">
        <PanelTabs id={tabsId} label="航空器遥测标签页" items={['Flight', 'Power', 'Payload'] as const} value={tab} onChange={setTab} labels={{ Flight: '飞行', Power: '动力', Payload: '载荷' }} />
        {offline && <p className="p-stale-note"><WifiOff size={13} aria-hidden="true" />最后更新于 {Math.floor(snapshot.time - drone.lastSeen)} 秒前 · 数据已冻结</p>}
        <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} tabIndex={0} className="p-tab-content">
          {tab === 'Flight' && <><div className="p-mode-line"><span className="p-secondary">飞行模式</span><span>{flightMode}</span></div><dl className="p-metrics"><Metric label="速度" value={oneDecimal(drone.speed)} unit="m/s" /><Metric label="高度" value={oneDecimal(drone.position[1])} unit="m" /><Metric label="航向" value={Math.round(drone.heading) % 360} unit="°" /><Metric label={manual ? '距起降点' : '剩余航程'} value={Math.round(drone.remaining)} unit="m" /><Metric label="已用时间" value={clock(drone.elapsed)} /><Metric label="预计到达" value={drone.mission === 'Holding' ? '悬停中' : manual ? '人工操控' : clock(drone.eta)} /></dl></>}
          {tab === 'Power' && <><dl className="p-metrics"><Metric label="电量" value={<span className={drone.battery <= SIM.lowBattery ? 'p-tone-warning' : ''}>{oneDecimal(drone.battery)}</span>} unit="%" /><Metric label="电压" value={oneDecimal(drone.voltage)} unit="V" /><Metric label="电流" value={oneDecimal(drone.current)} unit="A" /><Metric label="电池温度" value={oneDecimal(drone.temperature)} unit="°C" /><Metric label="预计续航" value={clock(drone.endurance)} /><Metric label="电池容量" value={SIM.capacityAh} unit="Ah" /></dl><Progress value={drone.battery} label={`${drone.id} 电池电量${offline ? '，最后已知' : ''}`} tone={drone.battery <= SIM.lowBattery ? 'warning' : 'normal'} /><p className="p-helper">续航时间根据模拟负载估算。</p></>}
          {tab === 'Payload' && <><div className="p-payload-title"><Camera size={18} aria-hidden="true" /><span>机载场景相机</span></div><dl className="p-metrics p-payload-metrics"><Metric label="成像预设" value={CAMERA_ZH[cameraMode]} /><Metric label="画面来源" value="三维场景" /><Metric label="渲染分辨率" value="320 × 176" /><Metric label="相机链路" value={offline ? '信号中断' : '已连接'} /></dl><p className="p-helper">仅合成画面。使用上方相机控件切换成像预设。</p></>}
        </div>
      </section>
      <section className="p-mission-summary" aria-label="任务进度"><div className="p-heading-row"><span className="p-eyebrow">{drone.mission === 'Returning' ? '返航航段' : manual ? '人工驾驶' : '任务进度'}</span><span className="p-progress-value">{manual ? '手动' : `${Math.floor(percent(drone.progress))}%`}</span></div><Progress value={drone.progress} label={`${drone.mission === 'Returning' ? '返航航段' : manual ? '人工驾驶' : '任务'}${manual ? '' : '进度'}${offline ? '，最后已知' : ''}`} tone={drone.mission === 'Returning' ? 'warning' : 'cyan'} /><div className="p-heading-row p-small p-secondary"><span>{drone.task}</span><span>{MISSION_ZH[drone.mission]}</span></div>
        {manual && <p className="p-helper">自由飞行中 · 由驾驶员直接操控，无自动航线进度。</p>}
        {drone.mission === 'Returning' && <p className="p-helper p-tone-warning">{drone.intent === 'Aborted' ? '已请求中止' : '已请求提前返航'} · 正在安全降落</p>}
        {drone.mission === 'Completed' && drone.result && <div className={`p-mission-result p-tone-${resultTone}`} role="status" data-testid="mission-result">{drone.result === 'Succeeded' ? <CheckCircle2 size={18} aria-hidden="true" /> : drone.result === 'Aborted' ? <XCircle size={18} aria-hidden="true" /> : drone.result === 'Manual' ? <Joystick size={18} aria-hidden="true" /> : <CornerDownLeft size={18} aria-hidden="true" />}<div><strong>{zhResult(drone.result)}</strong><span className="p-small">{offline ? '最后已知结果' : drone.result === 'Manual' ? (distance(drone.position, drone.home) < 2.5 ? '已降落至起降点' : '已就地安全降落') : '已降落至起降点'} · {clock(drone.elapsed)}</span></div></div>}
      </section>
      <Alarms snapshot={snapshot} drone={drone} />
      <DemoScenarios key={`scenarios-${drone.id}`} snapshot={snapshot} drone={drone} />
    </div>
  </aside>
}

type StepState = 'Pending' | 'Active' | 'Complete' | 'Held' | 'Ended early' | 'Aborted'
const STEP_STATE_ZH: Record<StepState, string> = { Pending: '待执行', Active: '进行中', Complete: '已完成', Held: '已悬停', 'Ended early': '提前结束', Aborted: '已中止' }
function missionSteps(drone: Drone): { label: string; state: StepState }[] {
  const labels = ['起飞前检查', '起飞与爬升', '巡检航线', '返航走廊', '降落与完成']
  if (drone.mission === 'Idle') return labels.map(label => ({ label, state: 'Pending' }))
  if (drone.mission === 'Preflight') return labels.map((label, index) => ({ label, state: index === 0 ? 'Active' : 'Pending' }))
  if (drone.mission === 'Manual') return labels.map((label, index) => ({ label, state: index === 1 ? 'Complete' : index === 2 ? 'Active' : 'Pending' }))
  const earlyReturn = drone.mission === 'Returning' || (drone.mission === 'Completed' && (drone.result === 'Returned Early' || drone.result === 'Aborted'))
  let active = 1
  if (drone.mission === 'Completed') active = labels.length
  else if (drone.flight === 'Landing') active = 4
  else if (earlyReturn) active = 3
  else {
    const climbDistance = drone.waypoints[0] ? distance(drone.home, drone.waypoints[0].position) : 0
    const lastInspection = drone.waypoints[drone.waypoints.length - 3]
    // Waypoint milestones are projected onto the engine's smoothed route.
    const returnIndex = lastInspection && drone.path.length ? drone.path.reduce((best, point, index, path) => distance(point, lastInspection.position) < distance(path[best], lastInspection.position) ? index : best, 0) : drone.path.length - 1
    const returnDistance = length(drone.path.slice(0, returnIndex + 1))
    active = drone.distance < climbDistance - 0.1 ? 1 : drone.distance < returnDistance ? 2 : 3
  }
  return labels.map((label, index) => ({ label, state: earlyReturn && index === 2 ? drone.intent === 'Aborted' || drone.result === 'Aborted' ? 'Aborted' : 'Ended early' : index < active ? 'Complete' : index === active ? drone.mission === 'Holding' ? 'Held' : 'Active' : 'Pending' }))
}

export function AnalyticsPanel({ snapshot, drone }: { snapshot: Snapshot; drone: Drone }) {
  const [showSpeed, setShowSpeed] = useState(true)
  const [showAltitude, setShowAltitude] = useState(true)
  const [tab, setTab] = useState<'Steps' | 'Activity'>('Steps')
  const tabsId = useId()
  const history = drone.history.slice(-SIM.historyLimit)
  const events = snapshot.events.filter(event => event.droneId === drone.id).sort((a, b) => b.time - a.time || b.id - a.id)
  const steps = missionSteps(drone)
  const offline = drone.connection === 'Offline'
  const stateText = tab === 'Activity' ? `${events.length} 条动态` : drone.result ? zhResult(drone.result) : MISSION_ZH[drone.mission]
  return <section className="analytics-panel" aria-label={`${drone.id} 任务分析`}>
    <header className="p-heading-row"><h2>导航</h2><span className="p-small p-secondary">{drone.mission === 'Manual' ? '手动操控' : <>航线进度 <strong className="p-nav-progress">{Math.floor(percent(drone.progress))}%</strong></>}</span></header>
    <div className="p-chart-controls" role="group" aria-label="遥测曲线"><button type="button" className="p-chart-toggle p-speed-toggle" aria-pressed={showSpeed} onClick={() => setShowSpeed(value => !value)}><span aria-hidden="true" />速度</button><button type="button" className="p-chart-toggle p-altitude-toggle" aria-pressed={showAltitude} onClick={() => setShowAltitude(value => !value)}><span aria-hidden="true" />高度</button><span className={`p-chart-status p-small ${offline ? 'p-tone-warning' : 'p-secondary'}`}>{offline ? '最后已知' : snapshot.paused ? '已暂停' : '模拟时间'}</span></div>
    <div className="p-chart" data-testid="telemetry-chart" aria-label="按模拟时间记录的地速与高度">
      {!showSpeed && !showAltitude ? <div className="p-chart-empty">选择“速度”或“高度”以显示遥测曲线。</div> : history.length === 0 ? <div className="p-chart-empty">等待模拟采样数据。</div> : <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <LineChart data={history} margin={{ top: 5, right: 0, bottom: 0, left: 0 }} accessibilityLayer>
          <CartesianGrid stroke="rgba(221,234,225,.10)" vertical={false} strokeDasharray="2 4" />
          <XAxis dataKey="time" type="number" domain={['dataMin', 'dataMax']} tickFormatter={clock} tick={{ fill: '#bac7c5', fontSize: 12 }} axisLine={false} tickLine={false} tickCount={3} minTickGap={24} height={20} />
          <YAxis yAxisId="speed" hide={!showSpeed} orientation="left" domain={[0, 'auto']} tick={{ fill: '#bac7c5', fontSize: 12 }} axisLine={false} tickLine={false} width={26} tickCount={3} />
          <YAxis yAxisId="altitude" hide={!showAltitude} orientation="right" domain={[0, 'auto']} tick={{ fill: '#bac7c5', fontSize: 12 }} axisLine={false} tickLine={false} width={26} tickCount={3} />
          <Tooltip isAnimationActive={false} filterNull={false} contentStyle={{ background: 'rgba(29,41,43,.96)', border: '1px solid rgba(255,255,255,.14)', borderRadius: 10, fontSize: 12, color: '#f1f0e9', fontFamily: 'inherit' }} labelStyle={{ color: '#bac7c5' }} labelFormatter={value => `T+${clock(Number(value))} · 模拟时间`} formatter={(value, name) => [value == null ? '无遥测' : `${Number(value).toFixed(1)} ${name === 'Speed' ? 'm/s' : 'm'}`, name === 'Speed' ? '速度' : '高度']} />
          {showSpeed && <Line yAxisId="speed" type="linear" dataKey="speed" name="Speed" stroke="#e99a6a" strokeWidth={1.7} dot={false} activeDot={{ r: 3 }} connectNulls={false} isAnimationActive={false} />}
          {showAltitude && <Line yAxisId="altitude" type="linear" dataKey="altitude" name="Altitude" stroke="#91bfa2" strokeWidth={1.5} dot={false} activeDot={{ r: 3 }} connectNulls={false} isAnimationActive={false} />}
        </LineChart>
      </ResponsiveContainer>}
    </div>
    <div className="p-navigation-tabs"><PanelTabs id={tabsId} label="导航详情视图" items={['Steps', 'Activity'] as const} value={tab} onChange={setTab} labels={{ Steps: '步骤', Activity: '动态' }} /><span className={`p-small p-navigation-state p-tone-${drone.mission === 'Returning' ? 'warning' : drone.result === 'Aborted' ? 'danger' : 'muted'}`} title={`${drone.id} · ${drone.task}`}>{stateText}</span></div>
    <div className="p-navigation-scroll" id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} tabIndex={0}>
      {tab === 'Steps' ? drone.mission === 'Manual' ? <div className="p-chart-empty" data-testid="pilot-steps-placeholder"><Joystick size={16} aria-hidden="true" />人工驾驶中 · 使用“人工驾驶”面板或键盘直接操控，暂无自动航线步骤。</div> : <ol className="p-mission-steps" aria-label={`${drone.id} 任务步骤${offline ? '，最后已知' : ''}`}>{steps.map((step, index) => <li key={step.label} className={`p-step p-step-${step.state.toLowerCase().replace(' ', '-')}`} aria-current={step.state === 'Active' || step.state === 'Held' ? 'step' : undefined}><span className="p-step-marker" aria-hidden="true">{step.state === 'Complete' ? <Check size={12} /> : step.state === 'Held' ? <Pause size={12} /> : step.state === 'Aborted' || step.state === 'Ended early' ? <X size={12} /> : index + 1}</span><span className="p-step-name">{step.label}</span><span className="p-step-state">{STEP_STATE_ZH[step.state]}</span></li>)}</ol> : events.length === 0 ? <div className="p-chart-empty"><Activity size={16} aria-hidden="true" />该航空器暂无事件动态。</div> : <ol className="p-events" aria-label={`${drone.id} 事件动态，最新优先`}>{events.map(event => <li key={event.id} className={`p-event p-event-${event.level}`}><span className="p-event-dot" aria-hidden="true" /><span className="p-event-time" aria-label={`模拟时间 ${clock(event.time)}`}>{clock(event.time)}</span><span className="p-event-text">{zh(event.text)}</span></li>)}</ol>}
    </div>
  </section>
}

function routeEditReason(drone: Drone, paused: boolean): string | null {
  if (paused) return '请先继续演示，再编辑航线。'
  if (drone.connection === 'Offline' || drone.mission !== 'Idle') return '仅可在任务开始前且链路正常时编辑航线。'
  return null
}

function RouteEditor({ drone, waypointIndex, paused, onClose }: { drone: Drone; waypointIndex: number; paused: boolean; onClose: () => void }) {
  const waypoint = drone.waypoints[waypointIndex]
  const [coordinates, setCoordinates] = useState<[string, string, string]>(() => waypoint ? waypoint.position.map(String) as [string, string, string] : ['', '', ''])
  const [error, setError] = useState<string | null>(null)
  const id = useId()
  const isTakeoff = waypointIndex === 0
  const isLanding = waypointIndex === drone.waypoints.length - 1
  const reason = !waypoint ? '该航点已不可用。' : routeEditReason(drone, paused)
  const saveReason = reason ?? (isLanding ? '降落航点固定为起降点。' : !coordinates.some((value, index) => value.trim() === '' || Number(value) !== waypoint.position[index]) ? '请先修改坐标后再保存。' : null)
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const current = engine.getSnapshot()
    const aircraft = current.drones.find(item => item.id === drone.id)
    if (!aircraft || !aircraft.waypoints[waypointIndex]) { setError('该航点已不可用。'); return }
    const currentReason = routeEditReason(aircraft, current.paused)
    if (currentReason) { setError(currentReason); return }
    if (waypointIndex === aircraft.waypoints.length - 1) { setError('降落航点固定为起降点。'); return }
    if (coordinates.some(value => value.trim() === '' || !Number.isFinite(Number(value)))) { setError('请为每个坐标输入有效数字。'); return }
    const position = coordinates.map(Number) as Vec3
    if (isTakeoff) { position[0] = aircraft.home[0]; position[2] = aircraft.home[2] }
    const waypoints = aircraft.waypoints.map((item, index) => ({ ...item, position: index === waypointIndex ? position : [...item.position] as Vec3 }))
    const issue = engine.editRoute(drone.id, waypoints)
    if (issue) setError(zh(issue))
    else onClose()
  }
  return <Modal title={waypoint ? `航点 ${waypoint.id}` : '航线航点'} onClose={onClose} testId="route-dialog">
    <form onSubmit={save} noValidate><div className="p-modal-body"><p className="p-modal-aircraft"><DroneIcon size={18} aria-hidden="true" />{drone.id} · {drone.name}</p><p>{waypoint?.action ?? '未找到所需航点。'}</p><p className="p-small p-secondary">本地站心坐标 · 单位：米 · Y 轴为高度</p>
      {(isTakeoff || isLanding) && waypoint && <p className="p-route-lock"><LockKeyhole size={15} aria-hidden="true" />{isLanding ? '降落位置锁定为起降点。' : '起飞点的 X、Z 坐标锁定在起降走廊内。'}</p>}
      <div className="p-coordinate-grid">{(['X', 'Y', 'Z'] as const).map((axis, index) => {
        const locked = isLanding || (isTakeoff && index !== 1)
        return <label key={axis} htmlFor={`${id}-${axis}`}><span>{axis}{axis === 'Y' ? ' · 高度' : ''}{locked && <LockKeyhole size={12} aria-label="锁定至起降点" />}</span><input id={`${id}-${axis}`} type="number" step="any" min={index === 1 ? SIM.minCruise : -SIM.worldLimit} max={index === 1 ? SIM.maxAltitude : SIM.worldLimit} value={coordinates[index]} disabled={Boolean(reason) || locked} aria-describedby={`${id}-constraints${error ? ` ${id}-error` : ''}`} onChange={event => { const next = [...coordinates] as [string, string, string]; next[index] = event.target.value; setCoordinates(next); setError(null) }} data-testid={`waypoint-${axis.toLowerCase()}`} /></label>
      })}</div>
      <p id={`${id}-constraints`} className="p-helper">巡航高度 {SIM.minCruise}–{SIM.maxAltitude} m · 场地边界 ±{SIM.worldLimit} m · 建筑净空 {SIM.clearance} m。保存前将校验完整的平滑航线。</p>
      {reason && <p className="p-feedback p-tone-warning" role="status">{reason}</p>}
      {error && <p id={`${id}-error`} className="p-feedback p-tone-warning" role="alert">{error}</p>}
    </div><footer className="p-modal-actions"><button type="button" className="p-button" onClick={onClose} data-autofocus="true">取消</button><button type="submit" className="p-button p-primary" disabled={Boolean(saveReason)} title={saveReason ?? '校验并保存航点'} data-testid="save-waypoint"><ArrowDownToLine size={15} aria-hidden="true" />保存航点</button></footer></form>
  </Modal>
}

export function RouteDialog({ drone, waypointIndex, onClose }: { drone: Drone; waypointIndex: number; onClose: () => void }) {
  const snapshot = useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot)
  const currentDrone = snapshot.drones.find(item => item.id === drone.id) ?? drone
  return <RouteEditor key={`${drone.id}-${waypointIndex}`} drone={currentDrone} waypointIndex={waypointIndex} paused={snapshot.paused} onClose={onClose} />
}
