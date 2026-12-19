import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Activity, ArrowUpRight, Bell, ChevronDown, ChevronUp, Clock3, Eye, Focus, LayoutGrid, Orbit, Pause, Play, Settings2, ShieldCheck, Video, Wifi, X } from 'lucide-react'
import { BRAND } from './config'
import { engine, isActive } from './simulation/engine'
import { nextWaypointIndex } from './simulation/routes'
import type { CameraMode } from './simulation/types'
import { MissionScene, type CameraShot } from './scene/Scene'
import { AnalyticsPanel, DetailsPanel, FleetPanel, FlightOperations, PowerPanel, RouteDialog, TelemetryPanel } from './components/Panels'
import { CampusAtlas } from './components/CampusAtlas'
import { CampusProfile } from './components/CampusProfile'
import { PilotDock } from './components/PilotDock'

const formatTime = (value: number) => `${Math.floor(value / 3600).toString().padStart(2, '0')}:${Math.floor(value / 60 % 60).toString().padStart(2, '0')}:${Math.floor(value % 60).toString().padStart(2, '0')}`
const shots = [{ id: 'overview', label: '校园全景', Icon: LayoutGrid, note: '俯瞰全校区' }, { id: 'chase', label: '跟踪', Icon: Focus, note: '跟随所选航空器' }, { id: 'orbit', label: '环绕', Icon: Orbit, note: '环绕演示视角' }, { id: 'onboard', label: '机载', Icon: Video, note: '第一视角画面' }] as const
type Nav = 'mission' | 'map' | 'profile' | 'drones'

