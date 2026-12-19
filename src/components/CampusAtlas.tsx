import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Compass, LocateFixed, Minus, Plus, RotateCcw, Search } from 'lucide-react'
import {
  CATEGORY_COLORS, CAMPUS_AREAS, CAMPUS_BOUNDS, CAMPUS_BUILDINGS, CAMPUS_PATHS, CAMPUS_PLACES, CAMPUS_ROADS,
  COMPLETION_NOTE, COMPLETION_ZONE, LAKE_BLOB, SOURCE_LABEL, ZONES, completionList, placeLabel, placeSizeClass,
  type CampusPlace, type PlaceCategory, type Vec2,
} from '../campus/data'
import { buildingParts, smoothClosedPath } from '../campus/shapes'
import { FLIGHT_ZH } from '../i18n'
import { engine } from '../simulation/engine'
import type { Snapshot } from '../simulation/types'
import './campus-views.css'

const VIEW = { x: -138, y: -196, w: 280, h: 340 }
const CENTER: [number, number] = [2, -26]
const CATEGORIES: PlaceCategory[] = ['教学科研', '行政文化', '生活服务', '体育运动', '景观地标', '校门']
const PRIORITY_LABELS = new Set(['zonghe', 'nanmen', 'ligong', 'xiaoshi', 'esperanto', 'library', 'mozi', 'shiyan-combo', 'coalu', 'bldg-4', 'innovation', 'primary-ed', 'tiyuguan', 'track-main', 'lake', 'canteen-west', 'dorm-n1'])
const COMPLETION = completionList()

type Tf = { k: number; x: number; y: number }
function clampTf(t: Tf): Tf {
  const k = Math.min(7, Math.max(1, t.k))
  return { k, x: Math.min(-138 + 200 * k, Math.max(142 - 204 * k, t.x)), y: Math.min(-196 + 260 * k, Math.max(144 - 208 * k, t.y)) }
}
const round1 = (value: number) => Math.round(value * 10) / 10

function AreaShape({ area, selected }: { area: Extract<CampusPlace, { placeType: 'area' }>; selected: boolean }) {
  const { x, z, w, d } = area
  const stroke = selected ? '#fbe9c8' : undefined
  const sw = selected ? 0.8 : 0.5
  if (area.kind === 'park') {
    return <>
      <rect x={x - w / 2} y={z - d / 2} width={w} height={d} rx={Math.min(w, d) * 0.22} fill={area.id === 'lake-park' ? '#1b3f36' : '#1f4339'} stroke={stroke ?? '#2d5c4c'} strokeWidth={sw} />
      {area.id === 'garden-axis' && <>
        <rect x={-3} y={-68.5} width={6} height={27} rx={1} fill="#4f4c3f" opacity={0.85} />
        <circle cx={0} cy={-55} r={4.1} fill="#6c6553" />
        <circle cx={0} cy={-55} r={2.6} fill="#2c5a47" />
      </>}
    </>
  }
  if (area.kind === 'plaza') {
    return <>
      <rect x={x - w / 2} y={z - d / 2} width={w} height={d} rx={1.8} fill="#3a3d36" stroke={stroke ?? '#5c6052'} strokeWidth={sw} />
      <rect x={-2.6} y={29} width={5.2} height={28} fill="#6c6450" />
      {[37, 44, 51, 57].map(zz => <rect key={zz} x={-2.2} y={zz} width={4.4} height={0.5} fill="#cab992" opacity={0.8} />)}
      {[-11.5, 11.5].flatMap(sx => [34, 52].map(zz => <rect key={`${sx}-${zz}`} x={sx - 3.2} y={zz - 2.1} width={6.4} height={4.2} rx={0.7} fill="#2e5a44" stroke="#4c4a3d" strokeWidth={0.5} />))}
      <circle cx={0} cy={35} r={2.6} fill="#6c6553" />
      <circle cx={0} cy={35} r={1.8} fill="#2c5a47" />
    </>
  }
  if (area.kind === 'reserve') {
    return <rect x={x - w / 2} y={z - d / 2} width={w} height={d} rx={1} fill="url(#atlas-reserve)" stroke={stroke ?? '#4e6d6a'} strokeWidth={sw} strokeDasharray="2.4 1.6" />
  }
  if (area.kind === 'track') {
    const radius = w / 2
    const iw = w * 0.46, id = Math.max(iw, d - w * 0.6)
    return <>
      <rect x={x - w / 2} y={z - d / 2} width={w} height={d} rx={radius} fill="#b2573f" stroke={stroke ?? '#dd9175'} strokeWidth={selected ? 0.8 : 0.55} />
      <rect x={x - w / 2 + 1.7} y={z - d / 2 + 1.7} width={w - 3.4} height={d - 3.4} rx={radius - 1.7} fill="none" stroke="#f4dccb" strokeOpacity={0.32} strokeWidth={0.3} />
      <rect x={x - w / 2 + 3.4} y={z - d / 2 + 3.4} width={w - 6.8} height={d - 6.8} rx={radius - 3.4} fill="none" stroke="#f4dccb" strokeOpacity={0.26} strokeWidth={0.3} />
      <rect x={x - iw / 2} y={z - id / 2} width={iw} height={id} rx={iw / 2} fill="#2d5a45" />
      <line x1={x} y1={z - id / 2} x2={x} y2={z + id / 2} stroke="#e8e2d2" strokeOpacity={0.4} strokeWidth={0.28} />
      <circle cx={x} cy={z} r={2.1} fill="none" stroke="#e8e2d2" strokeOpacity={0.4} strokeWidth={0.28} />
    </>
  }
  if (area.kind === 'courts') {
    const rows = area.rows ?? 1, cols = area.cols ?? 1
    const cw = w / cols, cd = d / rows
    return <>
      <rect x={x - w / 2} y={z - d / 2} width={w} height={d} rx={0.6} fill="#2f6474" stroke={stroke ?? '#6aa6b1'} strokeWidth={sw} />
      {Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
        const cx = x - w / 2 + c * cw, cz = z - d / 2 + r * cd
        return <g key={`${r}-${c}`} fill="none" stroke="#dcebe8" strokeOpacity={0.42} strokeWidth={0.22}>
          <rect x={cx + 0.6} y={cz + 0.6} width={cw - 1.2} height={cd - 1.2} />
          <line x1={cx + 0.6} y1={cz + cd / 2} x2={cx + cw - 0.6} y2={cz + cd / 2} />
        </g>
      }))}
    </>
  }
  return null
}

