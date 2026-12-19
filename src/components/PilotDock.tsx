import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronsDown, ChevronsUp, CornerDownLeft, Joystick, RotateCcw, RotateCw } from 'lucide-react'
import { SIM } from '../config'
import { FLIGHT_ZH, zh } from '../i18n'
import { commandReason, engine, manualReason } from '../simulation/engine'
import { distance } from '../simulation/routes'
import type { Drone, PilotInput, Snapshot } from '../simulation/types'
import { Modal } from './Panels'
import './pilot.css'

const ZERO: PilotInput = { forward: 0, strafe: 0, yaw: 0, lift: 0 }
const KEY_AXES: Record<string, Partial<PilotInput>> = {
  KeyW: { forward: 1 }, ArrowUp: { forward: 1 },
  KeyS: { forward: -1 }, ArrowDown: { forward: -1 },
  KeyA: { strafe: -1 }, KeyD: { strafe: 1 },
  KeyQ: { yaw: -1 }, ArrowLeft: { yaw: -1 },
  KeyE: { yaw: 1 }, ArrowRight: { yaw: 1 },
  KeyR: { lift: 1 }, PageUp: { lift: 1 },
  KeyF: { lift: -1 }, PageDown: { lift: -1 },
}
const clampAxis = (value: number) => Math.max(-1, Math.min(1, value))
function combine(sources: Map<string, Partial<PilotInput>>): PilotInput {
  const sum = { forward: 0, strafe: 0, yaw: 0, lift: 0 }
  for (const source of sources.values()) { sum.forward += source.forward ?? 0; sum.strafe += source.strafe ?? 0; sum.yaw += source.yaw ?? 0; sum.lift += source.lift ?? 0 }
  return { forward: clampAxis(sum.forward), strafe: clampAxis(sum.strafe), yaw: clampAxis(sum.yaw), lift: clampAxis(sum.lift) }
}

function HoldButton({ source, input, label, hint, icon, pressed, disabled, testId, onPress, onRelease }: {
  source: string; input: Partial<PilotInput>; label: string; hint: string; icon?: ReactNode; pressed: boolean; disabled: boolean; testId: string
  onPress: (source: string, input: Partial<PilotInput>) => void; onRelease: (source: string) => void
}) {
  return <button type="button" className={`pilot-key${pressed ? ' is-pressed' : ''}`} aria-label={`${label}（${hint}）`} aria-pressed={pressed} data-testid={testId} disabled={disabled}
    onPointerDown={event => { if (disabled) return; event.preventDefault(); event.currentTarget.setPointerCapture?.(event.pointerId); onPress(source, input) }}
    onPointerUp={event => { onRelease(source); if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId) }}
    onPointerCancel={() => onRelease(source)}
    onLostPointerCapture={() => onRelease(source)}
    onContextMenu={event => event.preventDefault()}
    onKeyDown={event => { if (disabled) return; if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPress(source, input) } }}
    onKeyUp={event => { if (event.key === 'Enter' || event.key === ' ') onRelease(source) }}
    onBlur={() => onRelease(source)}
  >{icon}<span>{label}</span><kbd>{hint}</kbd></button>
}

