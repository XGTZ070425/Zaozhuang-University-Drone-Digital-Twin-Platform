import { FLEET, PADS, SIM, presetRoute } from '../config'
import { distance, landingBlocked, length, manualBlocked, safeReturn, samplePath, smoothRoute, validatePath, validateWaypoints } from './routes'
import type { Command, Drone, Event, PilotInput, Snapshot, Telemetry, Waypoint } from './types'

type Entity = { truth: Drone; observed: Drone; preflightUntil: number; lastHistory: number }
type PilotKinematics = { vx: number; vz: number; vy: number; autoClimb: boolean; autoLand: boolean }
const ZERO_PILOT: PilotInput = { forward: 0, strafe: 0, yaw: 0, lift: 0 }
const clone = <T,>(value: T): T => structuredClone(value)
export const isActive = (d: Pick<Drone, 'mission'>) => ['Preflight', 'In Progress', 'Holding', 'Returning', 'Manual'].includes(d.mission)
export function manualReason(d: Drone, paused = false): string | null {
  if (paused) return 'Resume the demo to operate.'
  if (d.connection === 'Offline') return 'No control link. Restore telemetry first.'
  if (!['Idle', 'Completed'].includes(d.mission) || d.flight !== 'Grounded') return 'Manual control is available for grounded aircraft between missions.'
  if (d.battery < SIM.startBattery) return `Preflight blocked: battery must be at least ${SIM.startBattery}%.`
  return null
}
export function commandReason(d: Drone, command: Command, paused = false): string | null {
  if (paused) return 'Resume the demo to operate.'
  if (d.connection === 'Offline') return 'No control link. Restore telemetry first.'
  if (command === 'start') {
    if (!['Idle', 'Completed'].includes(d.mission) || d.flight !== 'Grounded') return 'Available when grounded with no active mission.'
    if (d.battery < SIM.startBattery) return `Preflight blocked: battery must be at least ${SIM.startBattery}%.`
    if (distance(d.position, d.home) > 1) return 'Preflight blocked: not on the launch pad.'
    return validateWaypoints(d.home, d.waypoints)
  }
  if (command === 'hold' && d.mission !== 'In Progress') return 'Available during an active outbound mission.'
  if (command === 'resume' && d.mission !== 'Holding') return 'Only a held mission can resume.'
  if (command === 'return' && !['In Progress', 'Holding', 'Manual'].includes(d.mission)) return 'Available while flying or holding; not during return.'
  if (command === 'abort') {
    if (d.mission === 'Manual') return 'Use return to home to end manual flight.'
    if (!['In Progress', 'Holding'].includes(d.mission)) return 'Available while flying or holding; not during return.'
  }
  if (command === 'land') {
    if (d.mission !== 'Manual') return 'Landing is available only during manual flight.'
    if (d.flight === 'Grounded') return 'Aircraft is already on the ground.'
    if (landingBlocked(d.position[0], d.position[2])) return 'Cannot land near a building; move to open ground or return to home.'
  }
  return null
}

