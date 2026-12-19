import assert from 'node:assert/strict'
import test from 'node:test'
import { BUILDINGS, SIM } from '../src/config'
import { commandReason, manualReason, SimulationEngine } from '../src/simulation/engine'
import { distance, landingBlocked, length, manualBlocked, safeReturn, samplePath, validatePath, validateWaypoints } from '../src/simulation/routes'
import type { Drone, Result, Vec3, Waypoint } from '../src/simulation/types'

const ID = 'AX-02'
const STEP = 0.05
const EPSILON = 1e-8

function createEngine() {
  assert.equal(SIM.step, STEP, 'tests require a fixed 50 ms simulation step')
  const engine = new SimulationEngine(false)
  engine.select(ID)
  assert.equal(engine.getSnapshot().selectedId, ID)
  assert.equal(drone(engine).mission, 'Idle')
  return engine
}

function drone(engine: SimulationEngine): Drone {
  const selected = engine.getSnapshot().drones.find(d => d.id === ID)
  assert.ok(selected, `${ID} must exist`)
  return selected
}

function near(actual: number, expected: number, message = 'values should agree') {
  assert.ok(Math.abs(actual - expected) < EPSILON, `${message}: ${actual} versus ${expected}`)
}

function advance(engine: SimulationEngine, seconds: number) {
  const ticks = Math.round(seconds / STEP)
  near(ticks * STEP, seconds, 'advance must use whole fixed steps')
  for (let i = 0; i < ticks; i++) engine.step()
}

function until(engine: SimulationEngine, predicate: (d: Drone) => boolean, seconds = 180) {
  for (let i = 0; i < seconds / STEP; i++) {
    if (predicate(drone(engine))) return
    engine.step()
  }
  assert.ok(predicate(drone(engine)), `condition not reached after ${seconds}s: ${JSON.stringify({
    mission: drone(engine).mission, flight: drone(engine).flight, progress: drone(engine).progress,
  })}`)
}

function startFlying(engine: SimulationEngine, minimumDistance = 70) {
  assert.equal(engine.command(ID, 'start'), null)
  until(engine, d => d.mission === 'In Progress' && d.distance >= minimumDistance)
}

function events(engine: SimulationEngine, text: RegExp) {
  return engine.getSnapshot().events.filter(event => event.droneId === ID && text.test(event.text))
}

function assertCompleted(engine: SimulationEngine, result: Result) {
  const d = drone(engine)
  assert.equal(d.mission, 'Completed')
  assert.equal(d.flight, 'Grounded')
  assert.equal(d.result, result)
  assert.deepEqual(d.position, d.home)
  assert.equal(d.position[1], 1)
  assert.equal(d.speed, 0)
  assert.equal(d.verticalSpeed, 0)
  assert.equal(d.remaining, 0)
  assert.equal(d.eta, 0)
  near(d.distance, d.pathLength)
  near(d.progress, 100)
}

// Exclude observation metadata when comparing hidden autonomous physics.
function autonomousState(d: Drone) {
  return {
    ...d, connection: 'Online', signal: 0, lastSeen: 0,
    previousPosition: [0, 0, 0], alerts: [], history: [],
  }
}

function assertClearOfBuildings(position: Vec3) {
  for (const building of BUILDINGS) {
    const inside = Math.abs(position[0] - building.position[0]) < building.size[0] / 2 + SIM.clearance
      && Math.abs(position[2] - building.position[1]) < building.size[2] / 2 + SIM.clearance
      && position[1] < building.size[1] + SIM.clearance
    assert.equal(inside, false, `${position.join(', ')} conflicts with ${building.name}`)
  }
}

test('non-demo engine starts idle; valid start enters preflight and duplicate start is rejected', () => {
  const engine = createEngine()
  const initial = drone(engine)
  assert.equal(engine.getSnapshot().time, 0)
  assert.ok(engine.getSnapshot().drones.every(d => d.mission === 'Idle' && d.flight === 'Grounded'))
  assert.equal(initial.connection, 'Online')
  assert.deepEqual(initial.position, initial.home)
  assert.equal(validateWaypoints(initial.home, initial.waypoints), null)
  assert.equal(commandReason(initial, 'start'), null)
  assert.equal(engine.command(ID, 'start'), null)
  assert.equal(drone(engine).mission, 'Preflight')
  assert.equal(drone(engine).flight, 'Grounded')
  assert.equal(drone(engine).result, undefined)
  assert.equal(events(engine, /Preflight passed/).length, 1)

  const before = engine.getSnapshot()
  assert.match(engine.command(ID, 'start')!, /no active mission/i)
  assert.deepEqual(engine.getSnapshot(), before, 'rejection must not reset preflight or add events')
  advance(engine, 0.8)
  assert.equal(drone(engine).mission, 'Preflight')
  assert.deepEqual(drone(engine).position, initial.home)
  advance(engine, 0.2)
  assert.equal(drone(engine).mission, 'In Progress')
  assert.equal(drone(engine).flight, 'Taking Off')
  assert.ok(drone(engine).position[1] > initial.home[1])
  assert.equal(events(engine, /Takeoff authorized/).length, 1)
  assert.match(engine.command(ID, 'start')!, /no active mission/i)
})

test('preflight validates battery, launch pad, live link, and route before starting', () => {
  const engine = createEngine()
  const initial = drone(engine)
  assert.equal(commandReason({ ...initial, battery: SIM.startBattery }, 'start'), null)
  assert.match(commandReason({ ...initial, battery: SIM.startBattery - 0.01 }, 'start')!, /battery/i)
  assert.match(commandReason({ ...initial, position: [initial.home[0] + 2, 1, initial.home[2]] }, 'start')!, /launch pad/i)
  assert.match(commandReason({ ...initial, waypoints: initial.waypoints.slice(1) }, 'start')!, /six/i)
  assert.match(commandReason(initial, 'start', true)!, /resume/i)

  assert.equal(engine.inject(ID, 'disconnect'), null)
  assert.match(engine.command(ID, 'start')!, /no control link/i)
  assert.equal(drone(engine).mission, 'Idle')
  assert.equal(engine.inject(ID, 'restore'), null)
  assert.equal(engine.inject(ID, 'battery'), null)
  assert.match(engine.command(ID, 'start')!, /battery/i)
  assert.equal(drone(engine).mission, 'Idle')
  assert.equal(events(engine, /Preflight passed/).length, 0)
})

