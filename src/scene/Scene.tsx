import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, Line, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import { Box, Expand, LocateFixed, RotateCcw, Layers3, Radio, Navigation, VideoOff, Plus, Minus } from 'lucide-react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { BUILDINGS } from '../config'
import { CAMPUS_PLACES, placeLabel, type CampusPlace } from '../campus/data'
import { buildingHeight } from '../campus/shapes'
import { FLIGHT_ZH, SHOT_ZH } from '../i18n'
import { engine } from '../simulation/engine'
import { nextWaypointIndex } from '../simulation/routes'
import type { CameraMode, Drone, Snapshot, Vec3 } from '../simulation/types'
import { World } from './World'
import { DroneModel } from './DroneModel'

export type CameraShot = 'overview' | 'chase' | 'orbit' | 'onboard'
export type ViewAction = { kind: 'fit' | 'reset' | 'follow'; nonce: number }
const toVector = (p: Vec3) => new THREE.Vector3(...p)
const CAMPUS_TARGET: Vec3 = [-2, 0, -55]
const FEATURED_POI = ['zonghe', 'ligong', 'mozi', 'shiyan-combo', 'library', 'tiyuguan', 'esperanto', 'lake', 'nanmen', 'coalu', 'bldg-4', 'primary-ed', 'track-main', 'canteen-central', 'dorm-n1']
const PLACES_2D = CAMPUS_PLACES.filter(p => p.label)
const PLACES_3D = FEATURED_POI.map(id => CAMPUS_PLACES.find(p => p.id === id)).filter((p): p is CampusPlace => !!p)
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <div className="scene-fallback"><VideoOff /><h3>三维场景暂不可用</h3><p>浏览器未能初始化 WebGL，机队遥测与任务控制仍可正常使用。</p></div> : this.props.children }
}
function Aircraft({ drone, selected, paused, onboard }: { drone: Drone; selected: boolean; paused: boolean; onboard: boolean }) {
  const root = useRef<THREE.Group>(null)
  const initialized = useRef(false)
  const wasOnline = useRef(drone.connection === 'Online')
  const online = drone.connection === 'Online'
  useFrame((_, dt) => {
    if (!root.current) return
    root.current.visible = !onboard
    const desired = toVector(drone.position)
    if (!initialized.current || !online || !wasOnline.current) { root.current.position.copy(desired); initialized.current = true }
    else if (!paused) root.current.position.lerp(desired, 1 - Math.exp(-dt * 16))
    wasOnline.current = online
    const angle = drone.heading * Math.PI / 180
    const change = Math.atan2(Math.sin(-angle - root.current.rotation.y), Math.cos(-angle - root.current.rotation.y))
    if (!paused && online) {
      root.current.rotation.y += change * (1 - Math.exp(-dt * 9))
      root.current.rotation.z = THREE.MathUtils.lerp(root.current.rotation.z, THREE.MathUtils.clamp(change * 0.08, -0.12, 0.12), Math.min(1, dt * 8))
      root.current.rotation.x = drone.flight === 'Flying' ? 0.035 : 0
    }
  })
  return <group ref={root} name={`aircraft-${drone.id}`}>
    <group scale={selected ? 2.6 : 1.9}>
      <DroneModel flying={drone.flight !== 'Grounded' && online} selected={selected} paused={paused} />
      <mesh onClick={event => { event.stopPropagation(); engine.select(drone.id) }} onPointerOver={() => { document.body.style.cursor = 'pointer' }} onPointerOut={() => { document.body.style.cursor = '' }}><sphereGeometry args={[6.5, 10, 10]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
    </group>
  </group>
}
function ScanField({ drone, time }: { drone: Drone; time: number }) {
  const points = useMemo(() => {
    const positions: number[] = []
    const step = 1.8
    for (const b of BUILDINGS) {
      const [x, z] = b.position, [w, h, d] = b.size
      for (let xx = -w / 2; xx <= w / 2; xx += step) for (let zz = -d / 2; zz <= d / 2; zz += step) positions.push(x + xx, h + 0.6, z + zz)
      for (let y = 1.2; y < h; y += step) {
        for (let xx = -w / 2; xx <= w / 2; xx += step) { positions.push(x + xx, y, z + d / 2 + 0.25); positions.push(x + xx, y, z - d / 2 - 0.25) }
        for (let zz = -d / 2; zz <= d / 2; zz += step) { positions.push(x + w / 2 + 0.25, y, z + zz); positions.push(x - w / 2 - 0.25, y, z + zz) }
      }
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); return geometry
  }, [])
  const uniforms = useMemo(() => ({ center: { value: new THREE.Vector3() }, phase: { value: 0 } }), [])
  useFrame(() => { uniforms.center.value.set(...drone.position); uniforms.phase.value = time })
  useEffect(() => () => points.dispose(), [points])
  const airborne = drone.position[1] > 8
  return <group visible={airborne}>
    <points geometry={points}><shaderMaterial transparent depthWrite={false} blending={THREE.AdditiveBlending} uniforms={uniforms} vertexShader="uniform vec3 center; uniform float phase; varying float alpha; void main(){ float r=distance(position.xz,center.xz); float sweep=0.65+0.35*sin(position.y*0.45-phase*1.2); alpha=(1.0-smoothstep(40.0,66.0,r))*sweep; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=clamp(720.0/-mv.z,1.6,6.0); }" fragmentShader="varying float alpha; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5||alpha<0.02)discard; gl_FragColor=vec4(1.0,0.39,0.12,alpha*0.86); }" /></points>
    <group position={[drone.position[0], 0.45, drone.position[2]]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[63.8, 65.2, 160]} /><meshBasicMaterial color="#cfa47f" transparent opacity={0.42} depthWrite={false} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[9, 9.5, 64]} /><meshBasicMaterial color="#ee9d5f" transparent opacity={0.8} depthWrite={false} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[64, 128]} /><meshBasicMaterial color="#d18d58" transparent opacity={0.045} depthWrite={false} /></mesh>
      <mesh position={[0, (drone.position[1] - 2) / 2, 0]}><cylinderGeometry args={[0.18, 64, Math.max(1, drone.position[1] - 2), 72, 1, true]} /><meshBasicMaterial color="#d89c74" side={THREE.DoubleSide} transparent opacity={0.018} depthWrite={false} /></mesh>
      {Array.from({ length: 48 }, (_, i) => { const a = i / 48 * Math.PI * 2, outer = i % 4 ? 69 : 71.5; return <Line key={i} points={[[Math.sin(a) * 66, 0, Math.cos(a) * 66], [Math.sin(a) * outer, 0, Math.cos(a) * outer]]} color="#c2b9a5" lineWidth={0.8} transparent opacity={0.42} /> })}
    </group>
  </group>
}
function Route({ drone, time, onWaypoint }: { drone: Drone; time: number; onWaypoint: (index: number) => void }) {
  const manual = drone.mission === 'Manual'
  const completed = drone.path.slice(0, Math.max(1, drone.segment)); completed.push(drone.position)
  const remaining = [drone.position, ...drone.path.slice(Math.max(1, drone.segment))]
  const next = nextWaypointIndex(drone)
  return <group name="scene-overlays">
    <ScanField drone={drone} time={time} />
    {!manual && completed.length > 1 && <Line points={completed} color="#8aaf91" lineWidth={1} transparent opacity={0.4} />}
    {!manual && remaining.length > 1 && <Line points={remaining} color="#cbb99a" lineWidth={1} dashed dashSize={1.6} gapSize={2.8} transparent opacity={0.5} />}
    <Line points={[drone.position, [drone.position[0], 0.5, drone.position[2]]]} color="#eab17a" lineWidth={1.2} dashed dashSize={0.8} gapSize={1.8} transparent opacity={0.8} />
    {!manual && drone.mission !== 'Returning' && drone.waypoints.slice(0, -1).map((w, i) => ((i === 4 && next < 4) || (i === 0 && next >= 4)) ? null : <group key={w.id} position={w.position}>
      <mesh onClick={event => { event.stopPropagation(); onWaypoint(i) }}><sphereGeometry args={[1.1, 18, 14]} /><meshBasicMaterial color={i < next ? '#93c69d' : '#e7b889'} /></mesh>
      <mesh onClick={event => { event.stopPropagation(); onWaypoint(i) }}><sphereGeometry args={[5.5, 8, 8]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} /></mesh>
    </group>)}
  </group>
}
function ViewController({ view, action, selected, shot, time, zoom, onManual }: { view: '3D' | '2D'; action: ViewAction; selected: Drone; shot: CameraShot; time: number; zoom: number; onManual: () => void }) {
  const controls = useRef<OrbitControlsImpl>(null)
  const automatic = useRef(true)
  const { camera, scene, size } = useThree()
  useEffect(() => { automatic.current = true }, [action.nonce, shot, view, camera, zoom])
  useFrame((_, dt) => {
    if (!automatic.current || !controls.current) return
    const p = scene.getObjectByName(`aircraft-${selected.id}`)?.position ?? toVector(selected.position)
    const target = new THREE.Vector3(), destination = new THREE.Vector3()
    if (view === '2D') {
      target.set(...CAMPUS_TARGET); destination.set(CAMPUS_TARGET[0], 320, CAMPUS_TARGET[2] + 0.01)
      if (camera instanceof THREE.OrthographicCamera) { camera.zoom = THREE.MathUtils.lerp(camera.zoom, size.height / 300 / zoom, 0.09); camera.updateProjectionMatrix() }
    } else if (shot === 'overview') {
      target.set(CAMPUS_TARGET[0], 2, CAMPUS_TARGET[2]); destination.set(target.x + 150 * zoom, 2 + 176 * zoom, target.z + 240 * zoom)
    } else if (shot === 'onboard') {
      const forward = new THREE.Vector3(Math.sin(selected.heading * Math.PI / 180), 0, -Math.cos(selected.heading * Math.PI / 180))
      destination.copy(p).addScaledVector(forward, 3).add(new THREE.Vector3(0, -0.5, 0)); target.copy(destination).addScaledVector(forward, 170).add(new THREE.Vector3(0, -62, 0))
    } else if (shot === 'chase') {
      const forward = new THREE.Vector3(Math.sin(selected.heading * Math.PI / 180), 0, -Math.cos(selected.heading * Math.PI / 180))
      destination.copy(p).addScaledVector(forward, -60 * zoom).add(new THREE.Vector3(20 * zoom, 34 * zoom, 0)); target.copy(p).addScaledVector(forward, 20).add(new THREE.Vector3(0, -8, 0))
    } else {
      const angle = -2.35 + (time - 28) * 0.007
      destination.copy(p).add(new THREE.Vector3(Math.sin(angle) * 150 * zoom, 100 * zoom, Math.cos(angle) * 150 * zoom)); target.copy(p).add(new THREE.Vector3(0, -40, 0))
    }
    const easing = 1 - Math.exp(-Math.min(dt, 0.08) * (shot === 'onboard' ? 3.2 : 2.1))
    if (camera instanceof THREE.PerspectiveCamera) { camera.fov = THREE.MathUtils.lerp(camera.fov, shot === 'onboard' ? 72 : shot === 'chase' ? 50 : 45, easing); camera.updateProjectionMatrix() }
    camera.position.lerp(destination, easing); controls.current.target.lerp(target, easing); controls.current.update()
    const element = document.querySelector<HTMLElement>('[data-testid="mission-scene"]')
    if (element) { element.dataset.cameraPosition = camera.position.toArray().map(v => v.toFixed(2)).join(','); element.dataset.cameraTarget = controls.current.target.toArray().map(v => v.toFixed(2)).join(',') }
  })
  return <OrbitControls ref={controls} makeDefault target={[CAMPUS_TARGET[0], 0, CAMPUS_TARGET[2]]} enableDamping dampingFactor={0.1} minDistance={0.2} maxDistance={640} maxPolarAngle={Math.PI / 2.015} enableRotate={view === '3D'} minZoom={1.2} maxZoom={14} onStart={() => { automatic.current = false; onManual() }} />
}
const thermalStops = [{ t: 16, c: '#142342' }, { t: 25, c: '#246cb0' }, { t: 34, c: '#51d0b6' }, { t: 43, c: '#f8d56a' }, { t: 58, c: '#ef543d' }]
function temperatureColor(t: number) {
  const i = Math.min(thermalStops.length - 2, Math.max(0, thermalStops.findIndex(s => s.t >= t) - 1))
  return new THREE.Color(thermalStops[i].c).lerp(new THREE.Color(thermalStops[i + 1].c), THREE.MathUtils.clamp((t - thermalStops[i].t) / (thermalStops[i + 1].t - thermalStops[i].t), 0, 1))
}
function OnboardCamera({ drone, mode, paused }: { drone: Drone; mode: CameraMode; paused: boolean }) {
  const { gl, scene } = useThree()
  const resources = useMemo(() => ({ camera: new THREE.PerspectiveCamera(72, 320 / 176, 0.2, 1000), target: new THREE.WebGLRenderTarget(320, 176), pixels: new Uint8Array(320 * 176 * 4), image: new ImageData(320, 176), materials: new Map<number, THREE.MeshBasicMaterial>(), frames: new Map<string, { image: ImageData; mode: CameraMode; position: string; heading: string }>() }), [])
  const nightCurve = useMemo(() => Uint8Array.from({ length: 256 }, (_, value) => {
    const s = value / 255, linear = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
    const enhanced = 1 - Math.exp(-linear * 3.2)
    return Math.round(255 * (enhanced <= 0.0031308 ? enhanced * 12.92 : 1.055 * Math.pow(enhanced, 1 / 2.4) - 0.055))
  }), [])
  const lastTime = useRef(-1), lastMode = useRef(''), lastDrone = useRef('')
  useEffect(() => {
    resources.target.texture.colorSpace = THREE.SRGBColorSpace
    return () => { resources.target.dispose(); resources.materials.forEach(m => m.dispose()) }
  }, [resources])
  useFrame(({ clock }) => {
    const canvas = document.getElementById('onboard-camera') as HTMLCanvasElement | null
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    if (drone.connection === 'Offline') {
      if (lastDrone.current !== drone.id) {
        const cached = resources.frames.get(drone.id)
        if (cached) {
          context.putImageData(cached.image, 0, 0)
          canvas.dataset.mode = cached.mode; canvas.dataset.position = cached.position; canvas.dataset.heading = cached.heading
        } else {
          context.clearRect(0, 0, 320, 176)
          delete canvas.dataset.mode; delete canvas.dataset.position; delete canvas.dataset.heading
        }
        canvas.dataset.drone = drone.id; lastDrone.current = drone.id
      }
      return
    }
    const changed = lastMode.current !== mode || lastDrone.current !== drone.id
    if (!changed && (paused || clock.elapsedTime - lastTime.current < 0.125)) return
    const root = scene.getObjectByName(`aircraft-${drone.id}`)
    const p = root?.position ?? toVector(drone.position), heading = drone.heading * Math.PI / 180
    const forward = new THREE.Vector3(Math.sin(heading), 0, -Math.cos(heading))
    resources.camera.position.copy(p).addScaledVector(forward, 3).add(new THREE.Vector3(0, -0.5, 0))
    resources.camera.lookAt(resources.camera.position.clone().addScaledVector(forward, 170).add(new THREE.Vector3(0, -62, 0)))
    const oldTarget = gl.getRenderTarget(), exposure = gl.toneMappingExposure, background = scene.background, fog = scene.fog
    const overlays = scene.getObjectByName('scene-overlays'), grid = scene.getObjectByName('scene-grid')
    const rootVisible = root?.visible ?? true
    const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = []
    if (overlays) overlays.visible = false
    if (grid) grid.visible = false
    if (root) root.visible = false
    try {
      if (mode === 'Night') { gl.toneMappingExposure = 2.5; scene.background = new THREE.Color('#4c6774') }
      if (mode === 'Thermal') {
        scene.background = new THREE.Color('#111d38'); scene.fog = null
        scene.traverse(object => {
          if (!(object instanceof THREE.Mesh) || (!Array.isArray(object.material) && object.material.opacity === 0)) return
          const t = object.userData.temperature ?? 22
          if (!resources.materials.has(t)) resources.materials.set(t, new THREE.MeshBasicMaterial({ color: temperatureColor(t), side: THREE.DoubleSide, toneMapped: false }))
          swapped.push([object, object.material]); object.material = resources.materials.get(t)!
        })
      }
      gl.setRenderTarget(resources.target); gl.clear(); gl.render(scene, resources.camera)
      gl.readRenderTargetPixels(resources.target, 0, 0, 320, 176, resources.pixels)
      for (let y = 0; y < 176; y++) resources.image.data.set(resources.pixels.subarray(y * 1280, (y + 1) * 1280), (175 - y) * 1280)
      if (mode === 'Night') for (let i = 0; i < resources.image.data.length; i += 4) {
        resources.image.data[i] = nightCurve[resources.image.data[i]]
        resources.image.data[i + 1] = nightCurve[resources.image.data[i + 1]]
        resources.image.data[i + 2] = nightCurve[resources.image.data[i + 2]]
      }
      context.putImageData(resources.image, 0, 0)
      resources.frames.set(drone.id, { image: new ImageData(new Uint8ClampedArray(resources.image.data), 320, 176), mode, position: drone.position.map(n => n.toFixed(2)).join(','), heading: drone.heading.toFixed(1) })
      canvas.dataset.frame = String(Number(canvas.dataset.frame ?? 0) + 1)
      canvas.dataset.drone = drone.id; canvas.dataset.mode = mode
      canvas.dataset.position = drone.position.map(n => n.toFixed(2)).join(',')
      canvas.dataset.heading = drone.heading.toFixed(1)
      lastTime.current = clock.elapsedTime; lastMode.current = mode; lastDrone.current = drone.id
    } finally {
      swapped.forEach(([mesh, material]) => { mesh.material = material })
      gl.setRenderTarget(oldTarget); gl.toneMappingExposure = exposure; scene.background = background; scene.fog = fog
      if (overlays) overlays.visible = true
      if (grid) grid.visible = true
      if (root) root.visible = rootVisible
    }
  })
  return null
}
function ProjectLabels({ snapshot, view, pois }: { snapshot: Snapshot; view: '3D' | '2D'; pois: CampusPlace[] }) {
  const point = useMemo(() => new THREE.Vector3(), [])
  useFrame(({ camera, scene, size }) => {
    const occupied: { left: number; right: number; top: number; bottom: number }[] = []
    const place = (id: string, position: Vec3 | THREE.Vector3, height: number, dx = 0, dy = 0, margin = 7) => {
      const element = document.querySelector<HTMLElement>(`[data-scene-label="${id}"]`)
      if (!element) return
      if (Array.isArray(position)) point.set(...position); else point.copy(position)
      point.y += height; point.project(camera)
      const px = (point.x + 1) * size.width / 2 + dx, py = (1 - point.y) * size.height / 2 + dy
      const box = { left: px - element.offsetWidth / 2, right: px + element.offsetWidth / 2, top: py - element.offsetHeight, bottom: py }
      const hidden = point.z < -1 || point.z > 1 || box.left < 10 || box.right > size.width - 10 || box.top < 96 || py > size.height - 108 || occupied.some(other => box.left < other.right + margin && box.right > other.left - margin && box.top < other.bottom + margin && box.bottom > other.top - margin)
      element.style.visibility = hidden ? 'hidden' : 'visible'
      element.style.transform = `translate3d(${px}px,${py}px,0) translate(-50%,-100%)`
      if (!hidden) occupied.push(box)
    }
    const selected = snapshot.drones.find(d => d.id === snapshot.selectedId)!
    place(selected.id, scene.getObjectByName(`aircraft-${selected.id}`)?.position ?? selected.position, 11)
    snapshot.drones.filter(d => d.id !== selected.id).forEach(d => place(d.id, scene.getObjectByName(`aircraft-${d.id}`)?.position ?? d.position, 6.5))
    if (!selected.manual) selected.waypoints.forEach((w, i) => place(`waypoint-${i}`, w.position, 5))
    pois.forEach(p => place(`poi-${p.id}`, [p.x, 0, p.z], p.placeType === 'building' ? buildingHeight(p) + 3.5 : 1.5, p.labelDx ?? 0, p.labelDy ?? 0, 4))
  })
  return null
}
function Contents({ snapshot, view, action, shot, zoom, onManual, mode, onWaypoint, pois }: { snapshot: Snapshot; view: '3D' | '2D'; action: ViewAction; shot: CameraShot; zoom: number; onManual: () => void; mode: CameraMode; onWaypoint: (index: number) => void; pois: CampusPlace[] }) {
  const selected = snapshot.drones.find(d => d.id === snapshot.selectedId)!
  return <>
    <color attach="background" args={['#0e1b21']} /><fog attach="fog" args={['#0e1b21', 240, 780]} />
    {view === '3D' ? <PerspectiveCamera makeDefault position={[148, 178, 185]} fov={45} near={0.2} far={1200} /> : <OrthographicCamera makeDefault position={[CAMPUS_TARGET[0], 320, CAMPUS_TARGET[2] + 0.01]} zoom={3} near={0.3} far={1200} />}
    <ambientLight intensity={0.42} color="#9bb3b6" />
    <hemisphereLight args={['#a9bdc4', '#1d2925', 0.8]} />
    <directionalLight position={[-120, 220, 110]} intensity={2.3} color="#dad4bb" castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-200} shadow-camera-right={200} shadow-camera-top={200} shadow-camera-bottom={-200} shadow-camera-near={1} shadow-camera-far={520} shadow-bias={-0.0006} shadow-normalBias={0.25} />
    <directionalLight position={[160, 120, -150]} intensity={0.8} color="#8baebe" />
    <Environment resolution={128} frames={1}>
      <Lightformer form="rect" intensity={2} color="#bcced1" position={[0, 60, -55]} rotation={[Math.PI / 2, 0, 0]} scale={[120, 80, 1]} />
      <Lightformer form="rect" intensity={1.8} color="#d6b897" position={[-55, 20, 15]} rotation={[0, Math.PI / 2, 0]} scale={[48, 50, 1]} />
    </Environment>
    <World />
    {snapshot.drones.map(drone => <Aircraft key={drone.id} drone={drone} selected={drone.id === selected.id} paused={snapshot.paused} onboard={drone.id === selected.id && shot === 'onboard' && view === '3D'} />)}
    <Route drone={selected} time={snapshot.time} onWaypoint={onWaypoint} />
    <ViewController view={view} action={action} selected={selected} shot={shot} time={snapshot.time} zoom={zoom} onManual={onManual} />
    <OnboardCamera drone={selected} mode={mode} paused={snapshot.paused} />
    <ProjectLabels snapshot={snapshot} view={view} pois={pois} />
  </>
}
export function MissionScene({ snapshot, cameraMode, shot, onShot, mapView, onWaypoint }: { snapshot: Snapshot; cameraMode: CameraMode; shot: CameraShot; onShot: (shot: CameraShot) => void; mapView: boolean; onWaypoint: (index: number) => void }) {
  const [view, setView] = useState<'3D' | '2D'>(mapView ? '2D' : '3D')
  const [manual, setManual] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [action, setAction] = useState<ViewAction>({ kind: 'reset', nonce: 0 })
  const [ready, setReady] = useState(false)
  const [webgl] = useState(() => { try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false } })
  const drone = snapshot.drones.find(d => d.id === snapshot.selectedId)!
  const pois = view === '2D' ? PLACES_2D : PLACES_3D
  useEffect(() => { setView(mapView ? '2D' : '3D') }, [mapView])
  useEffect(() => { setManual(false); setZoom(1) }, [shot])
  const act = (kind: ViewAction['kind']) => { setAction(a => ({ kind, nonce: a.nonce + 1 })); setManual(false); setZoom(1); onShot(kind === 'fit' ? 'overview' : kind === 'follow' ? 'chase' : 'orbit') }
  return <section className="mission-scene" aria-label="校园数字孪生场景" data-testid="mission-scene" data-view={view} data-shot={shot} data-selected={drone.id} data-ready={ready}>
    <div className="scene-title"><span className="eyebrow"><span className="tiny-dot" /> 枣庄学院 · 市中校区</span><h1>{drone.task}</h1><p>{drone.connection === 'Offline' ? '最后已知遥测' : drone.manual ? '人工驾驶中' : '自主巡检任务'}<span> / </span>{drone.id}</p></div>
    <div className="view-switch"><button className={view === '3D' ? 'active' : ''} onClick={() => setView('3D')} aria-pressed={view === '3D'}><Box size={14} />三维</button><button className={view === '2D' ? 'active' : ''} onClick={() => setView('2D')} aria-pressed={view === '2D'}><Layers3 size={14} />二维</button></div>
    <div className="scene-tools"><button onClick={() => { setZoom(z => Math.max(0.4, z * 0.82)); setManual(false) }} title="放大视角" aria-label="放大视角"><Plus size={20} /></button><button onClick={() => { setZoom(z => Math.min(2.2, z / 0.82)); setManual(false) }} title="缩小视角" aria-label="缩小视角"><Minus size={20} /></button><button onClick={() => act('fit')} title="适配校园" aria-label="适配校园"><Expand size={18} /></button><button className={!manual && shot === 'chase' ? 'active' : ''} onClick={() => act('follow')} title="跟随所选" aria-label="跟随所选"><LocateFixed size={18} /></button><button onClick={() => act('reset')} title="重置视角" aria-label="重置视角"><RotateCcw size={18} /></button></div>
    <div className="scene-renderer">{webgl ? <SceneBoundary><Suspense fallback={<div className="scene-loading">正在初始化数字孪生场景…</div>}><Canvas shadows dpr={[1, 1.5]} gl={{ antialias: true, powerPreference: 'high-performance' }} onCreated={({ gl }) => { gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1; setReady(true) }}><Contents snapshot={snapshot} view={view} action={action} shot={shot} zoom={zoom} onManual={() => setManual(true)} mode={cameraMode} onWaypoint={onWaypoint} pois={pois} /></Canvas></Suspense></SceneBoundary> : <div className="scene-fallback"><VideoOff /><h3>WebGL 不可用</h3><p>请启用硬件加速以浏览校园数字孪生场景，机队与任务控制仍可使用。</p></div>}</div>
    <div className="scene-vignette" />
    {webgl && <div className="scene-label-layer">
      {snapshot.drones.map(d => <button key={d.id} data-scene-label={d.id} aria-label={`在场景中选择 ${d.id}`} className={`projected-label ${d.id === drone.id ? 'aircraft-label' : 'small-aircraft-label'} ${d.connection === 'Offline' ? 'last-known muted' : ''}`} onClick={() => engine.select(d.id)}>{d.id === drone.id && <span className="label-dot" />}{d.id}{d.id === drone.id && <span>{d.connection === 'Offline' ? '最后已知' : d.manual ? `人工 · ${FLIGHT_ZH[d.flight]}` : FLIGHT_ZH[d.flight]}</span>}</button>)}
      {!drone.manual && drone.mission !== 'Returning' && drone.waypoints.slice(0, -1).map((w, i) => ((i === 4 && nextWaypointIndex(drone) < 4) || (i === 0 && nextWaypointIndex(drone) >= 4)) ? null : <button key={w.id} data-scene-label={`waypoint-${i}`} aria-label={`查看航点 ${w.id}`} className={`projected-label waypoint-label ${i === nextWaypointIndex(drone) ? 'is-next' : ''}`} onClick={() => onWaypoint(i)}>{w.id}</button>)}
      {pois.map(p => <span key={p.id} data-scene-label={`poi-${p.id}`} className={`projected-label poi-label ${p.source === 'satellite' ? 'is-completion' : ''} ${p.placeType === 'area' ? 'is-area' : ''}`}>{placeLabel(p)}</span>)}
    </div>}
    <div className="scene-view-caption"><Radio size={12} /><span>{manual ? '自由视角' : view === '2D' ? '正交校园图' : SHOT_ZH[shot]}</span><span className="view-caption-line" /><span>模拟三维</span></div>
    <div className="compass"><span>北</span><Navigation size={20} strokeWidth={1.2} /></div>
  </section>
}