function AtlasCard({ place, completionMode, onClose, onFocus }: { place: CampusPlace | null; completionMode: boolean; onClose: () => void; onFocus: (place: CampusPlace) => void }) {
  if (!place) {
    if (completionMode) {
      return <aside className="atlas-card glass-panel" aria-label="DWG 缺角补全清单">
        <div className="atlas-card-head"><div><span className="eyebrow">DWG 补全 · COMPLETION</span><h2>{COMPLETION_NOTE.title}</h2></div></div>
        <p className="atlas-card-lead">{COMPLETION_NOTE.summary}</p>
        <ol className="atlas-completion-list">{COMPLETION.map(p => <li key={p.id}><button type="button" onClick={() => onFocus(p)}><span>{p.completion}</span><strong>{p.name}</strong><small>{p.placeType === 'building' ? `${p.floors}F 建筑` : '生态景观'}</small></button></li>)}</ol>
        <p className="atlas-warn">{COMPLETION_NOTE.method[3]}</p>
      </aside>
    }
    return <aside className="atlas-card glass-panel" aria-label="校园地图概览">
      <div className="atlas-card-head"><div><span className="eyebrow">CAMPUS ATLAS · 示意地图</span><h2>枣庄学院 · 市中校区</h2></div></div>
      <p className="atlas-card-lead">地图以 2016.06 版 DWG 校园总平面图为底图换算绘制（x 向东、z 向南），共标注 {CAMPUS_BUILDINGS.length} 栋建筑与 {CAMPUS_AREAS.length} 处室外场地。</p>
      <div className="atlas-card-section"><h3>DWG 右下角缺失补全</h3><p>{COMPLETION_NOTE.summary}</p></div>
      <ol className="atlas-completion-list">{COMPLETION.map(p => <li key={p.id}><button type="button" onClick={() => onFocus(p)}><span>{p.completion}</span><strong>{p.name}</strong><small>{p.placeType === 'building' ? `${p.floors}F 建筑` : '生态景观'}</small></button></li>)}</ol>
      <p className="atlas-warn">{COMPLETION_NOTE.method[3]}</p>
      <p className="atlas-tip">点击地图或左侧列表中的任意地点查看详情；拖拽平移，滚轮缩放。</p>
    </aside>
  }
  const isBuilding = place.placeType === 'building'
  return <aside className="atlas-card glass-panel" aria-label={`${place.name} 详情`} data-testid="atlas-detail">
    <div className="atlas-card-head">
      <div><span className="eyebrow">{isBuilding ? '建筑' : '室外场地'} · {place.zone}</span><h2>{place.name}</h2></div>
      <button type="button" className="atlas-card-close" aria-label="取消选择" onClick={onClose}>×</button>
    </div>
    <div className="atlas-tags">
      <span className="atlas-tag"><i style={{ background: CATEGORY_COLORS[place.category] }} aria-hidden="true" />{place.category}</span>
      {place.completion && <span className="atlas-tag is-completion">DWG 缺角补全 {place.completion}</span>}
      {place.source !== 'dwg' && !place.completion && <span className="atlas-tag is-completion">缺角补全</span>}
    </div>
    <p className="atlas-card-lead">{place.desc}</p>
    <dl className="atlas-facts">
      <div><dt>层数 / 高度</dt><dd>{placeSizeClass(place)}</dd></div>
      <div><dt>占地轮廓</dt><dd>约 {Math.round(place.w * place.d)} ㎡（示意）</dd></div>
      <div><dt>所在分区</dt><dd>{place.zone}</dd></div>
      <div><dt>资料依据</dt><dd>{SOURCE_LABEL[place.source]}</dd></div>
    </dl>
    {place.tags && <div className="atlas-chips">{place.tags.map(tag => <span key={tag}>{tag}</span>)}</div>}
    {place.source === 'satellite' && <p className="atlas-warn">该对象位于 DWG 右下角（东区南部）缺失区域，依据卫星标注图、2D/3D 校园地图与公开资料补绘，位置与形态为示意性还原，不作为测绘成果或工程依据。</p>}
    <button type="button" className="atlas-focus" onClick={() => onFocus(place)}><LocateFixed size={14} aria-hidden="true" />在地图上居中查看</button>
  </aside>
}