export default function App() {
  const snapshot = useSyncExternalStore(engine.subscribe, engine.getSnapshot)
  const [utc, setUtc] = useState(new Date())
  const [cameraModes, setCameraModes] = useState<Record<string, CameraMode>>({})
  const [shot, setShot] = useState<CameraShot>('orbit')
  const [nav, setNav] = useState<Nav>('mission')
  const cameraMode = cameraModes[snapshot.selectedId] ?? 'RGB'
  const setCameraMode = (mode: CameraMode) => setCameraModes(modes => ({ ...modes, [snapshot.selectedId]: mode }))
  const [waypoint, setWaypoint] = useState<number | null>(null)
  const [fleetOpen, setFleetOpen] = useState(true)
  const [detailsOpen, setDetailsOpen] = useState(true)
  const [analyticsOpen, setAnalyticsOpen] = useState(true)
  const [mobileView, setMobileView] = useState<'fleet' | 'scene' | 'details'>('scene')
  const [help, setHelp] = useState(false)
  const [deckOpen, setDeckOpen] = useState(true)
  const deckBeforeManual = useRef(true)
  const wasManual = useRef(false)
  const drone = snapshot.drones.find(d => d.id === snapshot.selectedId)!
  const online = snapshot.drones.filter(d => d.connection === 'Online').length
  const active = snapshot.drones.filter(isActive).length
  const next = nextWaypointIndex(drone)
  const unread = snapshot.drones.reduce((sum, d) => sum + d.alerts.filter(a => !a.acknowledged).length, 0)
  const overlay = nav === 'map' || nav === 'profile'
  useEffect(() => {
    engine.run()
    const timer = setInterval(() => setUtc(new Date()), 1000)
    const visibility = () => { if (document.hidden) engine.pauseForBackground() }
    document.addEventListener('visibilitychange', visibility)
    return () => { engine.stop(); clearInterval(timer); document.removeEventListener('visibilitychange', visibility) }
  }, [])
  useEffect(() => { setWaypoint(null) }, [snapshot.selectedId])
  // 人工接管时自动收起自动飞行控制台让出画面，退出人工驾驶后恢复原先的展开状态
  useEffect(() => {
    if (drone.manual === wasManual.current) return
    wasManual.current = drone.manual
    if (drone.manual) { deckBeforeManual.current = deckOpen; setDeckOpen(false) }
    else setDeckOpen(deckBeforeManual.current)
  }, [drone.manual, deckOpen])
  useEffect(() => {
    if (!help) return
    return () => document.querySelector<HTMLButtonElement>('[aria-label="模拟说明与设置"]')?.focus()
  }, [help])
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && (e.target.matches('input,select,textarea,button') || e.target.closest('[role="dialog"]'))) return
      if (e.code === 'Space') { e.preventDefault(); engine.togglePause() }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
  useEffect(() => { if (import.meta.env.DEV) Object.defineProperty(window, '__AERON__', { configurable: true, get: () => engine.getSnapshot() }) }, [])
  const changeShot = (value: CameraShot) => { setShot(value); setNav('mission') }
  return <div className={`app-shell mobile-${mobileView} ${overlay ? 'overlay-view' : ''} ${fleetOpen ? '' : 'fleet-collapsed'} ${detailsOpen ? '' : 'details-collapsed'} ${analyticsOpen ? '' : 'analytics-collapsed'}`}>
    {!overlay && <div className="scene-slot"><MissionScene snapshot={snapshot} cameraMode={cameraMode} shot={shot} onShot={changeShot} mapView={false} onWaypoint={setWaypoint} /></div>}
    <header className="global-header">
      <a className="brand" href="./" aria-label={`${BRAND.name} · ${BRAND.subtitle}`} onClick={event => { event.preventDefault(); setNav('mission') }}><svg className="brand-symbol" width="35" height="32" viewBox="0 0 40 36" fill="none" aria-hidden="true"><path d="m14 12 12 12m0-12L14 24" stroke="currentColor" strokeWidth="2"/><ellipse cx="10" cy="9" rx="7" ry="4" transform="rotate(28 10 9)" stroke="currentColor" strokeWidth="1.5"/><ellipse cx="30" cy="9" rx="7" ry="4" transform="rotate(-28 30 9)" stroke="currentColor" strokeWidth="1.5"/><ellipse cx="10" cy="27" rx="7" ry="4" transform="rotate(-28 10 27)" stroke="currentColor" strokeWidth="1.5"/><ellipse cx="30" cy="27" rx="7" ry="4" transform="rotate(28 30 27)" stroke="currentColor" strokeWidth="1.5"/><rect x="16" y="13" width="8" height="10" rx="3" fill="currentColor"/></svg><span className="brand-name">枣庄学院<span className="brand-branch">市中校区</span></span></a>
      <nav className="primary-nav" aria-label="主导航"><button className={nav === 'mission' ? 'active' : ''} onClick={() => { setNav('mission'); setMobileView('scene') }}>任务台</button><button className={nav === 'map' ? 'active' : ''} onClick={() => { setNav('map'); setMobileView('scene') }}>校园地图</button><button className={nav === 'profile' ? 'active' : ''} onClick={() => { setNav('profile'); setMobileView('scene') }}>校情档案</button><button className={nav === 'drones' ? 'active' : ''} onClick={() => { setNav('drones'); setFleetOpen(true); setMobileView('fleet'); document.querySelector<HTMLInputElement>('[data-testid="fleet-search"]')?.focus() }}>机队</button><button onClick={() => setHelp(true)}>设置</button></nav>
      <div className="header-metrics"><div className="header-chip"><Clock3 size={18} /><span><small>飞行计时</small><strong>{formatTime(drone.elapsed)}</strong></span></div><div className="header-chip"><Wifi size={18} /><span><small>模拟链路</small><strong>{drone.connection === 'Online' ? `${drone.signal}% · 在线` : '信号中断'}</strong></span></div></div>
      <div className="header-actions"><span className="demo-badge">演示</span><button className="icon-button" aria-label={snapshot.paused ? '继续演示' : '暂停演示'} title="暂停整个模拟" onClick={engine.togglePause}>{snapshot.paused ? <Play size={17} /> : <Pause size={17} />}</button><button className="icon-button notification-button" aria-label={`查看 ${unread} 条未确认告警`} title="查看航空器告警" onClick={() => { const fault = snapshot.drones.find(d => d.alerts.some(a => !a.acknowledged)); if (fault) engine.select(fault.id); setNav('mission'); setDetailsOpen(true); setMobileView('details'); requestAnimationFrame(() => document.querySelector('.p-alarms')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })) }}><Bell size={18} />{unread > 0 && <i />}</button><button className="icon-button" aria-label="模拟说明与设置" title="模拟设置与说明" onClick={() => setHelp(true)}><Settings2 size={18} /></button></div>
    </header>
    {snapshot.paused && <div className="paused-banner"><Pause size={13} /><span>{snapshot.backgroundPaused ? '页面不可见时已暂停' : '模拟已暂停'}</span><button onClick={engine.togglePause}>继续演示 <Play size={12} /></button></div>}
    <nav className="mobile-nav" aria-label="视图切换">{(['fleet', 'scene', 'details'] as const).map(v => <button key={v} onClick={() => { setNav('mission'); setMobileView(v) }} className={!overlay && mobileView === v ? 'active' : ''}>{v === 'fleet' ? '机队' : v === 'scene' ? '数字孪生' : '详情'}</button>)}<button className={nav === 'map' ? 'active' : ''} onClick={() => { setNav('map'); setMobileView('scene') }}>地图</button><button className={nav === 'profile' ? 'active' : ''} onClick={() => { setNav('profile'); setMobileView('scene') }}>档案</button></nav>
    {nav === 'map' && <CampusAtlas snapshot={snapshot} onBack={() => setNav('mission')} />}
    {nav === 'profile' && <CampusProfile onOpenAtlas={() => setNav('map')} onBack={() => setNav('mission')} />}
    {!overlay && <main className="workspace-overlay">
      <div className="left-stack"><div className="fleet-slot"><FleetPanel snapshot={snapshot} /></div><div className="live-telemetry-slot"><TelemetryPanel snapshot={snapshot} drone={drone} /></div><div className="power-slot"><PowerPanel snapshot={snapshot} drone={drone} /></div></div>
      <div className="center-stack">
        {!drone.manual && <div className="waypoint-track" aria-label="航线航点">{drone.waypoints.map((w, i) => <button key={w.id} className={`${i < next ? 'passed' : ''} ${i === next ? 'current' : ''}`} onClick={() => setWaypoint(i)} aria-label={`编辑 ${w.id}：${w.action}`}><span>{w.id}</span><i /><small>{i === 0 ? '起飞' : i === 5 ? '起降点' : `航点 ${i}`}</small></button>)}</div>}
        <section className={`flight-deck glass-panel${deckOpen ? '' : ' is-collapsed'}`} aria-label="航空器相机与飞行控制"><div className="flight-deck-title"><div className="flight-deck-heading"><h2>飞行控制</h2><p><span className="status-dot" />{drone.id}<span>·</span>{active} 项任务执行中</p></div><div className="flight-deck-actions"><div className="autonomy-badge"><span className="status-dot" />{drone.mission === 'Holding' ? '位置悬停' : drone.connection === 'Offline' ? '无控制链路' : drone.manual ? '人工驾驶' : '自主飞行'}</div><button type="button" className="deck-toggle" data-testid="deck-toggle" aria-expanded={deckOpen} aria-controls="flight-deck-body" aria-label={deckOpen ? '收起飞行控制台' : '展开飞行控制台'} title={deckOpen ? '收起飞行控制台，让出画面' : '展开飞行控制台'} onClick={() => setDeckOpen(open => !open)}>{deckOpen ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronUp size={16} aria-hidden="true" />}</button></div></div>
          <div className="flight-deck-body" id="flight-deck-body">
            <div className="camera-shots" role="group" aria-label="主相机视角">{shots.map(({ id, label, Icon, note }) => <button key={id} className={shot === id && !overlay ? 'active' : ''} onClick={() => changeShot(id)} aria-label={`相机视角：${label}`} aria-pressed={shot === id && !overlay} title={note}><Icon size={16} strokeWidth={1.5} aria-hidden="true" /><span>{label}</span></button>)}</div>
            <FlightOperations snapshot={snapshot} drone={drone} />
          </div>
        </section>
        <PilotDock key={drone.id} snapshot={snapshot} drone={drone} onManualStart={() => setShot(current => current === 'onboard' ? current : 'chase')} />
      </div>
      <div className="right-stack"><div className="analytics-slot"><AnalyticsPanel snapshot={snapshot} drone={drone} /></div><div className="details-slot"><DetailsPanel snapshot={snapshot} drone={drone} cameraMode={cameraMode} onCameraMode={setCameraMode} /></div></div>
    </main>}
    <footer className="status-footer"><span><ShieldCheck size={12} /> 模拟演示环境 <b>·</b> 未连接任何真实设备</span><span>{online}/{snapshot.drones.length} 架在线 <b>·</b> {utc.toISOString().slice(11, 19)} UTC <b>·</b> 模拟 {formatTime(snapshot.time)}</span></footer>
    {waypoint !== null && !drone.manual && <RouteDialog drone={drone} waypointIndex={waypoint} onClose={() => setWaypoint(null)} />}
    {help && <div className="info-overlay" onClick={() => setHelp(false)}><section role="dialog" aria-modal="true" aria-labelledby="info-title" className="info-dialog glass-panel" onClick={e => e.stopPropagation()} onKeyDown={e => {
      if (e.key === 'Escape') { e.stopPropagation(); setHelp(false) }
      if (e.key === 'Tab') { const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('button'); if (e.shiftKey && document.activeElement === buttons[0]) { e.preventDefault(); buttons[buttons.length - 1].focus() } else if (!e.shiftKey && document.activeElement === buttons[buttons.length - 1]) { e.preventDefault(); buttons[0].focus() } }
    }}><button className="icon-button info-close" aria-label="关闭说明" onClick={() => setHelp(false)} autoFocus><X size={18} /></button><span className="eyebrow">工作区设置</span><h2 id="info-title">你的视角，同一个校园。</h2><p>本地模拟的航空器、遥测与相机画面。不会有任何飞控指令离开浏览器，也不连接任何真实设备。</p><div className="settings-toggles"><button aria-label="显示或隐藏机队面板" aria-pressed={fleetOpen} onClick={() => setFleetOpen(v => !v)}><LayoutGrid size={17} />机队面板<span>{fleetOpen ? '显示' : '隐藏'}</span></button><button aria-label="显示或隐藏导航面板" aria-pressed={analyticsOpen} onClick={() => setAnalyticsOpen(v => !v)}><Activity size={17} />导航曲线<span>{analyticsOpen ? '显示' : '隐藏'}</span></button><button aria-label="显示或隐藏机载视角" aria-pressed={detailsOpen} onClick={() => setDetailsOpen(v => !v)}><Eye size={17} />机载视角<span>{detailsOpen ? '显示' : '隐藏'}</span></button></div><dl><dt>悬停不是暂停</dt><dd>悬停会继续消耗电量与任务时间；暂停会冻结整个模拟，包括不可见的自主飞行。</dd><dt>信号中断</dt><dd>仅保留最后收到的位置与相机画面，恢复遥测后同步航空器的当前状态。</dd><dt>模拟成像</dt><dd>夜间模式增强曝光；红外热成像映射的是预设材质温度，并非传感器实测值。琥珀色点云为合成的表面扫描叠加层。</dd><dt>相机操作</dt><dd>校园全景、跟踪、环绕与机载视角均采用平滑插值相机。拖拽可自由观察，右键拖拽平移，滚轮缩放。</dd><dt>人工驾驶</dt><dd>选中在线且落地的航空器后可点击“接管人工驾驶”，自动爬升至 38 m 后响应操控：W/A/S/D 平移、Q/E 转向、R/F 升降（方向键同样可用），也可按住屏幕方向键；点击“降落”就地垂直降落，或“返航”退出人工驾驶并沿安全走廊自动返航。</dd><dt>控制台收起</dt><dd>“飞行控制”标题右侧的箭头可把底部控制台收起为一条标题栏，露出更多校园画面；接管人工驾驶时自动收起，退出人工驾驶后恢复。</dd></dl><button className="info-done" onClick={() => setHelp(false)}>返回运营台 <ArrowUpRight size={15} /></button></section></div>}
  </div>
}
