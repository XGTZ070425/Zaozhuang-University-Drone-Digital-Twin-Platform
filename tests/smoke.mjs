// 本地冒烟验证：无头浏览器驱动 http://127.0.0.1:4412 ，检查界面、交互与响应式并输出截图。
// 环境变量：SMOKE_URL（被测地址）、SMOKE_OUT（截图输出目录，默认 tests/screenshots）、SMOKE_CHANNEL（Playwright 通道，Windows 默认 msedge；留空则使用已安装的 Chromium）。
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const BASE = process.env.SMOKE_URL ?? 'http://127.0.0.1:4412/'
const OUT = process.env.SMOKE_OUT ? resolve(process.env.SMOKE_OUT) : resolve(process.cwd(), 'tests/screenshots')
mkdirSync(OUT, { recursive: true })

const report = { ok: true, checks: [], errors: [], warnings: [] }
const check = (name, pass, detail = '') => {
  report.checks.push({ name, pass: !!pass, detail })
  if (!pass) report.ok = false
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`)
}
const sleep = ms => new Promise(r => setTimeout(r, ms))

const channel = process.env.SMOKE_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined)
const browser = await chromium.launch({
  ...(channel ? { channel } : {}),
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-gpu'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.setDefaultTimeout(60000)
await page.addInitScript(() => {
  Object.defineProperty(document, 'hidden', { get: () => false, configurable: true })
  Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true })
})
const consoleErrors = []
const consoleWarns = []
page.on('console', msg => {
  if (msg.type() === 'error') consoleErrors.push(msg.text())
  if (msg.type() === 'warning') consoleWarns.push(msg.text())
})
page.on('pageerror', err => consoleErrors.push('pageerror: ' + err.message))

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
await page.waitForSelector('[data-testid="mission-scene"]', { state: 'attached', timeout: 90000 })
const ready = await page.waitForFunction(() => document.querySelector('[data-testid="mission-scene"]')?.getAttribute('data-ready') === 'true', null, { timeout: 90000 }).then(() => true).catch(() => false)
check('three scene ready (data-ready=true)', ready)
await sleep(2500)
// 无头软件渲染首次编译着色器可能阻塞主线程 >2s，触发引擎的“页面长时间卡顿自动暂停”；真实点击“继续演示”验证可恢复
const pausedAtStart = await page.locator('.paused-banner').count()
if (pausedAtStart) {
  await page.locator('.paused-banner button').click()
  await page.waitForFunction(() => window.__AERON__?.paused === false, null, { timeout: 5000 }).catch(() => {})
}
check('simulation is running', await page.evaluate(() => window.__AERON__?.paused === false), pausedAtStart ? 'auto-paused after load, resumed via banner button' : '')
const ensureRunning = async () => {
  if (await page.locator('.paused-banner').count()) {
    await page.locator('.paused-banner button').click().catch(() => {})
    await page.waitForFunction(() => window.__AERON__?.paused === false, null, { timeout: 5000 }).catch(() => {})
  }
}
const visiblePoiTexts = () => page.evaluate(() => [...document.querySelectorAll('.poi-label')].filter(el => getComputedStyle(el).visibility === 'visible').map(el => el.textContent))
const waitVisiblePois = n => page.waitForFunction(count => [...document.querySelectorAll('.poi-label')].filter(el => getComputedStyle(el).visibility === 'visible').length >= count, n, { timeout: 25000 }).then(() => true).catch(() => false)
const measureDeck = () => page.evaluate(() => {
  const h = s => { const el = document.querySelector(s); return el ? Math.round(el.getBoundingClientRect().height) : 0 }
  return { center: h('.center-stack'), flightDeck: h('.flight-deck'), pilot: h('.pilot-deck'), waypoint: h('.waypoint-track'), vh: window.innerHeight }
})

// 飞行控制：悬停 / 继续（AX-01 默认在飞；演示任务约 40 s 完成，必须最先检查）
await ensureRunning()
const selectedId = await page.evaluate(() => window.__AERON__?.selectedId)
check('default selected AX-01', selectedId === 'AX-01', String(selectedId))
const holdBtn = page.locator('[data-testid="command-hold"]')
if (await holdBtn.isEnabled().catch(() => false)) {
  await holdBtn.click()
  await page.waitForFunction(() => window.__AERON__.drones.find(d => d.id === 'AX-01').flight === 'Holding', null, { timeout: 6000 }).catch(() => {})
  const flightAfterHold = await page.evaluate(() => window.__AERON__.drones.find(d => d.id === 'AX-01').flight)
  check('hold command puts AX-01 into Holding', flightAfterHold === 'Holding', flightAfterHold)
  const resumeBtn = page.locator('[data-testid="command-resume"]')
  await sleep(400)
  if (await resumeBtn.isEnabled()) {
    await resumeBtn.click()
    await page.waitForFunction(() => window.__AERON__.drones.find(d => d.id === 'AX-01').flight === 'Flying', null, { timeout: 6000 }).catch(() => {})
    const flightAfterResume = await page.evaluate(() => window.__AERON__.drones.find(d => d.id === 'AX-01').flight)
    check('resume command returns AX-01 to Flying', flightAfterResume === 'Flying', flightAfterResume)
  } else check('resume enabled after hold', false)
} else check('hold enabled on flying AX-01', false, 'AX-01 mission finished before hold check')

// ── 首页 / 任务台 ─────────────────────────────────────────────
check('document title', (await page.title()).includes('枣庄学院'), await page.title())
check('lang zh-CN', (await page.getAttribute('html', 'lang')) === 'zh-CN')
const brandText = (await page.locator('.brand').innerText()).replace(/\s+/g, ' ')
check('brand text', brandText.includes('枣庄学院') && brandText.includes('市中校区'), brandText)
const navTexts = await page.locator('.primary-nav button').allInnerTexts()
check('primary nav items', navTexts.join('/') === '任务台/校园地图/校情档案/机队/设置', navTexts.join('/'))
const fleetRows = await page.locator('[data-testid^="fleet-AX-"]').count()
check('fleet has 5 rows', fleetRows === 5, String(fleetRows))
const sceneLabels = await page.locator('.scene-label-layer .projected-label').count()
const poiLabels = await page.locator('.scene-label-layer .poi-label').count()
check('3D scene labels present', sceneLabels > 5, `total ${sceneLabels}, poi ${poiLabels}`)
const visiblePois = await waitVisiblePois(5) ? await visiblePoiTexts() : []
check('3D poi labels visible', visiblePois.length >= 5, visiblePois.join('、'))
await page.screenshot({ path: resolve(OUT, 'home-3d-1440.png') })

// 底部飞行控制台：紧凑高度 + 可收起为标题栏
const autoDeck = await measureDeck()
check('auto console stays compact at 1440', autoDeck.center > 0 && autoDeck.center <= 350 && autoDeck.center / autoDeck.vh <= 0.39, `center-stack ${autoDeck.center}px / ${autoDeck.vh}px (${Math.round(autoDeck.center / autoDeck.vh * 100)}%), deck ${autoDeck.flightDeck}px, pilot ${autoDeck.pilot}px, waypoint ${autoDeck.waypoint}px`)
const deckToggle = page.locator('[data-testid="deck-toggle"]')
check('flight deck toggle starts expanded', (await deckToggle.getAttribute('aria-expanded')) === 'true' && (await deckToggle.getAttribute('aria-controls')) === 'flight-deck-body' && (await page.locator('#flight-deck-body').isVisible()))
await deckToggle.click()
await sleep(350)
const collapsedDeck = await measureDeck()
const bodyHidden = !(await page.locator('#flight-deck-body').isVisible())
check('deck toggle collapses flight deck to title bar', (await deckToggle.getAttribute('aria-expanded')) === 'false' && (await page.locator('.flight-deck.is-collapsed').count()) === 1 && bodyHidden && collapsedDeck.center < autoDeck.center - 60, `aria-expanded=${await deckToggle.getAttribute('aria-expanded')}, bodyHidden=${bodyHidden}, center-stack ${autoDeck.center} → ${collapsedDeck.center}px, deck ${autoDeck.flightDeck} → ${collapsedDeck.flightDeck}px`)
await page.screenshot({ path: resolve(OUT, 'home-deck-collapsed-1440.png') })
await deckToggle.click()
await sleep(350)
check('deck toggle expands flight deck again', (await deckToggle.getAttribute('aria-expanded')) === 'true' && (await page.locator('.flight-deck.is-collapsed').count()) === 0 && (await page.locator('#flight-deck-body').isVisible()))

// 二维视图
await page.locator('.view-switch button', { hasText: '二维' }).click()
await sleep(1800)
check('2D view active', (await page.getAttribute('[data-testid="mission-scene"]', 'data-view')) === '2D')
const pois2dReady = await waitVisiblePois(10)
const visiblePois2d = await visiblePoiTexts()
check('2D poi labels visible', pois2dReady && visiblePois2d.length >= 10, `visible ${visiblePois2d.length}: ${visiblePois2d.slice(0, 12).join('、')}`)
await page.screenshot({ path: resolve(OUT, 'home-2d-1440.png') })
await page.locator('.view-switch button', { hasText: '三维' }).click()
await sleep(1500)

// 机载视角 & 成像模式
await page.locator('[aria-label="相机视角：机载"]').click()
await sleep(1200)
check('onboard shot active', (await page.getAttribute('[data-testid="mission-scene"]', 'data-shot')) === 'onboard')
await page.locator('[data-testid="camera-thermal"]').click()
await sleep(600)
check('thermal camera mode pressed', (await page.getAttribute('[data-testid="camera-thermal"]', 'aria-pressed')) === 'true')
const thermalLegend = await page.locator('.p-thermal-legend').count()
check('thermal legend rendered', thermalLegend === 1)
await page.locator('[data-testid="camera-rgb"]').click()
await sleep(400)
await page.screenshot({ path: resolve(OUT, 'home-onboard-1440.png') })
await page.locator('[aria-label="相机视角：校园全景"]').click()
await sleep(800)

// 机队选择 + 场景切换 + 低电量注入 (AX-02 待命)
const droneState = id => page.evaluate(i => { const d = window.__AERON__?.drones.find(x => x.id === i); return d ? { mission: d.mission, flight: d.flight, manual: d.manual, result: d.result, heading: d.heading, position: [...d.position], home: [...d.home], speed: d.speed, battery: d.battery, connection: d.connection } : null }, id)
await page.locator('[data-testid="fleet-AX-02"]').click()
await sleep(500)
check('select AX-02', (await page.evaluate(() => window.__AERON__.selectedId)) === 'AX-02')

// ── 人工驾驶（在 AX-02 低电量注入之前执行：接管需电量 ≥ 28%）──────────
await ensureRunning()
const beforeManual = await droneState('AX-02')
await sleep(250)
check('pilot toggle available for grounded idle AX-02', (await page.locator('[data-testid="pilot-toggle"]').isEnabled()) && beforeManual.mission === 'Idle', `${beforeManual.mission}/${beforeManual.flight} battery=${beforeManual.battery}`)
await page.locator('[data-testid="pilot-toggle"]').click()
await page.waitForFunction(() => { const d = window.__AERON__.drones.find(x => x.id === 'AX-02'); return d?.mission === 'Manual' }, null, { timeout: 6000 }).catch(() => {})
const engaged = await droneState('AX-02')
check('manual control engages on AX-02', engaged.mission === 'Manual' && engaged.manual === true, `${engaged.mission}/${engaged.flight}`)
check('pilot deck switches to active controls', (await page.getAttribute('[data-testid="pilot-deck"]', 'data-manual')) === 'true')
await sleep(250)
check('flight deck auto-collapses during manual control', (await page.locator('.flight-deck.is-collapsed').count()) === 1 && (await deckToggle.getAttribute('aria-expanded')) === 'false' && !(await page.locator('#flight-deck-body').isVisible()))
const climbed = await page.waitForFunction(() => { const d = window.__AERON__.drones.find(x => x.id === 'AX-02'); return d?.mission === 'Manual' && d.flight !== 'Taking Off' && d.position[1] >= 36 }, null, { timeout: 15000 }).then(() => true).catch(() => false)
const hover = await droneState('AX-02')
check('manual takeoff auto-climbs to 38 m and hovers', climbed && Math.abs(hover.position[1] - 38) < 0.6 && hover.speed < 0.2, `altitude ${hover.position[1].toFixed(2)} m, flight ${hover.flight}, speed ${hover.speed.toFixed(2)} m/s`)
await sleep(250)

// 键盘 W 前进（机头朝北，z 减小）
await page.keyboard.down('w')
await sleep(1200)
await page.keyboard.up('w')
await sleep(600)
const moved = await droneState('AX-02')
const forwardDelta = moved.position[2] - hover.position[2]
check('keyboard W flies the drone forward', forwardDelta < -6, `Δz ${forwardDelta.toFixed(2)} m, Δx ${(moved.position[0] - hover.position[0]).toFixed(2)} m`)

// 方向键 ArrowRight 右转（航向增大，自北向东）
await page.keyboard.down('ArrowRight')
await sleep(550)
await page.keyboard.up('ArrowRight')
await sleep(450)
const turned = await droneState('AX-02')
check('keyboard ArrowRight yaws the drone right', turned.heading > moved.heading + 15, `heading ${moved.heading.toFixed(1)}° → ${turned.heading.toFixed(1)}°`)

// 屏幕按键按住“上升”
const upKey = page.locator('[data-testid="pilot-up"]')
await upKey.hover()
await page.mouse.down()
await sleep(220)
const upPressed = await upKey.getAttribute('aria-pressed')
await sleep(480)
await page.mouse.up()
await sleep(650)
const raised = await droneState('AX-02')
const climbDelta = raised.position[1] - turned.position[1]
check('on-screen hold key is pressed and climbs', upPressed === 'true' && climbDelta > 1.2, `pressed=${upPressed}, altitude ${turned.position[1].toFixed(2)} → ${raised.position[1].toFixed(2)} m`)
check('on-screen key releases back to unpressed', (await upKey.getAttribute('aria-pressed')) === 'false')
const manualDeck = await measureDeck()
const pilotOverflow = await page.evaluate(() => { const el = document.querySelector('.pilot-deck'); return el ? { sw: el.scrollWidth, cw: el.clientWidth } : null })
check('manual console stays compact at 1440', manualDeck.center > 0 && manualDeck.center <= 300 && manualDeck.center / manualDeck.vh <= 0.34, `center-stack ${manualDeck.center}px / ${manualDeck.vh}px (${Math.round(manualDeck.center / manualDeck.vh * 100)}%), deck ${manualDeck.flightDeck}px, pilot ${manualDeck.pilot}px`)
check('pilot deck has no horizontal overflow', !!pilotOverflow && pilotOverflow.sw <= pilotOverflow.cw + 1, JSON.stringify(pilotOverflow))
await page.screenshot({ path: resolve(OUT, 'home-pilot-1440.png') })

// 返航：弹窗确认后退出人工驾驶，沿安全走廊自动返航并降落
await page.locator('[data-testid="pilot-return"]').click()
await page.locator('[data-testid="pilot-return-dialog"]').waitFor({ state: 'visible', timeout: 5000 }).catch(() => {})
check('return confirmation dialog opens', (await page.locator('[data-testid="pilot-return-dialog"]').count()) === 1)
await sleep(300)
await page.screenshot({ path: resolve(OUT, 'home-pilot-return-1440.png') })
await page.locator('[data-testid="pilot-return-confirm"]').click()
await sleep(700)
const returning = await droneState('AX-02')
check('confirming return hands over to autonomous safe return', returning.mission === 'Returning' && returning.manual === false && (await page.locator('[data-testid="pilot-return-dialog"]').count()) === 0, `${returning.mission}/${returning.flight} manual=${returning.manual}`)
const returnStart = Date.now()
let returned = null
while (Date.now() - returnStart < 150000) {
  await ensureRunning()
  const d = await droneState('AX-02')
  if (d.mission === 'Completed' && d.result === 'Returned Early') { returned = d; break }
  await sleep(500)
}
const homeDistance = returned ? Math.hypot(returned.position[0] - returned.home[0], returned.position[2] - returned.home[2]) : NaN
check('manual flight ends with Returned Early at the launch pad', !!returned && returned.flight === 'Grounded' && Math.abs(returned.position[1] - 1) < 0.01 && homeDistance < 0.5, returned ? `mission ${returned.mission}/${returned.result}, flight ${returned.flight}, alt ${returned.position[1].toFixed(2)} m, home Δ ${homeDistance.toFixed(2)} m, in ${((Date.now() - returnStart) / 1000).toFixed(1)} s` : 'timed out waiting for return')
check('pilot deck returns to idle after landing', (await page.getAttribute('[data-testid="pilot-deck"]', 'data-manual')) === 'false' && (await page.locator('[data-testid="pilot-toggle"]').isEnabled()))
check('flight deck restores expanded after manual flight', (await deckToggle.getAttribute('aria-expanded')) === 'true' && (await page.locator('.flight-deck.is-collapsed').count()) === 0 && (await page.locator('#flight-deck-body').isVisible()))

const demoDetails = page.locator('.p-demo')
if (!(await demoDetails.getAttribute('open'))) await demoDetails.locator('summary').click()
await sleep(300)
await ensureRunning()
await page.locator('[data-testid="scenario-battery"]').click()
await page.waitForFunction(() => { const d = window.__AERON__.drones.find(x => x.id === 'AX-02'); return !!d && d.battery <= 20 }, null, { timeout: 6000 }).catch(() => {})
await sleep(500)
const ax02 = await page.evaluate(() => { const d = window.__AERON__.drones.find(x => x.id === 'AX-02'); return { battery: d.battery, alerts: d.alerts.map(a => a.text) } })
check('battery scenario injection on AX-02', ax02.battery <= 20 && ax02.alerts.length > 0, JSON.stringify(ax02))
const alarmText = await page.locator('.p-alarms').innerText().catch(() => '')
check('alarm localized in Chinese', alarmText.includes('电量偏低'), alarmText.replace(/\s+/g, ' ').slice(0, 80))
await page.screenshot({ path: resolve(OUT, 'home-alarm-1440.png') })

// ── 校园地图 ────────────────────────────────────────────────
await page.locator('.primary-nav button', { hasText: '校园地图' }).click()
await page.waitForSelector('[data-testid="campus-atlas"]', { timeout: 8000 })
await sleep(800)
const places = await page.locator('[data-testid="atlas-svg"] [data-place]').count()
check('atlas renders places', places >= 60, `places=${places}`)
const atlasListCount = await page.locator('[data-testid="atlas-list"] .atlas-item').count()
check('atlas list count matches places', atlasListCount === places || Math.abs(atlasListCount - places) <= 1, `list=${atlasListCount}`)
const zoneText = await page.locator('.atlas-completion-zone').textContent().catch(() => '')
check('completion zone label rendered', zoneText.includes('DWG 缺角'), zoneText)
const completionHits = await page.locator('[data-testid="atlas-svg"] .atlas-place.is-completion, [data-testid="atlas-svg"] [data-place="lake"]').count()
check('completion places styled on svg', completionHits >= 7, String(completionHits))
const droneMarkers = await page.locator('[data-testid="atlas-svg"] [data-drone]').count()
check('drone markers on map', droneMarkers === 5, String(droneMarkers))
await page.screenshot({ path: resolve(OUT, 'atlas-1440.png') })

// 筛选：补全清单
await page.locator('[data-testid="atlas-completion-filter"]').click()
await sleep(300)
const onlyCompletion = await page.locator('[data-testid="atlas-list"] .atlas-item').count()
check('completion filter shows 8 satellite places (7 + lake park)', onlyCompletion === 8, String(onlyCompletion))
const cardTitle = await page.locator('.atlas-card h2').innerText()
check('completion card shows DWG note title', cardTitle.includes('DWG'), cardTitle)
await page.screenshot({ path: resolve(OUT, 'atlas-completion-1440.png') })

// 选择列表项：墨子楼 → 详情
await page.locator('[data-testid="atlas-list"] .atlas-item', { hasText: '墨子楼' }).first().click()
await sleep(500)
const detailTitle = await page.locator('[data-testid="atlas-detail"] h2').innerText()
check('selecting 墨子楼 shows detail card', detailTitle.includes('墨子楼'), detailTitle)
const detailText = await page.locator('[data-testid="atlas-detail"]').innerText()
check('detail card mentions C-01 & 缺角补全', detailText.includes('C-01') && detailText.includes('缺角补全'))
await page.screenshot({ path: resolve(OUT, 'atlas-detail-1440.png') })

// 放大 / 平移变换（toolbar）
const tfBefore = await page.evaluate(() => document.querySelector('[data-testid="atlas-svg"] > g').getAttribute('transform'))
await page.locator('[aria-label="放大地图"]').click()
await sleep(250)
const tfZoom = await page.evaluate(() => document.querySelector('[data-testid="atlas-svg"] > g').getAttribute('transform'))
check('zoom button changes transform', tfBefore !== tfZoom, `${tfBefore} → ${tfZoom}`)
const stageBox = await page.locator('.atlas-stage').boundingBox()
if (stageBox) {
  await page.mouse.move(stageBox.x + stageBox.width * 0.55, stageBox.y + stageBox.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(stageBox.x + stageBox.width * 0.55 + 80, stageBox.y + stageBox.height * 0.5 + 40, { steps: 6 })
  await page.mouse.up()
  await sleep(200)
  const tfPan = await page.evaluate(() => document.querySelector('[data-testid="atlas-svg"] > g').getAttribute('transform'))
  check('drag pans map transform', tfPan !== tfZoom, `${tfZoom} → ${tfPan}`)
  await page.mouse.move(stageBox.x + stageBox.width * 0.5, stageBox.y + stageBox.height * 0.5)
  await page.mouse.wheel(0, -400)
  await sleep(250)
  const tfWheel = await page.evaluate(() => document.querySelector('[data-testid="atlas-svg"] > g').getAttribute('transform'))
  check('wheel zooms map transform', tfWheel !== tfPan, `${tfPan} → ${tfWheel}`)
}
await page.locator('[aria-label="适配全校区"]').click()
await sleep(250)
check('reset view restores transform', (await page.evaluate(() => document.querySelector('[data-testid="atlas-svg"] > g').getAttribute('transform'))).includes('scale(1)'))

// 搜索与类别
await page.locator('[data-testid="atlas-completion-filter"]').click()
await sleep(200)
await page.locator('[data-testid="atlas-search"]').fill('图书')
await sleep(350)
const searchNames = await page.locator('[data-testid="atlas-list"] .atlas-item strong').allInnerTexts()
check('search 图书 finds 图书馆', searchNames.some(n => n.includes('图书馆')), searchNames.join('、'))
await page.locator('[data-testid="atlas-search"]').fill('')
await sleep(200)
const catBtns = page.locator('.atlas-filters button')
await catBtns.filter({ hasText: '体育运动' }).click()
await sleep(300)
const sportsOnly = await page.locator('[data-testid="atlas-list"] .atlas-item').count()
check('category filter 体育运动 narrows list', sportsOnly > 0 && sportsOnly < 20, String(sportsOnly))

// 点击地图上的建筑（校史馆）→ 详情 + 分区高亮
await catBtns.filter({ hasText: '全部' }).click()
await sleep(300)
await page.locator('[data-testid="atlas-svg"] [data-place="zonghe"]').click()
await sleep(400)
check('clicking 综合楼 on map opens detail', (await page.locator('[data-testid="atlas-detail"] h2').innerText()).includes('综合楼'))

// ── 校情档案 ────────────────────────────────────────────────
await page.locator('.primary-nav button', { hasText: '校情档案' }).click()
await page.waitForSelector('[data-testid="campus-profile"]', { timeout: 8000 })
await sleep(600)
const factCards = await page.locator('.profile-fact').count()
check('profile fact cards', factCards === 12, String(factCards))
const completionRows = await page.locator('.completion-table tbody tr').count()
check('completion table 7 rows', completionRows === 7, String(completionRows))
const profileText = await page.locator('[data-testid="campus-profile"]').innerText()
check('profile contains official facts', ['1027 亩', '2912 亩', '70 个本科专业', '3.2 万余人', '506 万余册', '兼爱、尚贤、博物、戴行', '世界语博物馆', 'DWG 右下角缺失补全说明'].every(k => profileText.includes(k)))
check('profile has source links', (await page.locator('.profile-sources a').count()) >= 3)
await page.screenshot({ path: resolve(OUT, 'profile-top-1440.png') })
await page.locator('#completion').scrollIntoViewIfNeeded()
await sleep(400)
await page.screenshot({ path: resolve(OUT, 'profile-completion-1440.png') })

// 档案 → 地图 返回按钮
await page.locator('.profile-hero-actions .profile-primary').click()
await page.waitForSelector('[data-testid="campus-atlas"]', { timeout: 5000 })
check('profile opens atlas', true)
await page.locator('.cv-back').click()
await sleep(600)
check('atlas back returns to mission', (await page.locator('[data-testid="mission-scene"]').count()) === 1)

// ── 设置对话框 ──────────────────────────────────────────────
await page.locator('[aria-label="模拟说明与设置"]').click()
await sleep(400)
const dialogText = await page.locator('.info-dialog').innerText()
check('settings dialog in Chinese', dialogText.includes('你的视角，同一个校园') && dialogText.includes('返回运营台'))
await page.keyboard.press('Escape')
await sleep(300)
check('settings dialog closes on Escape', (await page.locator('.info-dialog').count()) === 0)

// 页面级溢出检查（桌面）
const overflowDesktop = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
check('no horizontal overflow desktop', overflowDesktop.sw <= overflowDesktop.cw + 1, JSON.stringify(overflowDesktop))

// ── 平板 1024 ───────────────────────────────────────────────
await page.setViewportSize({ width: 1024, height: 768 })
await sleep(700)
const tabletDeck = await measureDeck()
check('auto console stays compact at 1024', tabletDeck.center > 0 && tabletDeck.center <= 410 && tabletDeck.center / tabletDeck.vh <= 0.56, `center-stack ${tabletDeck.center}px / ${tabletDeck.vh}px (${Math.round(tabletDeck.center / tabletDeck.vh * 100)}%), deck ${tabletDeck.flightDeck}px, pilot ${tabletDeck.pilot}px`)
await page.screenshot({ path: resolve(OUT, 'home-1024.png') })
const overflowTablet = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
check('no horizontal overflow 1024', overflowTablet.sw <= overflowTablet.cw + 1, JSON.stringify(overflowTablet))

// ── 移动端 390 ──────────────────────────────────────────────
await page.setViewportSize({ width: 390, height: 844 })
await sleep(900)
check('mobile nav visible', await page.locator('.mobile-nav').isVisible())
const mobileNavItems = await page.locator('.mobile-nav button').allInnerTexts()
check('mobile nav items', mobileNavItems.join('/') === '机队/数字孪生/详情/地图/档案', mobileNavItems.join('/'))
await page.screenshot({ path: resolve(OUT, 'home-mobile-390.png') })
const overflowMobile = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }))
check('no horizontal overflow mobile home', overflowMobile.sw <= overflowMobile.cw + 1, JSON.stringify(overflowMobile))
// brand 是否溢出 header
const headerOverflow = await page.evaluate(() => { const h = document.querySelector('.global-header'); return h ? h.scrollWidth > h.clientWidth + 1 : false })
check('header not overflowing on mobile', !headerOverflow)

await page.locator('.mobile-nav button', { hasText: '地图' }).click()
await page.waitForSelector('[data-testid="campus-atlas"]', { timeout: 5000 })
await sleep(900)
await page.screenshot({ path: resolve(OUT, 'atlas-mobile-390.png') })
const mobileAtlasStage = await page.locator('.atlas-stage').boundingBox()
check('mobile atlas stage visible with size', !!mobileAtlasStage && mobileAtlasStage.width > 300 && mobileAtlasStage.height > 250, JSON.stringify(mobileAtlasStage))
const mobileAtlasScroll = await page.evaluate(() => { const v = document.querySelector('.campus-view'); return v ? { sh: v.scrollHeight, ch: v.clientHeight } : null })
check('mobile atlas scrollable vertically', !!mobileAtlasScroll && mobileAtlasScroll.sh >= mobileAtlasScroll.ch, JSON.stringify(mobileAtlasScroll))

await page.locator('.mobile-nav button', { hasText: '档案' }).click()
await page.waitForSelector('[data-testid="campus-profile"]', { timeout: 5000 })
await sleep(700)
await page.screenshot({ path: resolve(OUT, 'profile-mobile-390.png') })
const overflowMobileProfile = await page.evaluate(() => { const v = document.querySelector('.campus-view'); return { sw: v.scrollWidth, cw: v.clientWidth, docSw: document.documentElement.scrollWidth, docCw: document.documentElement.clientWidth } })
check('no horizontal overflow mobile profile', overflowMobileProfile.sw <= overflowMobileProfile.cw + 1 && overflowMobileProfile.docSw <= overflowMobileProfile.docCw + 1, JSON.stringify(overflowMobileProfile))

await page.locator('.mobile-nav button', { hasText: '数字孪生' }).click()
await sleep(900)
const mobileDeck = await measureDeck()
check('mobile console stays compact', mobileDeck.center > 0 && mobileDeck.center <= 360 && mobileDeck.center / mobileDeck.vh <= 0.45, `center-stack ${mobileDeck.center}px / ${mobileDeck.vh}px (${Math.round(mobileDeck.center / mobileDeck.vh * 100)}%), deck ${mobileDeck.flightDeck}px, pilot ${mobileDeck.pilot}px`)
await page.screenshot({ path: resolve(OUT, 'home-mobile-scene-390.png') })

// ── 控制台错误 ──────────────────────────────────────────────
const realErrors = consoleErrors.filter(e => !/Download the React DevTools/.test(e))
report.errors = realErrors
report.warnings = consoleWarns.slice(0, 10)
// recharts 在 0 尺寸或隐藏时可能产生 warning；统计但不作为失败
check('no console/page errors', realErrors.length === 0, realErrors.slice(0, 3).join(' | '))
console.log('warnings sample:', consoleWarns.length, consoleWarns.slice(0, 3).map(w => w.slice(0, 90)))

await browser.close()
console.log(report.ok ? '\nSMOKE OK' : '\nSMOKE HAS FAILURES')
process.exit(report.ok ? 0 : 1)