export function CampusAtlas({ snapshot, onBack }: { snapshot: Snapshot; onBack: () => void }) {
  const [tf, setTf] = useState<Tf>({ k: 1, x: 0, y: 0 })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<PlaceCategory | 'all'>('all')
  const [onlyCompletion, setOnlyCompletion] = useState(false)
  const [showCompletion, setShowCompletion] = useState(true)
  const [showDrones, setShowDrones] = useState(true)
  const [dragging, setDragging] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<{ id: number; cx: number; cy: number; x: number; y: number } | null>(null)
  const moved = useRef(false)

  const toRoot = (clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current
    const ctm = svg?.getScreenCTM()
    if (!svg || !ctm) return null
    const pt = svg.createSVGPoint(); pt.x = clientX; pt.y = clientY
    const p = pt.matrixTransform(ctm.inverse())
    return [p.x, p.y]
  }
  const zoomAt = (factor: number, rx = CENTER[0], ry = CENTER[1]) => setTf(prev => {
    const k = Math.min(7, Math.max(1, prev.k * factor))
    const ratio = k / prev.k
    return clampTf({ k, x: rx - (rx - prev.x) * ratio, y: ry - (ry - prev.y) * ratio })
  })
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const handler = (event: WheelEvent) => {
      event.preventDefault()
      const root = toRoot(event.clientX, event.clientY)
      zoomAt(event.deltaY > 0 ? 1 / 1.16 : 1.16, root?.[0], root?.[1])
    }
    svg.addEventListener('wheel', handler, { passive: false })
    return () => svg.removeEventListener('wheel', handler)
  }, [])

  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return
    if ((event.target as Element).closest('[data-place], [data-drone]')) return
    drag.current = { id: event.pointerId, cx: event.clientX, cy: event.clientY, x: tf.x, y: tf.y }
    moved.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const current = drag.current
    const ctm = svgRef.current?.getScreenCTM()
    if (!current || current.id !== event.pointerId || !ctm) return
    const dx = event.clientX - current.cx, dy = event.clientY - current.cy
    if (Math.abs(dx) + Math.abs(dy) > 2) moved.current = true
    setTf(prev => clampTf({ k: prev.k, x: current.x + dx / ctm.a, y: current.y + dy / ctm.d }))
  }
  const endDrag = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const focusPlace = (place: CampusPlace) => {
    setSelectedId(place.id)
    setTf(prev => { const k = Math.max(prev.k, 2.3); return clampTf({ k, x: CENTER[0] - place.x * k, y: CENTER[1] - place.z * k }) })
  }
  const resetView = () => { setTf({ k: 1, x: 0, y: 0 }) }

  const selectedPlace = CAMPUS_PLACES.find(p => p.id === selectedId) ?? null
  const selectedZone = selectedPlace ? ZONES.find(z => z.name === selectedPlace.zone) : undefined
  const q = query.trim().toLowerCase()
  const listed = useMemo(() => CAMPUS_PLACES.filter(p => {
    if (onlyCompletion && p.source !== 'satellite') return false
    if (category !== 'all' && p.category !== category) return false
    if (q && !`${p.name} ${p.short ?? ''} ${p.zone} ${p.category} ${p.tags?.join(' ') ?? ''} ${p.desc}`.toLowerCase().includes(q)) return false
    return true
  }), [onlyCompletion, category, q])
  const k = tf.k
  const labelPlaces = CAMPUS_PLACES.filter(p => p.id === selectedId || ('label' in p && p.label) && (k >= 1.45 || PRIORITY_LABELS.has(p.id)))
  const scaleMeters = k >= 5 ? 5 : k >= 2.2 ? 10 : 20
  const scaleLen = scaleMeters * k
  const completionRect = { x: COMPLETION_ZONE.x - COMPLETION_ZONE.w / 2, y: COMPLETION_ZONE.z - COMPLETION_ZONE.d / 2 }

  return <section className="campus-view atlas-view" data-testid="campus-atlas" aria-label="校园地图">
    <header className="cv-head">
      <div className="cv-head-title">
        <span className="eyebrow">CAMPUS ATLAS · ZZU 市中校区</span>
        <h1>校园地图</h1>
        <p>以 2016.06 版 DWG 校园总平面图为底图换算；右下角（东区南部）缺失区域依据卫星标注图等资料补全，补全对象以琥珀色标识。</p>
      </div>
      <div className="cv-head-actions">
        <span className="cv-legend"><i className="dot dwg" aria-hidden="true" />DWG 底图</span>
        <span className="cv-legend"><i className="dot add" aria-hidden="true" />缺角补全</span>
        <span className="cv-legend"><i className="dot drone" aria-hidden="true" />实时模拟航空器</span>
        <button type="button" className="cv-back" onClick={onBack}>返回任务台</button>
      </div>
    </header>
    <div className="atlas-layout">
      <aside className="atlas-side glass-panel" aria-label="地点列表与筛选">
        <label className="atlas-search"><Search size={14} aria-hidden="true" /><span className="p-sr-only">搜索校园地点</span><input type="search" value={query} placeholder="搜索建筑、场地或组团…" aria-label="搜索校园地点" onChange={event => setQuery(event.target.value)} data-testid="atlas-search" /></label>
        <div className="atlas-filters" role="group" aria-label="按类别筛选">
          <button type="button" className={category === 'all' && !onlyCompletion ? 'active' : ''} aria-pressed={category === 'all' && !onlyCompletion} onClick={() => { setCategory('all'); setOnlyCompletion(false) }}>全部</button>
          {CATEGORIES.map(item => <button type="button" key={item} className={category === item ? 'active' : ''} aria-pressed={category === item} onClick={() => { setCategory(category === item ? 'all' : item); setOnlyCompletion(false) }}><i style={{ background: CATEGORY_COLORS[item] }} aria-hidden="true" />{item}</button>)}
        </div>
        <button type="button" className={`atlas-completion-toggle${onlyCompletion ? ' active' : ''}`} aria-pressed={onlyCompletion} onClick={() => { setOnlyCompletion(value => !value); setCategory('all'); setSelectedId(null) }} data-testid="atlas-completion-filter">
          <span>DWG 缺角补全清单</span><strong>{COMPLETION.length} 项</strong>
        </button>
        <div className="atlas-list-head"><span>共 {listed.length} 处</span><span>点击定位并查看详情</span></div>
        <ul className="atlas-list" data-testid="atlas-list">
          {listed.length === 0 ? <li className="atlas-empty">未找到匹配的地点，请尝试其他关键词或类别。</li> : listed.map(p => <li key={p.id}>
            <button type="button" className={`atlas-item${selectedId === p.id ? ' active' : ''}`} aria-pressed={selectedId === p.id} onClick={() => focusPlace(p)}>
              <i style={{ background: p.source === 'satellite' ? '#e0a76c' : CATEGORY_COLORS[p.category] }} aria-hidden="true" />
              <span className="atlas-item-text"><strong>{p.name}</strong><small>{p.placeType === 'building' ? `${p.floors}F 建筑` : '室外场地'} · {p.zone}</small></span>
              {p.completion && <em>{p.completion}</em>}
            </button>
          </li>)}
        </ul>
      </aside>
      <div className="atlas-stage glass-panel">
        <div className="atlas-toolbar" role="toolbar" aria-label="地图工具">
          <button type="button" onClick={() => zoomAt(1.3)} title="放大" aria-label="放大地图"><Plus size={16} /></button>
          <button type="button" onClick={() => zoomAt(1 / 1.3)} title="缩小" aria-label="缩小地图"><Minus size={16} /></button>
          <button type="button" onClick={resetView} title="适配全校区" aria-label="适配全校区"><RotateCcw size={15} /></button>
          <span className="atlas-toolbar-sep" aria-hidden="true" />
          <button type="button" className={`atlas-toggle${showCompletion ? ' active' : ''}`} aria-pressed={showCompletion} onClick={() => setShowCompletion(value => !value)}>补全范围</button>
          <button type="button" className={`atlas-toggle${showDrones ? ' active' : ''}`} aria-pressed={showDrones} onClick={() => setShowDrones(value => !value)}>航空器</button>
        </div>
        <div className="atlas-compass" aria-hidden="true"><span>北</span><Compass size={20} strokeWidth={1.3} /></div>
        <svg ref={svgRef} className={`atlas-map${dragging ? ' is-dragging' : ''}`} viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} role="img" aria-label="枣庄学院市中校区校园示意地图，可拖拽平移、滚轮缩放" data-testid="atlas-svg"
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}
          onClick={event => { if ((event.target as Element).closest('[data-place], [data-drone]')) return; if (moved.current) { moved.current = false; return } setSelectedId(null) }}>
          <defs>
            <radialGradient id="atlas-bg" cx="50%" cy="44%" r="78%"><stop offset="0" stopColor="#13282e" /><stop offset="1" stopColor="#091418" /></radialGradient>
            <pattern id="atlas-reserve" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><rect width="4" height="4" fill="#233a3c" /><line x1="0" y1="0" x2="0" y2="4" stroke="#436160" strokeWidth="0.7" /></pattern>
            <pattern id="atlas-completion" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-32)"><rect width="5" height="5" fill="#e0a76c" fillOpacity="0.07" /><line x1="0" y1="0" x2="0" y2="5" stroke="#e0a76c" strokeOpacity="0.26" strokeWidth="0.55" /></pattern>
          </defs>
          <rect x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h} fill="url(#atlas-bg)" />
          <g transform={`translate(${tf.x} ${tf.y}) scale(${tf.k})`}>
            <rect x={-134} y={-193} width={268} height={284} rx={10} fill="#0e1d21" stroke="#223f46" strokeWidth={0.8} />
            <text x={-128} y={82} fontSize={4.2} fill="#4d6c70" pointerEvents="none">北安路 · 校园南侧</text>
            <rect x={CAMPUS_BOUNDS.x} y={CAMPUS_BOUNDS.z} width={CAMPUS_BOUNDS.w} height={CAMPUS_BOUNDS.d} rx={5} fill="#14282b" stroke="#2f4f50" strokeWidth={0.9} />
            {selectedZone && <rect x={selectedZone.x - selectedZone.w / 2} y={selectedZone.z - selectedZone.d / 2} width={selectedZone.w} height={selectedZone.d} rx={2.5} fill="none" stroke="#86bcb8" strokeOpacity={0.55} strokeWidth={0.5 / k} strokeDasharray={`${2.2 / k} ${1.8 / k}`} pointerEvents="none" />}
            {CAMPUS_AREAS.filter(a => a.kind !== 'lake').map(a => <g key={a.id} data-place={a.id} className={`atlas-place${selectedId === a.id ? ' is-selected' : ''}`} onClick={() => setSelectedId(a.id)}>
              <title>{a.name}（{a.category}）</title>
              <AreaShape area={{ placeType: 'area', ...a }} selected={selectedId === a.id} />
            </g>)}
            <g data-place="lake" className={`atlas-place${selectedId === 'lake' ? ' is-selected' : ''}`} onClick={() => setSelectedId('lake')}>
              <title>诗泉湖（DWG 缺角补全 C-07）</title>
              <path d={smoothClosedPath(LAKE_BLOB, 0.22)} fill="#2f93a6" stroke={selectedId === 'lake' ? '#fbe9c8' : '#6fc9d6'} strokeWidth={selectedId === 'lake' ? 0.8 : 0.65} />
              <path d={smoothClosedPath(LAKE_BLOB.map(([lx, lz]) => [89 + (lx - 89) * 0.68, -12 + (lz + 12) * 0.68] as Vec2), 0.22)} fill="#3fa6b7" opacity={0.72} />
              <circle cx={88.3} cy={-11.2} r={2.1} fill="#3c6a52" stroke="#7f9070" strokeWidth={0.4} />
              <circle cx={88.3} cy={-11.2} r={0.85} fill="#e0a76c" />
              <path d="M90.6 -9.3 Q92.6 -10.6 94.6 -11.9" fill="none" stroke="#c3a984" strokeWidth={0.8} strokeLinecap="round" strokeDasharray="1.1 0.6" />
            </g>
            {CAMPUS_ROADS.map(road => <g key={road.id} pointerEvents="none">
              {road.main && <polyline points={road.points.map(p => p.join(',')).join(' ')} fill="none" stroke="#3a5155" strokeOpacity={0.7} strokeWidth={road.width + 2.4} strokeLinecap="round" strokeLinejoin="round" />}
              <polyline points={road.points.map(p => p.join(',')).join(' ')} fill="none" stroke="#33494d" strokeWidth={road.width + 1.6} strokeLinecap="round" strokeLinejoin="round" />
              <polyline points={road.points.map(p => p.join(',')).join(' ')} fill="none" stroke="#25383b" strokeWidth={road.width} strokeLinecap="round" strokeLinejoin="round" />
              {road.id !== 'axis' && <polyline points={road.points.map(p => p.join(',')).join(' ')} fill="none" stroke="#c8b88f" strokeOpacity={0.5} strokeWidth={0.32} strokeDasharray="2 2.2" strokeLinecap="round" />}
            </g>)}
            <line x1={0} y1={63} x2={0} y2={24} stroke="#c8b88f" strokeOpacity={0.6} strokeWidth={0.45} strokeDasharray="2 1.4" pointerEvents="none" />
            {CAMPUS_PATHS.map((path, index) => <polyline key={index} points={path.map(p => p.join(',')).join(' ')} fill="none" stroke="#67634f" strokeWidth={1.05} strokeLinecap="round" strokeLinejoin="round" opacity={0.92} pointerEvents="none" />)}
            {CAMPUS_BUILDINGS.map(b => {
              const parts = buildingParts(b)
              const completion = b.source === 'satellite'
              const fill = completion ? '#bf9d6f' : CATEGORY_COLORS[b.category]
              const selected = selectedId === b.id
              return <g key={b.id} data-place={b.id} className={`atlas-place${completion ? ' is-completion' : ''}${selected ? ' is-selected' : ''}`} onClick={() => setSelectedId(b.id)}>
                <title>{b.name}{completion ? `（DWG 缺角补全 ${b.completion ?? ''}）` : ''}</title>
                {completion && <rect x={b.x - b.w / 2 - 1.3} y={b.z - b.d / 2 - 1.3} width={b.w + 2.6} height={b.d + 2.6} rx={1} fill="#e0a76c" fillOpacity={0.07} stroke="#e0a76c" strokeOpacity={0.32} strokeWidth={0.9} strokeDasharray="1.6 1.4" pointerEvents="none" />}
                {parts.map((part, index) => part.round
                  ? <circle key={index} cx={part.x} cy={part.z} r={part.r} fill={fill} stroke={selected ? '#fbe9c8' : completion ? '#f4c486' : '#0d1a1e'} strokeWidth={selected ? 0.75 : 0.4} />
                  : <rect key={index} x={part.x - part.w / 2} y={part.z - part.d / 2} width={part.w} height={part.d} fill={fill} stroke={selected ? '#fbe9c8' : completion ? '#f4c486' : '#0d1a1e'} strokeWidth={selected ? 0.75 : 0.4} />)}
              </g>
            })}
            {showCompletion && <g className="atlas-completion-zone" transform={`translate(${completionRect.x} ${completionRect.y})`} pointerEvents="none">
              <rect width={COMPLETION_ZONE.w} height={COMPLETION_ZONE.d} rx={3.5} fill="url(#atlas-completion)" stroke="#e0a76c" strokeOpacity={0.85} strokeWidth={0.6 / Math.sqrt(k)} strokeDasharray={`${2.6 / Math.sqrt(k)} ${1.9 / Math.sqrt(k)}`} />
              <text x={4.2 / Math.sqrt(k)} y={6.6 / Math.sqrt(k)} fontSize={3.9 / Math.sqrt(k)} fill="#f1c894" fontWeight={600} letterSpacing={0.25 / Math.sqrt(k)}>DWG 缺角区域</text>
              <text x={4.2 / Math.sqrt(k)} y={11.8 / Math.sqrt(k)} fontSize={3.15 / Math.sqrt(k)} fill="#e6c69c" letterSpacing={0.15 / Math.sqrt(k)}>依据卫星影像等资料补全</text>
            </g>}
            {labelPlaces.map(p => {
              const completion = p.source === 'satellite'
              const selected = p.id === selectedId
              return <text key={p.id} className="atlas-label" x={p.x + (p.labelDx ?? 0)} y={p.z + (p.labelDy ?? 0)} fontSize={(selected ? 4.9 : 4.15) / Math.sqrt(k)} textAnchor="middle" dominantBaseline="middle" fill={selected ? '#fff3dd' : completion ? '#f4c78f' : '#d9e5df'} stroke="#0a171b" strokeWidth={2.3 / Math.sqrt(k)} paintOrder="stroke" pointerEvents="none">{placeLabel(p)}</text>
            })}
            {showDrones && snapshot.drones.map(drone => {
              const [px, , pz] = drone.position
              const offline = drone.connection === 'Offline'
              const selected = drone.id === snapshot.selectedId
              return <g key={drone.id} data-drone={drone.id} className={`atlas-drone${selected ? ' is-selected' : ''}${offline ? ' is-offline' : ''}`} transform={`translate(${px} ${pz}) rotate(${drone.heading}) scale(${1 / Math.sqrt(k)})`} onClick={event => { event.stopPropagation(); engine.select(drone.id) }}>
                <title>{drone.id} · {drone.name} · {offline ? '链路中断（最后已知位置）' : FLIGHT_ZH[drone.flight]}</title>
                {selected && <circle r={7.5} fill="none" stroke="#f0b67f" strokeWidth={0.7} strokeDasharray="1.8 1.5" />}
                <path d="M0 -4.8 L3.4 3.8 L0 1.9 L-3.4 3.8 Z" fill={offline ? '#8fa39c' : '#8fe3e8'} stroke="#0b1b1f" strokeWidth={0.55} />
              </g>
            })}
          </g>
          <g className="atlas-scale" transform="translate(-130 132)" pointerEvents="none">
            <rect x={-4} y={-7.5} width={scaleLen + 32} height={15} rx={3} fill="#0a171b" fillOpacity={0.78} stroke="#3d5a5c" strokeWidth={0.35} />
            <path d={`M0 3.4 v-3.2 h${round1(scaleLen)} v3.2`} fill="none" stroke="#cfe0d8" strokeWidth={0.5} />
            <text x={scaleLen + 3.4} y={1.3} fontSize={4} fill="#cfe0d8" dominantBaseline="middle">{scaleMeters} m</text>
          </g>
        </svg>
        <div className="atlas-hint">拖拽平移 · 滚轮缩放 · 点击地点查看详情</div>
      </div>
      <AtlasCard place={selectedPlace} completionMode={onlyCompletion} onClose={() => setSelectedId(null)} onFocus={focusPlace} />
    </div>
  </section>
}