test('a full mission transitions through takeoff, flight, landing, and ground success', () => {
  const engine = createEngine()
  assert.equal(engine.command(ID, 'start'), null)
  const flights = new Set([drone(engine).flight])
  until(engine, d => {
    flights.add(d.flight)
    if (d.mission !== 'Completed') assert.equal(d.result, undefined)
    return d.mission === 'Completed'
  })
  for (const phase of ['Taking Off', 'Flying', 'Landing', 'Grounded'] as const) {
    assert.ok(flights.has(phase), `missing flight phase: ${phase}`)
  }
  assertCompleted(engine, 'Succeeded')
  assert.equal(events(engine, /Landed at home · mission Succeeded/).length, 1)
  const completed = drone(engine)
  advance(engine, 2)
  assertCompleted(engine, 'Succeeded')
  assert.equal(drone(engine).elapsed, completed.elapsed)
  assert.equal(events(engine, /Landed at home/).length, 1)
})

test('hold freezes position and route progress, not elapsed time or battery; resume uses the same path', () => {
  const engine = createEngine()
  startFlying(engine)
  const flying = drone(engine)
  assert.equal(engine.command(ID, 'hold'), null)
  const held = drone(engine)
  assert.equal(held.mission, 'Holding')
  assert.equal(held.flight, 'Holding')
  assert.equal(held.speed, 0)
  assert.equal(held.verticalSpeed, 0)
  assert.deepEqual(held.position, flying.position)
  assert.deepEqual(held.path, flying.path)
  assert.equal(held.progress, flying.progress)
  assert.match(engine.command(ID, 'hold')!, /active outbound mission/i)

  advance(engine, 5)
  const later = drone(engine)
  for (const key of ['position', 'path', 'pathLength', 'distance', 'remaining', 'progress', 'segment', 'heading', 'eta'] as const) {
    assert.deepEqual(later[key], held[key], `${key} must remain frozen while holding`)
  }
  near(later.elapsed - held.elapsed, 5)
  assert.ok(later.battery < held.battery)
  assert.ok(later.history.length > held.history.length)
  assert.equal(later.mission, 'Holding')
  assert.equal(engine.command(ID, 'resume'), null)
  const resumed = drone(engine)
  assert.equal(resumed.mission, 'In Progress')
  for (const key of ['position', 'path', 'pathLength', 'distance', 'remaining', 'progress', 'segment', 'elapsed'] as const) {
    assert.deepEqual(resumed[key], later[key], `${key} must not reset on resume`)
  }
  assert.match(engine.command(ID, 'resume')!, /held mission/i)
  advance(engine, 1)
  const moving = drone(engine)
  assert.ok(moving.distance > resumed.distance)
  assert.ok(moving.progress > resumed.progress)
  assert.notDeepEqual(moving.position, resumed.position)
  assert.deepEqual(moving.path, resumed.path)
  assert.deepEqual(moving.position, samplePath(resumed.path, moving.distance).position)
  until(engine, d => d.mission === 'Completed')
  assertCompleted(engine, 'Succeeded')
})

test('pause freezes the entire world snapshot and blocks operations until resumed', () => {
  const engine = createEngine()
  startFlying(engine)
  assert.equal(engine.inject(ID, 'battery'), null)
  assert.equal(engine.inject('AX-01', 'disconnect'), null)
  engine.togglePause()
  const paused = engine.getSnapshot()
  assert.equal(paused.paused, true)
  assert.equal(paused.backgroundPaused, false)
  advance(engine, 20)
  assert.match(engine.command(ID, 'hold')!, /resume/i)
  assert.match(engine.inject(ID, 'disconnect')!, /resume/i)
  assert.match(engine.editRoute(ID, drone(engine).waypoints)!, /resume/i)
  engine.acknowledge(ID)
  assert.deepEqual(engine.getSnapshot(), paused, 'time, every aircraft, history, alerts, events, and revision must freeze')
  engine.togglePause()
  advance(engine, 1)
  near(engine.getSnapshot().time - paused.time, 1)
  assert.ok(drone(engine).distance > paused.drones.find(d => d.id === ID)!.distance)
})

test('background pause also freezes hidden offline physics without accumulating catch-up time', () => {
  const engine = createEngine()
  const reference = createEngine()
  startFlying(engine)
  startFlying(reference)
  assert.equal(engine.inject(ID, 'disconnect'), null)
  engine.pauseForBackground()
  const paused = engine.getSnapshot()
  assert.equal(paused.paused, true)
  assert.equal(paused.backgroundPaused, true)
  advance(engine, 30)
  engine.pauseForBackground()
  assert.deepEqual(engine.getSnapshot(), paused)
  engine.togglePause()
  assert.equal(engine.getSnapshot().backgroundPaused, false)
  advance(engine, 2)
  advance(reference, 2)
  assert.equal(engine.inject(ID, 'restore'), null)
  near(engine.getSnapshot().time, reference.getSnapshot().time)
  assert.deepEqual(autonomousState(drone(engine)), autonomousState(drone(reference)))
})