export class SimulationEngine {
  private entities: Entity[] = []
  private listeners = new Set<() => void>()
  private events: Event[] = []
  private time = 0
  private paused = false
  private backgroundPaused = false
  private selectedId = 'AX-01'
  private eventId = 0
  private revision = 0
  private publishAccumulator = 0
  private travelSpeeds = new WeakMap<Drone, number>()
  private pilotInputs = new Map<string, PilotInput>()
  private pilotKinematics = new WeakMap<Drone, PilotKinematics>()
  private timer?: ReturnType<typeof setInterval>
  private snapshot!: Snapshot
  constructor(demo = true) {
    this.entities = FLEET.map((f, index) => {
      const home = clone(PADS[f.pad].position), waypoints = presetRoute(home, index), path = smoothRoute(home, waypoints)
      const truth: Drone = {
        id: f.id, name: f.name, model: f.model, task: f.task, home, connection: 'Online', signal: 98, lastSeen: 0,
        position: clone(home), previousPosition: clone(home), heading: 0, speed: 0, verticalSpeed: 0,
        battery: f.battery, voltage: 24.6, current: 0.3, temperature: 27, endurance: 0, manual: false,
        flight: 'Grounded', mission: 'Idle', elapsed: 0, distance: 0, remaining: length(path), progress: 0,
        eta: length(path) / SIM.cruiseSpeed, segment: 0, path, pathLength: length(path), waypoints, alerts: [], history: [],
      }
      return { truth, observed: clone(truth), preflightUntil: 0, lastHistory: -1 }
    })
    this.log('AX-01', 'Local simulator initialized · no real devices connected', 'info')
    if (demo) {
      this.entities[3].truth.battery = 61
      this.start(this.entities[0]); this.start(this.entities[2])
      for (let i = 0; i < 560; i++) { if (i === 240) this.start(this.entities[3]); this.step() }
      this.beginReturn(this.entities[2], false)
      this.inject('AX-04', 'battery')
      this.disconnect(this.entities[4])
    }
    this.publish()
  }
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  getSnapshot = () => this.snapshot
  select = (id: string) => { if (this.entities.some(e => e.truth.id === id)) { this.selectedId = id; this.publish() } }
  private log(id: string, text: string, level: Event['level'] = 'info') {
    this.events.unshift({ id: ++this.eventId, time: this.time, droneId: id, text, level })
    this.events.length = Math.min(this.events.length, SIM.eventLimit)
  }
  private observe(e: Entity) {
    if (e.truth.connection === 'Offline') return
    const previous = e.observed.position
    e.truth.lastSeen = this.time
    e.observed = { ...clone(e.truth), previousPosition: clone(previous) }
  }
  private publish() {
    this.snapshot = { time: this.time, paused: this.paused, backgroundPaused: this.backgroundPaused, selectedId: this.selectedId, drones: this.entities.map(e => clone(e.observed)), events: [...this.events], revision: ++this.revision }
    this.listeners.forEach(fn => fn())
  }
  run() {
    if (this.timer) return
    let last = performance.now(), accumulated = 0
    this.timer = setInterval(() => {
      const now = performance.now(), delta = (now - last) / 1000
      last = now
      if (this.paused) { accumulated = 0; return }
      if (delta > 2) { this.pauseForBackground(); accumulated = 0; return }
      accumulated += delta
      while (accumulated >= SIM.step) { this.step(); accumulated -= SIM.step }
    }, 25)
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = undefined }
  pauseForBackground = () => { if (!this.paused) { this.paused = true; this.backgroundPaused = true; this.publish() } }
  togglePause = () => { this.paused = !this.paused; this.backgroundPaused = false; this.publish() }
  private start(e: Entity) {
    const d = e.truth
    this.travelSpeeds.set(d, 0)
    d.path = smoothRoute(d.home, d.waypoints); d.pathLength = length(d.path)
    Object.assign(d, { mission: 'Preflight', flight: 'Grounded', result: undefined, intent: undefined, distance: 0, progress: 0, elapsed: 0, remaining: d.pathLength, segment: 0, speed: 0 })
    e.preflightUntil = this.time + 1
    this.log(d.id, 'Preflight passed · link, battery, route and launch pad verified', 'success')
  }
  private beginReturn(e: Entity, abort: boolean) {
    const d = e.truth, path = safeReturn(d.position, d.home), error = validatePath(path)
    if (error) return error
    d.intent = abort ? 'Aborted' : 'Returned Early'
    d.mission = 'Returning'; d.flight = 'Returning'
    d.path = path; d.pathLength = length(path); d.distance = 0; d.remaining = d.pathLength; d.progress = 0; d.segment = 1
    this.log(d.id, abort ? 'Abort intent recorded · safe return initiated' : 'Return to home · safe altitude corridor activated', 'warning')
    return null
  }
  command = (id: string, command: Command): string | null => {
    const e = this.entities.find(v => v.truth.id === id)
    if (!e) return 'Unknown aircraft.'
    const error = commandReason(e.truth, command, this.paused)
    if (error) return error
    if (command === 'start') this.start(e)
    if (command === 'hold') { e.truth.mission = 'Holding'; e.truth.flight = 'Holding'; e.truth.speed = 0; e.truth.verticalSpeed = 0; this.travelSpeeds.set(e.truth, 0); this.log(id, 'Hold accepted · maintaining position; flight clock continues') }
    if (command === 'resume') { e.truth.mission = 'In Progress'; e.truth.flight = 'Flying'; this.log(id, 'Mission resumed from held position') }
    if (command === 'return' || command === 'abort') {
      if (e.truth.mission === 'Manual') {
        const k = this.pilotKinematics.get(e.truth)
        const issue = this.beginReturn(e, command === 'abort')
        if (issue) { this.pilotKinematics.set(e.truth, k ? { ...k, vx: 0, vz: 0, vy: 0, autoClimb: false, autoLand: false } : { vx: 0, vz: 0, vy: 0, autoClimb: false, autoLand: false }); return issue }
        e.truth.manual = false; this.pilotInputs.delete(id); this.pilotKinematics.delete(e.truth)
        this.log(id, 'Manual control released · safe return to home in progress', 'warning')
      } else { const issue = this.beginReturn(e, command === 'abort'); if (issue) return issue }
    }
    if (command === 'land') {
      const k = this.pilotKinematics.get(e.truth)
      if (!k) return 'Landing is available only during manual flight.'
      k.autoLand = true; k.autoClimb = false
      k.vx = 0; k.vz = 0
      this.pilotInputs.set(id, { ...ZERO_PILOT })
      this.log(id, 'Manual landing initiated · vertical descent to ground', 'info')
    }
    this.observe(e); this.publish(); return null
  }
  startManual = (id: string): string | null => {
    const e = this.entities.find(v => v.truth.id === id)
    if (!e) return 'Unknown aircraft.'
    const error = manualReason(e.truth, this.paused)
    if (error) return error
    const d = e.truth
    d.manual = true; d.mission = 'Manual'; d.flight = 'Taking Off'; d.result = undefined; d.intent = undefined
    d.path = [clone(d.position)]; d.pathLength = 0; d.distance = 0; d.segment = 0; d.progress = 0; d.eta = 0
    d.remaining = distance(d.position, d.home); d.elapsed = 0; d.speed = 0; d.verticalSpeed = 0
    this.travelSpeeds.set(d, 0)
    this.pilotInputs.set(id, { ...ZERO_PILOT })
    this.pilotKinematics.set(d, { vx: 0, vz: 0, vy: 0, autoClimb: true, autoLand: false })
    this.log(id, `Manual control engaged · auto climb to ${SIM.manualAltitude} m, pilot input enabled`, 'success')
    this.observe(e); this.publish(); return null
  }
  setPilotInput = (id: string, input: Partial<PilotInput>) => {
    const e = this.entities.find(v => v.truth.id === id)
    if (!e || e.truth.mission !== 'Manual') return
    const current = this.pilotInputs.get(id) ?? ZERO_PILOT
    const axis = (value: number | undefined, fallback: number) => typeof value === 'number' && Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : fallback
    this.pilotInputs.set(id, { forward: axis(input.forward, current.forward), strafe: axis(input.strafe, current.strafe), yaw: axis(input.yaw, current.yaw), lift: axis(input.lift, current.lift) })
  }
  private disconnect(e: Entity) {
    if (e.truth.connection === 'Offline') return
    this.observe(e)
    e.truth.connection = 'Offline'; e.observed.connection = 'Offline'; e.truth.signal = 0; e.observed.signal = 0
    const alert = { id: `${e.truth.id}-link-${this.time}`, kind: 'link' as const, text: 'Signal lost · last known telemetry only', acknowledged: false, at: this.time }
    e.truth.alerts.push(alert); e.observed.alerts.push(clone(alert))
    this.log(e.truth.id, 'Simulated fault injection · communication interrupted', 'warning')
  }
  inject = (id: string, scenario: 'battery' | 'disconnect' | 'restore'): string | null => {
    if (this.paused) return 'Resume the demo before injecting a scenario.'
    const e = this.entities.find(v => v.truth.id === id)!
    if (scenario === 'disconnect') this.disconnect(e)
    if (scenario === 'battery') {
      if (e.truth.connection === 'Offline') return 'Restore telemetry before battery injection.'
      if (e.truth.battery <= SIM.lowBattery) return 'Low battery is already active.'
      e.truth.battery = 19
      this.log(id, 'Simulated fault injection · battery reduced to 19%', 'warning')
      this.updateBatteryAlert(e); this.observe(e)
    }
    if (scenario === 'restore' && e.truth.connection === 'Offline') {
      const gap = this.time - e.observed.lastSeen
      e.truth.connection = 'Online'; e.truth.signal = 97
      e.truth.alerts = e.truth.alerts.filter(a => a.kind !== 'link')
      this.log(id, `Telemetry restored · ${gap.toFixed(1)} s data gap retained${e.truth.result ? ` · result: ${e.truth.result}` : ' · autonomous state synchronized'}`, 'success')
      e.truth.history = clone(e.observed.history)
      e.truth.history.push({ time: this.time - 0.01, altitude: null, speed: null, battery: null })
      e.truth.history = e.truth.history.slice(-SIM.historyLimit)
      this.updateBatteryAlert(e); this.observe(e)
      e.observed.previousPosition = clone(e.observed.position)
    }
    this.publish(); return null
  }
  acknowledge = (id: string) => {
    if (this.paused) return
    const e = this.entities.find(v => v.truth.id === id)!
    const pending = e.observed.alerts.filter(a => !a.acknowledged)
    if (!pending.length) return
    const observedIds = new Set(pending.map(a => a.id))
    e.observed.alerts.forEach(a => { a.acknowledged = true }); e.truth.alerts.forEach(a => { if (observedIds.has(a.id)) a.acknowledged = true })
    this.log(id, 'Alerts acknowledged · underlying conditions remain active'); this.publish()
  }
  editRoute = (id: string, waypoints: Waypoint[]): string | null => {
    const e = this.entities.find(v => v.truth.id === id)!
    if (this.paused) return 'Resume the demo before editing.'
    if (e.truth.connection === 'Offline' || e.truth.mission !== 'Idle') return 'Route editing is available only before mission start, with a live link.'
    const error = validateWaypoints(e.truth.home, waypoints)
    if (error) return error
    e.truth.waypoints = clone(waypoints); e.truth.path = smoothRoute(e.truth.home, waypoints); e.truth.pathLength = length(e.truth.path); e.truth.remaining = e.truth.pathLength
    this.log(id, 'Route updated · safe volume and building clearances validated'); this.observe(e); this.publish(); return null
  }
  private updateBatteryAlert(e: Entity) {
    if (e.truth.battery > SIM.lowBattery || e.truth.alerts.some(a => a.kind === 'battery')) return
    e.truth.alerts.push({ id: `${e.truth.id}-battery-${this.time}`, kind: 'battery', text: 'Low battery · return to home recommended', acknowledged: false, at: this.time })
    if (e.truth.connection === 'Online') this.log(e.truth.id, 'Low battery threshold reached · return to home recommended', 'warning')
  }
  step() {
    if (this.paused) return
    const dt = SIM.step
    this.time += dt; this.publishAccumulator += dt
    for (const e of this.entities) {
      const d = e.truth, active = isActive(d)
      if (active) d.elapsed += dt
      if (d.mission === 'Preflight' && this.time >= e.preflightUntil) {
        d.mission = 'In Progress'; d.flight = 'Taking Off'
        if (d.connection === 'Online') this.log(d.id, 'Takeoff authorized · autonomous route started', 'success')
      }
      if (['In Progress', 'Returning'].includes(d.mission)) this.move(d, dt)
      if (d.mission === 'Manual') this.moveManual(d, dt)
      const airborne = d.flight !== 'Grounded'
      d.current = airborne ? 13.4 + d.speed * 0.42 + Math.max(0, d.verticalSpeed) * 1.3 : 0.3
      d.battery = Math.max(0, d.battery - d.current / (SIM.capacityAh * 3600) * 100 * dt)
      d.voltage = 21 + d.battery * 0.043 - d.current * 0.025
      d.temperature += ((airborne ? 35 + d.current * 0.1 : 26) - d.temperature) * dt * 0.025
      d.endurance = d.battery / 100 * SIM.capacityAh / Math.max(15.5, d.current) * 3600
      d.signal = d.connection === 'Online' ? Math.round(98 - Math.min(15, Math.hypot(d.position[0], d.position[2]) * 0.06)) : 0
      this.updateBatteryAlert(e)
      if (this.time - e.lastHistory >= SIM.historyInterval - 0.0001) {
        e.lastHistory = this.time
        const target = d.connection === 'Offline' ? e.observed : d
        target.history.push({ time: this.time, altitude: d.connection === 'Online' ? d.position[1] : null, speed: d.connection === 'Online' ? d.speed : null, battery: d.connection === 'Online' ? d.battery : null })
        if (target.history.length > SIM.historyLimit) target.history.shift()
      }
    }
    if (this.publishAccumulator >= SIM.publish - 0.0001) {
      this.publishAccumulator = 0
      this.entities.forEach(e => this.observe(e)); this.publish()
    }
  }
  private move(d: Drone, dt: number) {
    const look = samplePath(d.path, d.distance + 1.5)
    const dy = look.position[1] - d.position[1], horizontal = Math.hypot(look.position[0] - d.position[0], look.position[2] - d.position[2])
    const vertical = Math.abs(dy) > horizontal
    const targetSpeed = Math.min(vertical ? SIM.verticalSpeed : SIM.cruiseSpeed, Math.max(0.6, Math.sqrt(d.remaining * 4)))
    const lastSpeed = this.travelSpeeds.get(d) ?? 0
    const totalSpeed = lastSpeed + Math.max(-dt * 3.5, Math.min(dt * 2.8, targetSpeed - lastSpeed))
    this.travelSpeeds.set(d, totalSpeed)
    const old = [...d.position] as Telemetry['position']
    d.distance = Math.min(d.pathLength, d.distance + totalSpeed * dt)
    const next = samplePath(d.path, d.distance)
    d.position = next.position; d.segment = next.segment
    d.speed = Math.hypot(d.position[0] - old[0], d.position[2] - old[2]) / dt
    d.verticalSpeed = (d.position[1] - old[1]) / dt
    if (d.speed > 0.01) d.heading = (Math.atan2(d.position[0] - old[0], -(d.position[2] - old[2])) * 180 / Math.PI + 360) % 360
    d.remaining = Math.max(0, d.pathLength - d.distance); d.progress = d.distance / d.pathLength * 100
    d.eta = d.remaining / SIM.cruiseSpeed + Math.max(0, d.position[1] - 1) * (1 / SIM.verticalSpeed - 1 / SIM.cruiseSpeed)
    d.flight = d.verticalSpeed < -0.001 && d.remaining < 48 ? 'Landing' : d.mission === 'Returning' ? 'Returning' : d.verticalSpeed > 0.001 && d.distance < 40 ? 'Taking Off' : 'Flying'
    if (d.remaining < 0.001) {
      d.position = clone(d.home); d.flight = 'Grounded'; d.mission = 'Completed'; d.result = d.intent ?? 'Succeeded'; d.speed = 0; d.verticalSpeed = 0; d.eta = 0
      if (d.connection === 'Online') this.log(d.id, `Landed at home · mission ${d.result}`, d.result === 'Succeeded' ? 'success' : 'warning')
    }
  }
  private moveManual(d: Drone, dt: number) {
    const k = this.pilotKinematics.get(d)
    if (!k) return
    const input = d.connection === 'Online' ? this.pilotInputs.get(d.id) ?? ZERO_PILOT : ZERO_PILOT
    const clamp = (value: number) => Math.max(-1, Math.min(1, value))
    const [px, py, pz] = d.position
    if (!k.autoLand) d.heading = (d.heading + clamp(input.yaw) * SIM.manualYawRate * dt + 360) % 360
    let desiredVx = 0, desiredVz = 0, desiredVy = 0
    if (k.autoClimb) desiredVy = SIM.manualClimbSpeed
    else if (k.autoLand) desiredVy = -SIM.manualVerticalSpeed
    else {
      desiredVy = clamp(input.lift) * SIM.manualVerticalSpeed
      const heading = d.heading * Math.PI / 180
      const forward = clamp(input.forward), strafe = clamp(input.strafe)
      desiredVx = (Math.sin(heading) * forward + Math.cos(heading) * strafe) * SIM.manualSpeed
      desiredVz = (-Math.cos(heading) * forward + Math.sin(heading) * strafe) * SIM.manualSpeed
      const magnitude = Math.hypot(desiredVx, desiredVz)
      if (magnitude > SIM.manualSpeed) { desiredVx *= SIM.manualSpeed / magnitude; desiredVz *= SIM.manualSpeed / magnitude }
    }
    const ease = 1 - Math.exp(-dt * 5)
    k.vx += (desiredVx - k.vx) * ease; k.vz += (desiredVz - k.vz) * ease; k.vy += (desiredVy - k.vy) * ease
    const limit = SIM.worldLimit
    const cx = Math.max(-limit, Math.min(limit, px + k.vx * dt))
    const cz = Math.max(-limit, Math.min(limit, pz + k.vz * dt))
    const cy = k.autoClimb ? Math.min(SIM.manualAltitude, Math.max(1, Math.min(SIM.maxAltitude, py + k.vy * dt))) : Math.max(1, Math.min(SIM.maxAltitude, py + k.vy * dt))
    let nx = px, nz = pz, ny = py
    if (!manualBlocked([cx, ny, nz])) nx = cx; else k.vx = 0
    if (!manualBlocked([nx, ny, cz])) nz = cz; else k.vz = 0
    if (!manualBlocked([nx, cy, nz])) ny = cy; else k.vy = 0
    d.position = [nx, ny, nz]
    const horizontal = Math.hypot(nx - px, nz - pz) / dt
    const vertical = (ny - py) / dt
    d.speed = horizontal; d.verticalSpeed = vertical
    d.remaining = distance(d.position, d.home); d.eta = d.remaining / SIM.cruiseSpeed; d.progress = 0
    if (ny <= 1 + 1e-6 && k.vy < 0 && !k.autoClimb) { this.finishManualLanding(d, nx, nz); return }
    if (k.autoClimb) {
      if (ny >= SIM.manualAltitude - 1e-6) {
        k.autoClimb = false; k.vy = 0; d.flight = 'Flying'
        if (d.connection === 'Online') this.log(d.id, 'Manual takeoff complete · pilot control enabled', 'info')
      } else d.flight = 'Taking Off'
    } else if (k.autoLand) d.flight = 'Landing'
    else if (horizontal < 0.15 && Math.abs(vertical) < 0.15) d.flight = 'Holding'
    else d.flight = 'Flying'
  }
  private finishManualLanding(d: Drone, x: number, z: number) {
    d.position = [x, 1, z]; d.speed = 0; d.verticalSpeed = 0; d.flight = 'Grounded'; d.mission = 'Completed'; d.result = 'Manual'; d.manual = false
    d.remaining = distance(d.position, d.home); d.eta = 0; d.progress = 100
    this.pilotInputs.delete(d.id); this.pilotKinematics.delete(d)
    const atHome = distance(d.position, d.home) <= 2.5
    this.log(d.id, atHome ? 'Manual landing complete at launch pad · control released' : 'Manual landing complete · control released', 'success')
  }
}

export const engine = new SimulationEngine()