export function PilotDock({ snapshot, drone, onManualStart }: { snapshot: Snapshot; drone: Drone; onManualStart?: () => void }) {
  const sources = useRef(new Map<string, Partial<PilotInput>>())
  const [axes, setAxes] = useState<PilotInput>(ZERO)
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null)
  const [confirmReturn, setConfirmReturn] = useState(false)
  const manual = drone.mission === 'Manual'
  const offline = drone.connection === 'Offline'
  const active = manual && !offline && !snapshot.paused

  const push = () => {
    const next = combine(sources.current)
    setAxes(next)
    engine.setPilotInput(drone.id, next)
  }
  const press = (source: string, input: Partial<PilotInput>) => { sources.current.set(source, input); push() }
  const release = (source: string) => { if (sources.current.delete(source)) push() }
  const clearAll = () => { if (sources.current.size) { sources.current.clear(); push() } }

  useEffect(() => {
    if (!active) {
      sources.current.clear()
      setAxes(current => current.forward || current.strafe || current.yaw || current.lift ? ZERO : current)
      engine.setPilotInput(drone.id, ZERO)
    }
  }, [active, drone.id])
  useEffect(() => { if (!manual) setConfirmReturn(false) }, [manual])
  useEffect(() => {
    if (!active) return
    const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.matches('input,select,textarea') || target.closest('[role="dialog"]') !== null)
    const down = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      if (typing(event.target) || document.querySelector('[role="dialog"]')) return
      const mapping = KEY_AXES[event.code]
      if (!mapping) return
      event.preventDefault()
      press(`key:${event.code}`, mapping)
    }
    const up = (event: KeyboardEvent) => { if (KEY_AXES[event.code]) release(`key:${event.code}`) }
    const drop = () => clearAll()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', drop)
    document.addEventListener('visibilitychange', drop)
    return () => {
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up)
      window.removeEventListener('blur', drop); document.removeEventListener('visibilitychange', drop)
      sources.current.clear(); engine.setPilotInput(drone.id, ZERO)
    }
  }, [active, drone.id])

  const startReasonRaw = manual ? null : manualReason(drone, snapshot.paused)
  const startReason = startReasonRaw ? zh(startReasonRaw) : null
  const landReasonRaw = manual ? commandReason(drone, 'land', snapshot.paused) : null
  const landReason = landReasonRaw ? zh(landReasonRaw) : null
  const returnReasonRaw = manual ? commandReason(drone, 'return', snapshot.paused) : null
  const returnReason = returnReasonRaw ? zh(returnReasonRaw) : null
  const actionReason = landReason ?? returnReason

  const start = () => {
    const error = engine.startManual(drone.id)
    setFeedback(error ? { text: zh(error), error: true } : { text: `已接管人工驾驶 · 自动爬升至 ${SIM.manualAltitude} m，随后响应你的操控。`, error: false })
    if (!error) onManualStart?.()
  }
  const land = () => {
    const error = engine.command(drone.id, 'land')
    setFeedback(error ? { text: zh(error), error: true } : { text: '已启动人工降落，正在垂直下降至地面。', error: false })
  }
  const doReturn = () => {
    const error = engine.command(drone.id, 'return')
    setConfirmReturn(false)
    setFeedback(error ? { text: zh(error), error: true } : { text: '已退出人工驾驶，正沿安全走廊自动返航。', error: false })
  }
  const feedbackLine = feedback && <p className={`p-feedback pilot-feedback ${feedback.error ? 'p-tone-warning' : 'p-tone-normal'}`} role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>
  const statusText = manual ? (offline ? '链路中断 · 自动悬停' : snapshot.paused ? '已暂停' : `人工接管中 · ${FLIGHT_ZH[drone.flight]}`) : '未接管 · 自动飞行优先'
  const startHint = startReason ?? `接管后自动爬升至 ${SIM.manualAltitude} m · W/S 前进后退、A/D 左右平移、Q/E 转向、R/F 升降（方向键同样可用）`

  return <section className="pilot-deck glass-panel" aria-label="人工驾驶" data-testid="pilot-deck" data-manual={manual}>
    {!manual ? <div className="pilot-idle">
      <h2 className="pilot-idle-title"><Joystick size={15} aria-hidden="true" />人工驾驶</h2>
      <span className="pilot-status"><i aria-hidden="true" />{statusText}</span>
      <button type="button" className="p-button p-primary pilot-toggle" data-testid="pilot-toggle" disabled={Boolean(startReason)} title={startReason ?? `接管 ${drone.id}，自动爬升至 ${SIM.manualAltitude} m 后由你操控`} onClick={start}><Joystick size={15} aria-hidden="true" />接管人工驾驶</button>
      <p className={`pilot-copy${startReason ? ' pilot-reason' : ''}`} role={startReason ? 'status' : undefined}>{startHint}</p>
      {feedbackLine}
    </div> : <div className="pilot-active">
      <header className="pilot-heading">
        <h2><Joystick size={15} aria-hidden="true" />人工驾驶</h2>
        <span className="pilot-status is-on"><i aria-hidden="true" />{statusText}</span>
      </header>
      <div className="pilot-console">
        <div className="pilot-pad" role="group" aria-label="平移控制">
          <div className="pilot-grid">
            <span aria-hidden="true" />
            <HoldButton source="pad-forward" input={{ forward: 1 }} label="前进" hint="W" pressed={axes.forward > 0.05} disabled={!active} testId="pilot-forward" onPress={press} onRelease={release} />
            <span aria-hidden="true" />
            <HoldButton source="pad-left" input={{ strafe: -1 }} label="左移" hint="A" pressed={axes.strafe < -0.05} disabled={!active} testId="pilot-left" onPress={press} onRelease={release} />
            <button type="button" className="pilot-key pilot-hover-key" aria-label="原地悬停" title="松开所有输入并原地悬停" data-testid="pilot-hover" disabled={!active} onClick={clearAll}><span>悬停</span></button>
            <HoldButton source="pad-right" input={{ strafe: 1 }} label="右移" hint="D" pressed={axes.strafe > 0.05} disabled={!active} testId="pilot-right" onPress={press} onRelease={release} />
            <span aria-hidden="true" />
            <HoldButton source="pad-back" input={{ forward: -1 }} label="后退" hint="S" pressed={axes.forward < -0.05} disabled={!active} testId="pilot-back" onPress={press} onRelease={release} />
            <span aria-hidden="true" />
          </div>
        </div>
        <div className="pilot-pad" role="group" aria-label="转向与升降控制">
          <div className="pilot-alt-grid">
            <HoldButton source="pad-yaw-left" input={{ yaw: -1 }} label="左转" hint="Q" icon={<RotateCcw size={14} aria-hidden="true" />} pressed={axes.yaw < -0.05} disabled={!active} testId="pilot-yaw-left" onPress={press} onRelease={release} />
            <HoldButton source="pad-yaw-right" input={{ yaw: 1 }} label="右转" hint="E" icon={<RotateCw size={14} aria-hidden="true" />} pressed={axes.yaw > 0.05} disabled={!active} testId="pilot-yaw-right" onPress={press} onRelease={release} />
            <HoldButton source="pad-up" input={{ lift: 1 }} label="上升" hint="R" icon={<ChevronsUp size={15} aria-hidden="true" />} pressed={axes.lift > 0.05} disabled={!active} testId="pilot-up" onPress={press} onRelease={release} />
            <HoldButton source="pad-down" input={{ lift: -1 }} label="下降" hint="F" icon={<ChevronsDown size={15} aria-hidden="true" />} pressed={axes.lift < -0.05} disabled={!active} testId="pilot-down" onPress={press} onRelease={release} />
          </div>
        </div>
        <dl className="pilot-hud" aria-label="人工驾驶遥测">
          <div><dt>航向</dt><dd>{Math.round(drone.heading) % 360}<small>°</small></dd></div>
          <div><dt>高度</dt><dd>{drone.position[1].toFixed(1)}<small> m</small></dd></div>
          <div><dt>地速</dt><dd>{drone.speed.toFixed(1)}<small> m/s</small></dd></div>
          <div><dt>距起降点</dt><dd>{Math.round(distance(drone.position, drone.home))}<small> m</small></dd></div>
        </dl>
        <div className="pilot-side">
          <button type="button" className="p-button" data-testid="pilot-land" disabled={Boolean(landReason)} title={landReason ?? '就地垂直降落并退出人工驾驶'} onClick={land}><ChevronsDown size={15} aria-hidden="true" />降落</button>
          <button type="button" className="p-button" data-testid="pilot-return" disabled={Boolean(returnReason)} title={returnReason ?? '退出人工驾驶，沿安全走廊返航'} onClick={() => setConfirmReturn(true)}><CornerDownLeft size={15} aria-hidden="true" />返航</button>
        </div>
      </div>
      {actionReason && <p className="pilot-reason" role="status">{actionReason}</p>}
      {offline && <p className="pilot-offline-note" role="status">链路中断：航空器已按失效保护自动悬停，恢复遥测后可继续操控。</p>}
      {feedbackLine}
    </div>}
    {confirmReturn && <Modal title="确认返航？" onClose={() => setConfirmReturn(false)} testId="pilot-return-dialog">
      <div className="p-modal-body">
        <p className="p-modal-aircraft"><Joystick size={18} aria-hidden="true" />{drone.id} · {drone.name}</p>
        <p>结束人工驾驶，由自动飞控沿安全高度走廊返回起降点并降落。</p>
        <p className="p-secondary">降落后本次飞行结果记为 <strong className="p-tone-warning">提前返航</strong>。</p>
        {returnReason && <p className="p-feedback p-tone-warning" role="alert">{returnReason}</p>}
      </div>
      <footer className="p-modal-actions">
        <button type="button" className="p-button" onClick={() => setConfirmReturn(false)} data-autofocus="true">取消</button>
        <button type="button" className="p-button p-primary" disabled={Boolean(returnReason)} onClick={doReturn} data-testid="pilot-return-confirm">确认返航</button>
      </footer>
    </Modal>}
  </section>
}