for (const scenario of [
  { name: 'during takeoff', at: 1, held: false },
  { name: 'from the far side of the site', at: 250, held: false },
  { name: 'while holding', at: 100, held: true },
]) {
  test(`safe return ${scenario.name} is continuous, collision-free, and completes Returned Early`, () => {
    const engine = createEngine()
    startFlying(engine, scenario.at)
    if (scenario.held) assert.equal(engine.command(ID, 'hold'), null)
    const before = drone(engine)
    assert.equal(engine.command(ID, 'return'), null)
    const returning = drone(engine)
    assert.equal(returning.mission, 'Returning')
    assert.equal(returning.intent, 'Returned Early')
    assert.equal(returning.result, undefined)
    assert.deepEqual(returning.position, before.position, 'return must not teleport to a corridor')
    assert.equal(returning.elapsed, before.elapsed)
    assert.equal(returning.battery, before.battery)
    assert.deepEqual(returning.path[0], before.position)
    assert.deepEqual(returning.path.at(-1), before.home)
    assert.deepEqual(returning.path, safeReturn(before.position, before.home))
    assert.equal(validatePath(returning.path), null)
    near(returning.pathLength, length(returning.path))
    assert.equal(returning.distance, 0)
    assert.equal(returning.progress, 0)
    for (let traveled = 0; traveled <= returning.pathLength; traveled += 0.5) {
      assertClearOfBuildings(samplePath(returning.path, traveled).position)
    }
    const accepted = engine.getSnapshot()
    for (const command of ['return', 'abort', 'hold', 'resume', 'start'] as const) {
      assert.equal(typeof engine.command(ID, command), 'string', `${command} should be rejected during return`)
    }
    assert.deepEqual(engine.getSnapshot(), accepted)

    let previous = returning
    let previousTime = engine.getSnapshot().time
    until(engine, current => {
      const time = engine.getSnapshot().time
      if (time !== previousTime) {
        const maximumTravel = Math.max(SIM.cruiseSpeed, SIM.verticalSpeed) * (time - previousTime)
        assert.ok(distance(previous.position, current.position) <= maximumTravel + EPSILON, 'return movement must be continuous')
        assert.ok(current.distance >= previous.distance)
        assert.deepEqual(current.path, returning.path)
        assertClearOfBuildings(current.position)
        previous = current
        previousTime = time
      }
      if (current.mission !== 'Completed') assert.equal(current.result, undefined)
      return current.mission === 'Completed'
    })
    assertCompleted(engine, 'Returned Early')
    assert.equal(events(engine, /Landed at home · mission Returned Early/).length, 1)
  })
}

test('abort records intent immediately but reports Aborted only after safe landing', () => {
  const engine = createEngine()
  startFlying(engine, 200)
  const before = drone(engine)
  assert.equal(engine.command(ID, 'abort'), null)
  assert.equal(drone(engine).mission, 'Returning')
  assert.equal(drone(engine).intent, 'Aborted')
  assert.equal(drone(engine).result, undefined)
  assert.deepEqual(drone(engine).position, before.position)
  assert.equal(validatePath(drone(engine).path), null)
  assert.equal(events(engine, /Abort intent recorded/).length, 1)
  until(engine, d => {
    if (d.mission !== 'Completed') assert.equal(d.result, undefined)
    return d.mission === 'Completed'
  })
  assertCompleted(engine, 'Aborted')
  assert.equal(events(engine, /Landed at home · mission Aborted/).length, 1)
})

test('offline telemetry stays frozen with null history gaps while autonomous flight continues; restore synchronizes', () => {
  const engine = createEngine()
  const reference = createEngine()
  startFlying(engine)
  startFlying(reference)
  assert.equal(engine.inject(ID, 'disconnect'), null)
  const disconnected = drone(engine)
  assert.equal(disconnected.connection, 'Offline')
  assert.equal(disconnected.signal, 0)
  assert.ok(disconnected.alerts.some(a => a.kind === 'link' && !a.acknowledged))
  for (const command of ['start', 'hold', 'resume', 'return', 'abort'] as const) {
    assert.match(engine.command(ID, command)!, /no control link/i)
  }
  assert.match(engine.inject(ID, 'battery')!, /restore telemetry/i)
  advance(engine, 5)
  advance(reference, 5)
  const stale = drone(engine)
  assert.deepEqual({ ...stale, history: [] }, { ...disconnected, history: [] })
  assert.ok(drone(reference).distance > disconnected.distance)
  const gaps = stale.history.filter(sample => sample.time > disconnected.lastSeen)
  assert.ok(gaps.length >= 4, 'offline sampling should retain the data gap')
  for (const gap of gaps) assert.deepEqual(gap, { time: gap.time, altitude: null, speed: null, battery: null })
  assert.equal(engine.inject(ID, 'restore'), null)
  const restored = drone(engine)
  assert.equal(restored.connection, 'Online')
  assert.ok(restored.signal > 0)
  assert.equal(restored.lastSeen, engine.getSnapshot().time)
  assert.deepEqual(autonomousState(restored), autonomousState(drone(reference)))
  assert.deepEqual(restored.previousPosition, restored.position, 'restoration must not interpolate across missing telemetry')
  assert.equal(restored.alerts.some(a => a.kind === 'link'), false)
  assert.deepEqual(restored.history.slice(0, stale.history.length), stale.history)
  assert.equal(restored.history.at(-1)!.altitude, null)
  advance(engine, 1.2)
  advance(reference, 1.2)
  const latest = drone(engine).history.at(-1)!
  assert.ok(latest.time > restored.lastSeen)
  for (const value of [latest.altitude, latest.speed, latest.battery]) assert.equal(typeof value, 'number')
  for (const gap of gaps) assert.ok(drone(engine).history.some(sample => sample.time === gap.time && sample.altitude === null))
  assert.deepEqual(autonomousState(drone(engine)), autonomousState(drone(reference)))
})

for (const completion of [
  { command: undefined, result: 'Succeeded' },
  { command: 'return', result: 'Returned Early' },
  { command: 'abort', result: 'Aborted' },
] as const) {
  test(`restoring telemetry synchronizes a task that completed offline with result ${completion.result}`, () => {
    const engine = createEngine()
    const reference = createEngine()
    startFlying(engine, 140)
    startFlying(reference, 140)
    if (completion.command) {
      assert.equal(engine.command(ID, completion.command), null)
      assert.equal(reference.command(ID, completion.command), null)
    }
    assert.equal(engine.inject(ID, 'disconnect'), null)
    const disconnected = drone(engine)
    advance(engine, 120)
    advance(reference, 120)
    assertCompleted(reference, completion.result)
    assert.equal(drone(engine).mission, disconnected.mission)
    assert.deepEqual(drone(engine).position, disconnected.position)
    assert.equal(drone(engine).elapsed, disconnected.elapsed)
    assert.equal(drone(engine).battery, disconnected.battery)
    assert.equal(drone(engine).result, undefined)
    assert.equal(events(engine, /Landed at home/).length, 0, 'offline completion must not leak through live events')
    assert.ok(drone(engine).history.some(sample => sample.altitude === null && sample.speed === null && sample.battery === null))
    assert.equal(engine.inject(ID, 'restore'), null)
    assertCompleted(engine, completion.result)
    assert.deepEqual(autonomousState(drone(engine)), autonomousState(drone(reference)))
    assert.equal(events(engine, new RegExp(`Telemetry restored.*result: ${completion.result}`)).length, 1)
    assert.equal(drone(engine).alerts.some(a => a.kind === 'link'), false)
    advance(engine, 1.2)
    assertCompleted(engine, completion.result)
    assert.equal(drone(engine).history.at(-1)!.altitude, drone(engine).home[1])
    assert.ok(drone(engine).history.some(sample => sample.altitude === null))
  })
}

test('acknowledging low battery does not repair the condition or remove its alert', () => {
  const engine = createEngine()
  assert.equal(engine.inject(ID, 'battery'), null)
  const before = drone(engine)
  assert.equal(before.battery, 19)
  assert.equal(before.alerts.filter(a => a.kind === 'battery').length, 1)
  engine.acknowledge(ID)
  const acknowledged = drone(engine)
  assert.equal(acknowledged.battery, before.battery)
  assert.deepEqual(acknowledged.alerts, before.alerts.map(alert => ({ ...alert, acknowledged: true })))
  assert.match(engine.command(ID, 'start')!, /battery/i)
  advance(engine, 2)
  assert.ok(drone(engine).battery < before.battery)
  assert.equal(drone(engine).alerts.filter(a => a.kind === 'battery').length, 1)
  assert.equal(drone(engine).alerts.find(a => a.kind === 'battery')!.acknowledged, true)
  assert.equal(events(engine, /Low battery threshold reached/).length, 1)
})

test('acknowledging a link alert does not reconnect or enable commands', () => {
  const engine = createEngine()
  startFlying(engine)
  assert.equal(engine.inject(ID, 'disconnect'), null)
  const before = drone(engine)
  engine.acknowledge(ID)
  assert.equal(drone(engine).connection, 'Offline')
  assert.equal(drone(engine).signal, 0)
  assert.equal(drone(engine).lastSeen, before.lastSeen)
  assert.deepEqual(drone(engine).position, before.position)
  assert.ok(drone(engine).alerts.some(a => a.kind === 'link' && a.acknowledged))
  assert.match(engine.command(ID, 'hold')!, /no control link/i)
  advance(engine, 2)
  assert.equal(drone(engine).connection, 'Offline')
  assert.deepEqual(drone(engine).position, before.position)
})

test('repeated disconnect, battery injection, restore, and acknowledgment do not duplicate events or alerts', () => {
  const engine = createEngine()
  assert.equal(engine.inject(ID, 'battery'), null)
  const batteryEvents = engine.getSnapshot().events
  const batteryAlerts = drone(engine).alerts
  for (let i = 0; i < 3; i++) assert.match(engine.inject(ID, 'battery')!, /already active/i)
  assert.deepEqual(engine.getSnapshot().events, batteryEvents)
  assert.deepEqual(drone(engine).alerts, batteryAlerts)
  assert.equal(engine.inject(ID, 'disconnect'), null)
  const disconnected = engine.getSnapshot()
  for (let i = 0; i < 3; i++) assert.equal(engine.inject(ID, 'disconnect'), null)
  assert.deepEqual(engine.getSnapshot().events, disconnected.events)
  assert.deepEqual(drone(engine).alerts, disconnected.drones.find(d => d.id === ID)!.alerts)
  assert.equal(events(engine, /communication interrupted/).length, 1)
  engine.acknowledge(ID)
  const acknowledgedEvents = engine.getSnapshot().events
  engine.acknowledge(ID)
  assert.deepEqual(engine.getSnapshot().events, acknowledgedEvents)
  advance(engine, 2)
  assert.equal(engine.inject(ID, 'disconnect'), null)
  assert.equal(events(engine, /communication interrupted/).length, 1)
  assert.equal(drone(engine).alerts.length, 2)
  assert.equal(engine.inject(ID, 'restore'), null)
  const restoredEvents = engine.getSnapshot().events
  assert.equal(engine.inject(ID, 'restore'), null)
  assert.deepEqual(engine.getSnapshot().events, restoredEvents)
  assert.equal(events(engine, /Telemetry restored/).length, 1)
  assert.equal(drone(engine).alerts.length, 1)
  assert.equal(drone(engine).alerts[0].kind, 'battery')
  assert.equal(drone(engine).alerts[0].acknowledged, true)
})

test('a valid idle route edit is accepted and becomes the mission path', () => {
  const engine = createEngine()
  const route = structuredClone(drone(engine).waypoints)
  route[1].position[1] = 45
  assert.equal(validateWaypoints(drone(engine).home, route), null)
  assert.equal(engine.editRoute(ID, route), null)
  assert.deepEqual(drone(engine).waypoints, route)
  const edited = drone(engine)
  assert.equal(validatePath(edited.path), null)
  near(edited.pathLength, length(edited.path))
  assert.equal(engine.command(ID, 'start'), null)
  assert.deepEqual(drone(engine).path, edited.path)
  assert.match(engine.editRoute(ID, route)!, /before mission start/i)
})

const invalidRoutes: { name: string; change: (route: Waypoint[], home: Vec3) => void; reason: RegExp }[] = [
  { name: 'missing waypoint', change: route => { route.pop() }, reason: /six/i },
  { name: 'landing away from home', change: route => { route[5].position[0] += 5 }, reason: /launch pad/i },
  { name: 'takeoff outside launch corridor', change: route => { route[0].position[0] += 5 }, reason: /launch corridor/i },
  { name: 'cruise below minimum altitude', change: route => { route[2].position[1] = 31 }, reason: /at least 32/i },
  { name: 'path outside horizontal bounds', change: route => { route[2].position[0] = SIM.worldLimit + 20 }, reason: /safe flight volume/i },
  { name: 'waypoint just outside horizontal bounds', change: route => { route[2].position[0] = SIM.worldLimit + 1 }, reason: /safe flight volume/i },
  { name: 'above the ceiling', change: route => { route[2].position[1] = 66 }, reason: /safe flight volume/i },
  { name: 'descent through a building', change: route => { route[4].position = [2, 33, 15] }, reason: /conflicts with 综合楼.*35 m/ },
  { name: 'non-finite waypoint coordinate', change: route => { route[2].position[0] = Number.NaN }, reason: /safe flight volume/i },
]

for (const invalid of invalidRoutes) {
  test(`invalid route is rejected without mutation: ${invalid.name}`, () => {
    const engine = createEngine()
    const initial = drone(engine)
    const route = structuredClone(initial.waypoints)
    invalid.change(route, initial.home)
    const before = engine.getSnapshot()
    const reason = engine.editRoute(ID, route)
    assert.notEqual(reason, null, `${invalid.name} must be rejected, but editRoute accepted it`)
    assert.match(reason!, invalid.reason)
    assert.deepEqual(engine.getSnapshot(), before, 'invalid edits must not change the route or emit events')
    assert.match(validateWaypoints(initial.home, route)!, invalid.reason)
    assert.match(commandReason({ ...initial, waypoints: route }, 'start')!, invalid.reason)
  })
}

test('path validation checks building collisions along segments, not just at endpoints', () => {
  const start: Vec3 = [-80, 10, -20]
  const end: Vec3 = [90, 10, -20]
  assert.equal(validatePath([start, start]), null)
  assert.equal(validatePath([end, end]), null)
  assert.match(validatePath([start, end])!, /conflicts with 校史馆/)
  assert.match(validatePath([start])!, /at least two points/i)
})

test('restoration and repeated samples never exceed the telemetry history cap', () => {
  const engine = createEngine()
  advance(engine, 150)
  engine.inject(ID, 'disconnect')
  advance(engine, 150)
  engine.inject(ID, 'restore')
  assert.ok(drone(engine).history.length <= SIM.historyLimit)
  advance(engine, 2)
  assert.ok(drone(engine).history.length <= SIM.historyLimit)
})

test('safe-return paths remain valid all along the outbound route and never descend to the return corridor', () => {
  const initial = drone(createEngine())
  for (let traveled = 0; traveled <= initial.pathLength; traveled += 5) {
    const position = samplePath(initial.path, traveled).position
    const path = safeReturn(position, initial.home)
    assert.deepEqual(path[0], position)
    assert.deepEqual(path.at(-1), initial.home)
    assert.equal(validatePath(path), null, `unsafe return from outbound distance ${traveled}`)
    assert.ok(path[1][1] >= Math.max(position[1], SIM.returnAltitude))
  }
  const highPosition: Vec3 = [0, 60, 68]
  const path = safeReturn(highPosition, initial.home)
  assert.deepEqual(path[0], highPosition)
  assert.equal(validatePath(path), null)
  assert.ok(path.slice(0, -1).every(point => point[1] >= highPosition[1]))
})

function startManualReady(engine: SimulationEngine) {
  assert.equal(engine.startManual(ID), null)
  until(engine, d => d.mission === 'Manual' && d.flight !== 'Taking Off' && d.position[1] >= SIM.manualAltitude - 1e-6, 20)
  const ready = drone(engine)
  assert.equal(ready.manual, true)
  assert.equal(ready.mission, 'Manual')
  assert.equal(ready.position[1], SIM.manualAltitude)
}

test('manual control engages only for grounded, linked, charged aircraft and auto-climbs to the manual altitude', () => {
  const engine = createEngine()
  const initial = drone(engine)
  assert.equal(initial.manual, false)
  assert.equal(manualReason(initial), null)
  assert.match(manualReason(initial, true)!, /resume/i)
  assert.match(commandReason(initial, 'land')!, /only during manual flight/i)

  // an autonomous mission in progress blocks manual takeover
  assert.equal(engine.command(ID, 'start'), null)
  assert.match(engine.startManual(ID)!, /grounded aircraft between missions/i)
  assert.equal(drone(engine).mission, 'Preflight')
  assert.equal(drone(engine).manual, false)

  // link loss and low battery also block takeover
  const offline = createEngine()
  assert.equal(offline.inject(ID, 'disconnect'), null)
  assert.match(offline.startManual(ID)!, /no control link/i)
  assert.equal(drone(offline).mission, 'Idle')
  assert.equal(offline.inject(ID, 'restore'), null)
  assert.equal(offline.inject(ID, 'battery'), null)
  assert.match(offline.startManual(ID)!, /battery/i)
  assert.equal(drone(offline).manual, false)

  // stale pilot input from before takeover is discarded; takeover never teleports the aircraft
  const fresh = createEngine()
  fresh.setPilotInput(ID, { forward: 1 })
  assert.equal(fresh.startManual(ID), null)
  const engaged = drone(fresh)
  assert.equal(engaged.manual, true)
  assert.equal(engaged.mission, 'Manual')
  assert.equal(engaged.flight, 'Taking Off')
  assert.deepEqual(engaged.position, engaged.home)
  assert.equal(engaged.result, undefined)
  assert.equal(engaged.elapsed, 0)
  assert.deepEqual(engaged.path, [engaged.home])
  assert.equal(events(fresh, /Manual control engaged · auto climb to 38 m, pilot input enabled/).length, 1)
  advance(fresh, 1)
  const climbing = drone(fresh)
  assert.ok(climbing.position[1] > 1 && climbing.position[1] < SIM.manualAltitude)
  assert.deepEqual([climbing.position[0], climbing.position[2]], [engaged.home[0], engaged.home[2]])
  assert.equal(climbing.flight, 'Taking Off')
  until(fresh, d => d.flight !== 'Taking Off', 20)
  const hovered = drone(fresh)
  assert.equal(hovered.mission, 'Manual')
  assert.equal(hovered.position[1], SIM.manualAltitude)
  assert.ok(['Flying', 'Holding'].includes(hovered.flight))
  assert.equal(events(fresh, /Manual takeoff complete · pilot control enabled/).length, 1)
  // without pilot input the aircraft holds position even though stale input existed before takeover
  advance(fresh, 1.5)
  const resting = drone(fresh)
  assert.deepEqual(resting.position, hovered.position)
  assert.equal(resting.flight, 'Holding')
  assert.equal(resting.speed, 0)
})

test('pilot inputs drive manual flight: forward, yaw, strafe, lift, and free landing completes Manual', () => {
  const engine = createEngine()
  const home = drone(engine).home
  startManualReady(engine)
  const start = drone(engine)

  // forward along heading 0 = north (-z)
  engine.setPilotInput(ID, { forward: 1 })
  advance(engine, 1.2)
  const forward = drone(engine)
  assert.ok(forward.position[2] < start.position[2] - 3, `forward should move north: z=${forward.position[2]}`)
  assert.ok(Math.abs(forward.position[0] - start.position[0]) < 1e-6)
  assert.ok(forward.speed > 4)
  assert.equal(forward.position[1], SIM.manualAltitude)
  assert.equal(forward.flight, 'Flying')

  // releasing input decays speed smoothly into a stationary hover
  engine.setPilotInput(ID, { forward: 0 })
  advance(engine, 1.6)
  const hover = drone(engine)
  assert.ok(hover.speed < 0.05)
  assert.equal(hover.flight, 'Holding')

  // yaw right rotates clockwise at manualYawRate
  const headingBefore = hover.heading
  engine.setPilotInput(ID, { yaw: 1 })
  advance(engine, 0.5)
  engine.setPilotInput(ID, { yaw: 0 })
  advance(engine, 0.3)
  const turned = drone(engine)
  near(turned.heading, headingBefore + SIM.manualYawRate * 0.5, 'yaw should integrate at the manual yaw rate')

  // strafe moves along the right-hand vector of the new heading
  const rad = turned.heading * Math.PI / 180
  engine.setPilotInput(ID, { strafe: 1 })
  advance(engine, 1)
  engine.setPilotInput(ID, { strafe: 0 })
  advance(engine, 1.6)
  const strafed = drone(engine)
  const dx = strafed.position[0] - turned.position[0], dz = strafed.position[2] - turned.position[2]
  const travel = Math.hypot(dx, dz)
  assert.ok(travel > 3, `strafe should move the aircraft: ${travel}`)
  assert.ok(Math.abs(dx / travel - Math.cos(rad)) < 0.02 && Math.abs(dz / travel - Math.sin(rad)) < 0.02, `strafe direction ${dx / travel}, ${dz / travel}`)
  assert.equal(strafed.flight, 'Holding')

  // lift climbs; non-finite input is ignored and the previous axis value is kept
  const level = drone(engine).position[1]
  engine.setPilotInput(ID, { lift: 1 })
  advance(engine, 0.9)
  const raised = drone(engine).position[1]
  assert.ok(raised > level + 1.5 && raised <= SIM.maxAltitude)
  engine.setPilotInput(ID, { lift: Number.NaN })
  advance(engine, 1)
  const stillRaising = drone(engine).position[1]
  assert.ok(stillRaising > raised, 'non-finite input must not clear the previous axis value')
  engine.setPilotInput(ID, { lift: 0 })
  advance(engine, 1.6)
  assert.equal(drone(engine).flight, 'Holding')

  // out-of-range input is clamped to full deflection
  engine.setPilotInput(ID, { forward: -4 })
  advance(engine, 0.6)
  const back = drone(engine)
  assert.ok(back.speed > 4 && back.speed <= SIM.manualSpeed + 0.01)
  engine.setPilotInput(ID, { forward: 0 })
  advance(engine, 1.6)

  // land away from home: vertical descent to open ground finishes with result Manual
  const beforeLanding = drone(engine)
  assert.ok(distance(beforeLanding.position, home) > 2.5, 'aircraft should have left the launch pad')
  assert.equal(landingBlocked(beforeLanding.position[0], beforeLanding.position[2]), false, 'test expects open ground below the aircraft')
  assert.equal(engine.command(ID, 'land'), null)
  assert.equal(events(engine, /Manual landing initiated · vertical descent to ground/).length, 1)
  until(engine, d => d.mission === 'Completed', 30)
  const final = drone(engine)
  assert.equal(final.result, 'Manual')
  assert.equal(final.manual, false)
  assert.equal(final.flight, 'Grounded')
  assert.equal(final.position[1], 1)
  assert.ok(distance(final.position, final.home) > 2.5)
  near(final.remaining, distance(final.position, final.home))
  assert.equal(final.speed, 0)
  assert.equal(final.verticalSpeed, 0)
  assert.equal(final.progress, 100)
  assert.equal(final.eta, 0)
  assert.equal(events(engine, /Manual landing complete · control released/).length, 1)
  assert.equal(events(engine, /at launch pad/).length, 0)

  // pilot input after landing is ignored and the aircraft stays grounded
  engine.setPilotInput(ID, { forward: 1, lift: 1 })
  advance(engine, 1)
  assert.deepEqual(drone(engine).position, final.position)

  // a completed manual flight can be taken over again
  assert.ok(drone(engine).battery >= SIM.startBattery)
  assert.equal(engine.startManual(ID), null)
  assert.equal(drone(engine).mission, 'Manual')
  assert.equal(drone(engine).manual, true)
})

test('manual flight can land back at the pad, or hand over to safe return from mid-air', () => {
  const pad = createEngine()
  startManualReady(pad)
  assert.equal(pad.command(ID, 'land'), null)
  until(pad, d => d.mission === 'Completed', 30)
  const atHome = drone(pad)
  assert.equal(atHome.result, 'Manual')
  assert.equal(atHome.manual, false)
  assert.deepEqual(atHome.position, atHome.home)
  assert.equal(atHome.flight, 'Grounded')
  assert.equal(atHome.remaining, 0)
  assert.equal(events(pad, /Manual landing complete at launch pad · control released/).length, 1)
  assert.ok(atHome.battery >= SIM.startBattery)
  assert.equal(pad.startManual(ID), null, 'a completed manual flight on the pad can be taken over again')

  const engine = createEngine()
  startManualReady(engine)
  advance(engine, 0.5)
  assert.match(engine.command(ID, 'abort')!, /use return to home/i)
  assert.match(engine.command(ID, 'start')!, /grounded with no active mission/i)
  engine.setPilotInput(ID, { forward: 1 })
  advance(engine, 1)
  const moving = drone(engine)
  assert.ok(moving.speed > 4)
  assert.match(engine.startManual(ID)!, /grounded aircraft between missions/i)
  assert.equal(engine.command(ID, 'return'), null)
  const returning = drone(engine)
  assert.equal(returning.manual, false)
  assert.equal(returning.mission, 'Returning')
  assert.equal(returning.intent, 'Returned Early')
  assert.equal(returning.result, undefined)
  assert.ok(distance(returning.position, moving.position) <= SIM.manualSpeed * SIM.publish + 0.1, 'handover must not teleport the aircraft')
  assert.deepEqual(returning.path, safeReturn(returning.position, returning.home))
  assert.equal(validatePath(returning.path), null)
  assert.equal(events(engine, /Manual control released · safe return to home in progress/).length, 1)
  assert.match(engine.command(ID, 'land')!, /only during manual flight/i)
  assert.match(engine.startManual(ID)!, /grounded aircraft between missions/i)
  until(engine, d => d.mission === 'Completed', 120)
  assertCompleted(engine, 'Returned Early')
  assert.equal(events(engine, /Landed at home · mission Returned Early/).length, 1)
})

test('manual flight respects building clearance, wall sliding, and rejects landing inside clearance zones', () => {
  // Pure clearance helpers follow the same 7 m envelope as validatePath
  const building = BUILDINGS.find(b => b.id === 'bldg-4')!
  const [bx, bz] = building.position
  const [bw, bh, bd] = building.size
  const top = bh + SIM.clearance
  const wallX = bx + bw / 2 + SIM.clearance
  assert.equal(manualBlocked([bx, top - 0.01, bz]), true)
  assert.equal(manualBlocked([bx, top, bz]), false)
  assert.equal(manualBlocked([wallX - 0.01, 12, bz]), true)
  assert.equal(manualBlocked([wallX, 12, bz]), false)
  assert.equal(manualBlocked([bx, 12, bz - bd / 2 - SIM.clearance + 0.01]), true)
  assert.equal(landingBlocked(bx, bz), true)
  assert.equal(landingBlocked(wallX - 0.01, bz), true)
  assert.equal(landingBlocked(wallX, bz), false)

  // AX-02 launches at x = 72, 3 m east of bldg-4's clearance wall at x = 69
  const engine = createEngine()
  const home = drone(engine).home
  assert.equal(landingBlocked(home[0], home[2]), false)
  startManualReady(engine)
  engine.setPilotInput(ID, { yaw: -1 })
  advance(engine, 1.05)
  engine.setPilotInput(ID, { yaw: 0 })
  advance(engine, 0.3)
  near(drone(engine).heading, 270.75, 'heading should face west')
  engine.setPilotInput(ID, { lift: -1 })
  until(engine, d => d.position[1] <= 12, 20)
  engine.setPilotInput(ID, { lift: 0 })
  advance(engine, 1.2)
  const staged = drone(engine)
  assert.ok(staged.position[1] > 9 && staged.position[1] < 13)
  // fly forward into the clearance wall: the aircraft must stop at the edge and slide along it
  engine.setPilotInput(ID, { forward: 1 })
  for (let i = 0; i < 90; i++) {
    engine.step()
    const current = drone(engine)
    assert.equal(manualBlocked(current.position), false, `entered a clearance volume at ${current.position.join(', ')}`)
  }
  const pressed = drone(engine)
  assert.ok(pressed.position[0] >= wallX - 1e-6 && pressed.position[0] < wallX + 0.75, `should stop at the clearance wall x=${wallX}: ${pressed.position[0]}`)
  assert.ok(pressed.position[2] < staged.position[2] - 0.1, `should slide along the wall: z ${staged.position[2]} → ${pressed.position[2]}`)
  assert.ok(pressed.position[1] > 9 && pressed.position[1] < 13, 'altitude should be unchanged')
  engine.setPilotInput(ID, { forward: 0 })
  advance(engine, 1.5)

  // Fly above bldg-4 (above roof + 7 m) and try to land over the footprint: rejected without mutation
  const above = createEngine()
  startManualReady(above)
  above.setPilotInput(ID, { yaw: -1 })
  advance(above, 1.05)
  above.setPilotInput(ID, { yaw: 0 })
  above.setPilotInput(ID, { lift: -1 })
  until(above, d => d.position[1] <= 30, 20)
  above.setPilotInput(ID, { lift: 0 })
  advance(above, 1.2)
  above.setPilotInput(ID, { forward: 1 })
  until(above, d => d.position[0] <= bx + 0.5, 20)
  above.setPilotInput(ID, { forward: 0 })
  advance(above, 1.2)
  const overhead = drone(above)
  assert.equal(manualBlocked(overhead.position), false, 'aircraft is above the clearance ceiling, so manual flight is allowed')
  assert.equal(landingBlocked(overhead.position[0], overhead.position[2]), true)
  assert.ok(overhead.position[1] > top + 5, `unexpected altitude ${overhead.position[1]}`)
  assert.match(commandReason(overhead, 'land')!, /cannot land near a building/i)
  const frozen = above.getSnapshot()
  assert.match(above.command(ID, 'land')!, /cannot land near a building/i)
  assert.deepEqual(above.getSnapshot(), frozen, 'rejected landing must not mutate state or log events')
  // safe return from above the building is valid and completes
  assert.equal(above.command(ID, 'return'), null)
  const returning = drone(above)
  assert.equal(returning.mission, 'Returning')
  assert.equal(returning.manual, false)
  assert.deepEqual(returning.path, safeReturn(overhead.position, overhead.home))
  assert.equal(validatePath(returning.path), null)
  until(above, d => d.mission === 'Completed', 150)
  assertCompleted(above, 'Returned Early')
})

test('manual flight clamps to the safe flight volume bounds and freezes while paused', () => {
  const engine = createEngine()
  startManualReady(engine)
  // ceiling clamp at maxAltitude
  engine.setPilotInput(ID, { lift: 1 })
  until(engine, d => d.position[1] >= SIM.maxAltitude - 1e-6, 20)
  advance(engine, 1)
  assert.equal(drone(engine).position[1], SIM.maxAltitude)
  engine.setPilotInput(ID, { lift: 0 })
  advance(engine, 1)
  assert.equal(drone(engine).position[1], SIM.maxAltitude)
  // horizontal clamp at +worldLimit
  engine.setPilotInput(ID, { yaw: 1 })
  advance(engine, 1.05)
  engine.setPilotInput(ID, { yaw: 0 })
  engine.setPilotInput(ID, { forward: 1 })
  until(engine, d => d.position[0] >= SIM.worldLimit - 1e-6, 30)
  advance(engine, 2)
  const bounded = drone(engine)
  assert.equal(bounded.position[0], SIM.worldLimit)
  assert.equal(bounded.position[1], SIM.maxAltitude)

  // pause freezes position, history and clock even while pilot inputs change
  engine.togglePause()
  const paused = engine.getSnapshot()
  engine.setPilotInput(ID, { forward: 0, lift: -1 })
  advance(engine, 5)
  assert.match(engine.command(ID, 'land')!, /resume/i)
  assert.match(engine.command(ID, 'return')!, /resume/i)
  assert.match(engine.startManual(ID)!, /resume/i)
  assert.deepEqual(engine.getSnapshot(), paused)
  engine.togglePause()
  advance(engine, 1)
  const resumed = drone(engine)
  assert.ok(resumed.mission === 'Manual' && resumed.manual)
  assert.ok(resumed.position[1] < SIM.maxAltitude - 1, 'pilot lift input resumes after unpausing')
})

test('manual flight hover-fails safe when the link drops and resynchronizes on restore', () => {
  const engine = createEngine()
  startManualReady(engine)
  engine.setPilotInput(ID, { forward: 1 })
  advance(engine, 1)
  const beforeDrop = drone(engine)
  assert.ok(beforeDrop.speed > 4)
  assert.equal(engine.inject(ID, 'disconnect'), null)
  assert.match(engine.command(ID, 'land')!, /no control link/i)
  assert.match(engine.command(ID, 'return')!, /no control link/i)
  assert.match(engine.startManual(ID)!, /no control link/i)
  advance(engine, 2)
  const frozen = drone(engine)
  assert.equal(frozen.connection, 'Offline')
  assert.ok(distance(frozen.position, beforeDrop.position) <= SIM.manualSpeed * SIM.publish + 0.1, 'last known position is at most one publish interval ahead of the previous snapshot')
  advance(engine, 1)
  assert.deepEqual(drone(engine).position, frozen.position, 'offline telemetry stays frozen at the last known position')
  assert.equal(engine.inject(ID, 'restore'), null)
  const restored = drone(engine)
  assert.equal(restored.connection, 'Online')
  assert.equal(restored.mission, 'Manual')
  assert.equal(restored.manual, true)
  assert.ok(restored.speed < 0.05, `aircraft should hover after failsafe: speed=${restored.speed}`)
  assert.equal(restored.position[1], SIM.manualAltitude)
  assert.ok(distance(restored.position, frozen.position) < 4, 'failsafe hover only glides to a stop from the last known position')
  assert.equal(manualBlocked(restored.position), false)
  // pilot control resumes after telemetry is restored
  engine.setPilotInput(ID, { forward: 1 })
  advance(engine, 1)
  assert.ok(distance(drone(engine).position, restored.position) > 2, 'pilot inputs should work again after restore')
})
