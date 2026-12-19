// 枣庄学院市中校区数字孪生数据模型
// 坐标系：x 向东为正，z 向南为正（Three.js 中 -z 为北）。
// 平面位置由《枣庄学院校园总平面图》（2016.06，DWG）换算：x=(dwgX-48572)*0.28，z=(63740-dwgY)*0.28。
// DWG 右下角（东区南部）缺失区域，依据卫星标注图、2D/3D 校园地图与公开资料补全，source 标记为 'satellite'。

export type Vec2 = [number, number]
export type SourceKind = 'dwg' | 'satellite' | 'poi'
export type PlaceCategory = '教学科研' | '行政文化' | '生活服务' | '体育运动' | '景观地标' | '校门'
export type ShapeKind = 'box' | 'u' | 'ring' | 'comb' | 'h' | 'dome' | 'rotunda' | 'arena' | 'gate'

export interface CampusBuilding {
  id: string
  name: string
  short?: string
  category: PlaceCategory
  x: number
  z: number
  w: number
  d: number
  floors: number
  shape?: ShapeKind
  source: SourceKind
  zone: string
  desc: string
  tags?: string[]
  label?: boolean
  labelDx?: number
  labelDy?: number
  completion?: string
  temperature?: number
}

export type AreaKind = 'track' | 'lake' | 'park' | 'courts' | 'plaza' | 'reserve'

export interface CampusArea {
  id: string
  name: string
  short?: string
  kind: AreaKind
  category: PlaceCategory
  x: number
  z: number
  w: number
  d: number
  source: SourceKind
  zone: string
  desc: string
  tags?: string[]
  label?: boolean
  completion?: string
  temperature?: number
  rows?: number
  cols?: number
  labelDx?: number
  labelDy?: number
}

export interface CampusRoad {
  id: string
  name: string
  points: Vec2[]
  width: number
  main?: boolean
}

export const CAMPUS_BOUNDS = { x: -124, z: -186, w: 246, d: 262 }
export const COMPLETION_ZONE = { x: 71, z: -8, w: 80, d: 138 }
export const CORRIDOR_Z = 78

export const ZONES = [
  { id: 'axis', name: '中轴核心区', x: 0, z: -52, w: 66, d: 128 },
  { id: 'west-life', name: '西区生活组团', x: -64, z: -98, w: 76, d: 74 },
  { id: 'north-life', name: '北苑生活组团', x: -26, z: -157, w: 80, d: 42 },
  { id: 'ne-life', name: '东北生活组团', x: 86, z: -148, w: 56, d: 44 },
  { id: 'sports', name: '东区文体组团', x: 40, z: -104, w: 76, d: 70 },
  { id: 'east-lab', name: '东区教学实验组团', x: 84, z: -114, w: 68, d: 64 },
  { id: 'completion', name: '东区补全组团', x: 80, z: 10, w: 68, d: 104 },
  { id: 'west-sport', name: '西区运动区', x: -88, z: -14, w: 40, d: 50 },
]

export const CAMPUS_BUILDINGS: CampusBuilding[] = [
  // ── 中轴核心区（DWG 原图） ──────────────────────────────────────────────
  {
    id: 'zonghe', name: '综合楼', category: '行政文化', x: 2, z: 15, w: 39, d: 12.5, floors: 10, shape: 'dome',
    source: 'dwg', zone: '中轴核心区', label: true, temperature: 26,
    tags: ['十层对称主楼', '中央穹顶', '正对南门'],
    desc: '学校主楼，十层对称布局，北侧中央设穹顶。位于南门中轴尽端，与南门广场、中心绿地共同构成校园礼仪主轴，是行政办公与学校形象的核心载体。',
  },
  {
    id: 'ligong', name: '理工楼', category: '教学科研', x: -41.5, z: 31.5, w: 21, d: 47, floors: 5, shape: 'u',
    source: 'dwg', zone: '中轴核心区', label: true, temperature: 23,
    tags: ['U 形院落', '与墨子楼东西呼应'],
    desc: '五层 U 形院落式教学科研楼，位于综合楼西侧、南门广场西翼，开口朝东；与东侧补绘的墨子楼形成东西对称格局，主要承载理工类学院教学实验与科研用房。',
  },
  {
    id: 'xiaoshi', name: '校史馆·学术交流中心', short: '校史馆', category: '行政文化', x: 9.5, z: -23.5, w: 17, d: 7.5, floors: 4, shape: 'h',
    source: 'dwg', zone: '中轴核心区', label: true, temperature: 24,
    tags: ['H 形平面', '中轴绿地北端'],
    desc: '位于综合楼北侧中轴绿地中的四层对称建筑，H 形平面；总平面图标注为对称公建，现用作校史陈列与学术交流空间，南望综合楼穹顶、北接世界语博物馆。',
  },
  {
    id: 'esperanto', name: '世界语博物馆', category: '景观地标', x: 3.5, z: -45.5, w: 15, d: 10, floors: 5,
    source: 'dwg', zone: '中轴核心区', label: true, temperature: 24,
    tags: ['国际世界语博物馆', '国际交流学院', '中华全国世界语协会共建'],
    desc: '枣庄学院国际世界语博物馆，与中华全国世界语协会共建，2013 年 11 月 16 日揭幕。设序厅、柴门霍夫厅、国际厅、中国厅、地方厅、侯志平藏品陈列馆、李士俊纪念馆、学术报告厅与典藏室；展陈面积与功能居世界同类博物馆前列，馆藏接收 26 个国家捐赠及全国世协移交藏品共 6.5 万件套，其中国家文物 3000 余件套。',
  },
  {
    id: 'shiyan-new', name: '新建实验楼', short: '新建实验楼', category: '教学科研', x: 20, z: -43, w: 13, d: 10, floors: 4,
    source: 'dwg', zone: '中轴核心区', temperature: 23,
    tags: ['国际交流学院配套'],
    desc: '总平面图（2016.06）标注的“新建实验楼”，位于世界语博物馆东侧，为国际交流学院教学实验与配套用房。',
  },
  {
    id: 'library', name: '图书馆', category: '教学科研', x: -4.5, z: -72, w: 15, d: 15, floors: 5, shape: 'rotunda',
    source: 'dwg', zone: '中轴核心区', label: true, temperature: 25,
    tags: ['花瓣式平面', '中轴北端'],
    desc: '坐落于中轴绿地北端，平面呈花瓣式轮廓，中央圆形阅览空间突出于屋面。学校馆藏文献资源丰富（全校藏书 506 万余册），图书馆是校园的知识与人文地标；DWG 中以三叶形平面表达。',
  },
  {
    id: 'nanmen', name: '南门', category: '校门', x: 0, z: 65.5, w: 18, d: 3, floors: 1, shape: 'gate',
    source: 'dwg', zone: '中轴核心区', label: true, temperature: 22,
    tags: ['学校正门', '中轴起点'],
    desc: '学校南大门，位于中轴线南端、临南侧城市道路（学校地址：市中区北安路 1 号），两侧设门卫与管理用房，入门即南门广场，轴线正对综合楼。',
  },

  // ── 西区生活组团（DWG） ──────────────────────────────────────────────
  {
    id: 'canteen-west', name: '学生食堂（西区）', short: '学生食堂', category: '生活服务', x: -88, z: -55, w: 18.8, d: 11.2, floors: 3,
    source: 'dwg', zone: '西区生活组团', temperature: 34, label: true,
    desc: '西区学生食堂，位于西区运动场北侧，紧邻学生公寓组团与西环路，服务西区师生日常就餐，是校园四个食堂之一。',
    tags: ['餐饮', '西区运动场旁'],
  },
  {
    id: 'canteen-central', name: '学苑餐厅', category: '生活服务', x: -68, z: -90, w: 22, d: 10, floors: 3,
    source: 'dwg', zone: '西区生活组团', temperature: 33, label: true,
    desc: '主食堂与生活服务组团，总平面图在此标注“食堂”“超市出入口”“餐厅出入口”，是西区生活组团的核心餐饮节点。',
    tags: ['餐饮', '商业服务'],
  },
  {
    id: 'supermarket', name: '校园超市·商业网点', short: '超市', category: '生活服务', x: -74, z: -105, w: 16, d: 6.5, floors: 2,
    source: 'dwg', zone: '西区生活组团', temperature: 27,
    desc: '总平面图标注“超市出入口”的商业服务用房，位于学苑餐厅北侧，与餐厅、开水房共同构成生活服务街。',
  },
  {
    id: 'hospital', name: '学校医院', category: '生活服务', x: -96, z: -68.5, w: 12, d: 12, floors: 3,
    source: 'dwg', zone: '西区生活组团', temperature: 28,
    desc: '校医院与健康服务点，设于西区生活组团中部，北邻学生食堂、南接西区学生公寓，为师生提供基础医疗与健康保障。',
    tags: ['医疗健康'],
  },
  {
    id: 'post', name: '中国邮政（校园网点）', short: '中国邮政', category: '生活服务', x: -36, z: -52, w: 7, d: 6, floors: 1,
    source: 'poi', zone: '中轴核心区', temperature: 23,
    desc: '卫星地图标注的“中国邮政”校园便民服务点，位于 10 号楼北侧、西区生活组团东缘，提供邮政与快递服务。',
  },
  {
    id: 'bldg-10', name: '10号楼', category: '教学科研', x: -25, z: -39.5, w: 24, d: 8.5, floors: 5,
    source: 'poi', zone: '中轴核心区', temperature: 23, label: true,
    desc: '卫星标注图上的“10号楼”，位于综合楼西北、图书馆西南、西区运动场以东，北侧为中国邮政网点，是西区与中轴之间的综合楼宇。',
    tags: ['卫星标注'],
  },
  {
    id: 'annex-w', name: '西苑生活服务用房', short: '服务用房', category: '生活服务', x: -54, z: -104.5, w: 13.5, d: 4, floors: 2,
    source: 'dwg', zone: '西区生活组团', temperature: 28,
    desc: '总平面图西区生活组团内的低层配套用房，服务周边学生公寓与食堂。',
  },
  {
    id: 'dorm-w1', name: '学生公寓（西苑1）', short: '西苑公寓', category: '生活服务', x: -22, z: -129.5, w: 18.6, d: 5.2, floors: 6,
    source: 'dwg', zone: '西区生活组团', temperature: 26,
    desc: '西苑学生公寓组团北排，六层板式公寓，北临北苑路，南接西苑内部步道。',
  },
  {
    id: 'dorm-w2', name: '学生公寓（西苑2）', short: '西苑公寓', category: '生活服务', x: 0, z: -128.5, w: 18.6, d: 5.3, floors: 6,
    source: 'dwg', zone: '西区生活组团', temperature: 26,
    desc: '西苑学生公寓组团北排东侧，六层板式公寓，与西苑 1 号楼东西并列。',
  },
  {
    id: 'dorm-w3', name: '学生公寓（西苑3）', short: '西苑公寓', category: '生活服务', x: -0.5, z: -118, w: 16.1, d: 5.7, floors: 5,
    source: 'dwg', zone: '西区生活组团', temperature: 26,
    desc: '西苑学生公寓组团中排，五层公寓楼，南邻内部绿地。',
  },
  {
    id: 'dorm-w4', name: '学生公寓（西苑4）', short: '西苑公寓', category: '生活服务', x: -11, z: -109.5, w: 16.1, d: 5.7, floors: 5,
    source: 'dwg', zone: '西区生活组团', temperature: 26,
    desc: '西苑学生公寓组团中南排，五层公寓楼。',
  },
  {
    id: 'dorm-w5', name: '学生公寓（西苑5）', short: '西苑公寓', category: '生活服务', x: -20, z: -100.5, w: 16.1, d: 5.6, floors: 5,
    source: 'dwg', zone: '西区生活组团', temperature: 26,
    desc: '西苑学生公寓组团南排，五层公寓楼，南望中轴绿地与图书馆。',
  },
  {
    id: 'dorm-w6', name: '学生公寓（西苑6）', short: '西苑公寓', category: '生活服务', x: -52.5, z: -115.5, w: 17.5, d: 6, floors: 5,
    source: 'dwg', zone: '西区生活组团', temperature: 26,
    desc: '西苑学生公寓西侧组团，五层公寓楼，东邻西苑 3–5 号楼。',
  },
  {
    id: 'dorm-w7', name: '学生公寓（西苑7）', short: '西苑公寓', category: '生活服务', x: -76.5, z: -115.5, w: 17.5, d: 6, floors: 5,
    source: 'dwg', zone: '西区生活组团', temperature: 26,
    desc: '西苑学生公寓最西排，五层公寓楼，东侧为西苑 6 号楼，北侧为商业网点与学苑餐厅。',
  },
  {
    id: 'dorm-w8', name: '学生公寓（西苑8）', short: '西苑公寓', category: '生活服务', x: -64, z: -151, w: 18, d: 7, floors: 6,
    source: 'dwg', zone: '西区生活组团', temperature: 26,
    desc: '西苑北部公寓楼，六层，位于北苑路以北、西苑生活组团的西北片区。',
  },
  {
    id: 'dorm-w9', name: '学生公寓（西苑9）', short: '西苑公寓', category: '生活服务', x: -43.5, z: -148.5, w: 9, d: 8, floors: 5,
    source: 'dwg', zone: '西区生活组团', temperature: 26,
    desc: '西苑北部五层公寓楼，位于西苑 8 号楼东侧。',
  },

  // ── 北苑生活组团（DWG） ──────────────────────────────────────────────
  {
    id: 'dorm-n1', name: '新建学生公寓（北苑1）', short: '新建学生公寓', category: '生活服务', x: -24, z: -170, w: 16, d: 6.3, floors: 6,
    source: 'dwg', zone: '北苑生活组团', temperature: 26, label: true,
    desc: '总平面图标注“新建学生公寓”，位于校园最北侧，六层板式公寓，与北苑 2、3 号楼排成一列。',
    tags: ['新建学生公寓', '北苑'],
  },
  {
    id: 'dorm-n2', name: '新建学生公寓（北苑2）', short: '新建学生公寓', category: '生活服务', x: -7.5, z: -170, w: 16.5, d: 6.4, floors: 6,
    source: 'dwg', zone: '北苑生活组团', temperature: 26,
    desc: '总平面图标注“新建学生公寓”，北排中段，六层板式公寓。',
  },
  {
    id: 'dorm-n3', name: '新建学生公寓（北苑3）', short: '新建学生公寓', category: '生活服务', x: 9, z: -168.5, w: 16, d: 6, floors: 6,
    source: 'dwg', zone: '北苑生活组团', temperature: 26,
    desc: '总平面图标注“新建学生公寓”，北排东段，六层板式公寓。',
  },
  {
    id: 'dorm-n4', name: '学生公寓（北苑4）', short: '北苑公寓', category: '生活服务', x: -2, z: -160, w: 18, d: 8, floors: 6,
    source: 'dwg', zone: '北苑生活组团', temperature: 26,
    desc: '北苑学生公寓组团中排，六层公寓楼。',
  },
  {
    id: 'dorm-n5', name: '学生公寓（北苑5）', short: '北苑公寓', category: '生活服务', x: -16, z: -151, w: 18, d: 8, floors: 6,
    source: 'dwg', zone: '北苑生活组团', temperature: 26,
    desc: '北苑学生公寓组团南排西侧，六层公寓楼。',
  },
  {
    id: 'dorm-n6', name: '学生公寓（北苑6）', short: '北苑公寓', category: '生活服务', x: 2, z: -149, w: 16, d: 8, floors: 6,
    source: 'dwg', zone: '北苑生活组团', temperature: 26,
    desc: '北苑学生公寓组团南排东侧，六层公寓楼。',
  },
  {
    id: 'service-north', name: '综合服务用房（开水房·浴池）', short: '综合服务用房', category: '生活服务', x: -38, z: -158, w: 14, d: 8, floors: 2,
    source: 'dwg', zone: '北苑生活组团', temperature: 30,
    desc: '北苑生活组团配套的开水房、服务房等后勤用房，位于北苑公寓西侧。',
    tags: ['开水房', '生活配套'],
  },

  // ── 东北生活组团（DWG） ──────────────────────────────────────────────
  {
    id: 'dorm-e1', name: '3#学生公寓', category: '生活服务', x: 95, z: -156.5, w: 17, d: 9, floors: 6,
    source: 'dwg', zone: '东北生活组团', temperature: 26, label: true,
    desc: '总平面图标注“3#学生公寓”，东北生活组团主体公寓楼，六层。',
  },
  {
    id: 'dorm-e1b', name: '3#学生公寓（西翼）', short: '3#学生公寓西翼', category: '生活服务', x: 77.5, z: -154, w: 14, d: 6, floors: 6,
    source: 'dwg', zone: '东北生活组团', temperature: 26,
    desc: '3#学生公寓西侧翼楼，通过连廊与东侧主楼衔接。',
  },
  {
    id: 'dorm-e2', name: '学生2号公寓', category: '生活服务', x: 65, z: -145, w: 16, d: 9, floors: 6,
    source: 'dwg', zone: '东北生活组团', temperature: 26, label: true,
    desc: '东北生活组团南排西侧学生公寓，六层，东邻学生 1 号公寓，北靠 3# 学生公寓。',
  },
  {
    id: 'dorm-e3', name: '学生1号公寓', category: '生活服务', x: 83, z: -145, w: 16, d: 9, floors: 6,
    source: 'dwg', zone: '东北生活组团', temperature: 26,
    desc: '东北生活组团南排东侧学生公寓，六层，西邻学生 2 号公寓，东临东环路。',
  },
  {
    id: 'boiler', name: '锅炉房', category: '生活服务', x: 68, z: -163, w: 8, d: 6, floors: 1,
    source: 'dwg', zone: '东北生活组团', temperature: 42,
    desc: '总平面图标注“锅炉房”的单层后勤建筑，位于东北生活组团北侧，红外视角下为明显热源。',
    tags: ['后勤热源'],
  },

  // ── 东区文体、生活与教学实验（DWG） ─────────────────────────────────
  {
    id: 'tiyuguan', name: '体育馆（体育学院）', short: '体育馆', category: '体育运动', x: 39, z: -61, w: 22, d: 16, floors: 3, shape: 'arena',
    source: 'dwg', zone: '东区文体组团', label: true, temperature: 22,
    tags: ['体育学院', '室内体育馆', '拱形屋盖'],
    desc: '学校室内体育馆，拱形屋盖，设比赛馆与训练空间；卫星标注图将周边组团标注为“体育学院”。南邻篮球场，北接健身房，是东区文体组团核心。',
  },
  {
    id: 'gym', name: '健身房', category: '体育运动', x: 55.5, z: -63, w: 10, d: 9, floors: 4,
    source: 'dwg', zone: '东区文体组团', temperature: 23,
    desc: '总平面图标注“健身房”的体育训练用房，位于体育馆东北侧，服务体育教学与师生健身。',
  },
  {
    id: 'bldg-15', name: '15号楼（学生公寓）', short: '15号楼', category: '生活服务', x: 74, z: -57.5, w: 20, d: 9, floors: 6,
    source: 'dwg', zone: '东区生活组团', label: true, temperature: 26,
    tags: ['学生公寓', '卫星标注名'],
    desc: '东区学生公寓，总平面图标注“学生公寓”，卫星地图标注为 15 号楼；六层，东邻初等教育学院，南接 14 号楼。',
  },
  {
    id: 'bldg-14', name: '14号楼（学生公寓）', short: '14号楼', category: '生活服务', x: 75, z: -68.5, w: 24, d: 9, floors: 6,
    source: 'dwg', zone: '东区生活组团', temperature: 26,
    tags: ['学生公寓', '卫星标注名'],
    desc: '东区学生公寓，总平面图标注“学生公寓”，卫星地图标注为 14 号楼；六层，北邻 15 号楼，南临中央大道。',
  },
  {
    id: 'lab-1', name: '第一实验楼', category: '教学科研', x: 75, z: -104, w: 22, d: 9, floors: 5,
    source: 'dwg', zone: '东区教学实验组团', label: true, temperature: 23,
    desc: '东区实验教学组团成员，总平面图标注“第一实验楼”，五层；周边设人行主、次入口与车行入口。',
  },
  {
    id: 'lab-2', name: '第二实验楼', category: '教学科研', x: 80, z: -121, w: 24, d: 9, floors: 5,
    source: 'dwg', zone: '东区教学实验组团', label: true, temperature: 23,
    desc: '总平面图标注“第二实验楼”，五层；与第一实验楼、东区教学楼共同构成东区实验教学组团。',
  },
  {
    id: 'teach-east', name: '教学楼（东区）', short: '教学楼', category: '教学科研', x: 82, z: -93.5, w: 18, d: 10, floors: 5,
    source: 'dwg', zone: '东区教学实验组团', label: true, temperature: 23,
    desc: '总平面图标注“教学楼”的五层教学建筑，位于第二实验楼南侧、体育馆东侧，南临中央大道。',
  },
  {
    id: 'stage', name: '舞台·看台', category: '体育运动', x: 58, z: -106, w: 8, d: 12, floors: 1,
    source: 'dwg', zone: '东区文体组团', temperature: 21,
    desc: '主运动场东侧舞台与看台设施，总平面图标注“舞台”，服务运动会与大型校园活动。',
  },

  // ── 东区补全区域（DWG 右下角缺失，据卫星标注图 / 2D / 3D 地图补全） ──
  {
    id: 'mozi', name: '墨子楼', category: '教学科研', x: 49, z: 23, w: 30, d: 26, floors: 6, shape: 'ring',
    source: 'satellite', zone: '东区补全组团', completion: 'C-01', label: true, temperature: 25,
    tags: ['合院式', '屋顶校训字样', 'DWG 缺角补全'],
    desc: '东区大型合院式教学科研楼，位于综合楼东侧、理工楼正东，与理工楼东西呼应；屋顶立有“兼爱、尚贤、博物、戴行”校训标识，楼内设实验室、曙光大数据中心及相关学院教学空间。2016.06 版 DWG 右下角缺失，依据卫星标注图与 2D/3D 校园地图补全。',
  },
  {
    id: 'shiyan-combo', name: '综合实验楼', category: '教学科研', x: 90, z: 31, w: 36, d: 22, floors: 6, shape: 'comb',
    source: 'satellite', zone: '东区补全组团', completion: 'C-02', label: true, temperature: 24,
    tags: ['三排实验楼', '西侧连廊', 'DWG 缺角补全'],
    desc: '东区大型综合实验楼，由三排东西向实验楼与西侧竖向连廊组成，是学校重要的实验实训基地。DWG 缺角区域，依据卫星标注图、2D 简化地图与 3D 校园地图补全。',
  },
  {
    id: 'coalu', name: '煤化工学院', category: '教学科研', x: 78, z: 52, w: 20, d: 8, floors: 4,
    source: 'satellite', zone: '东区补全组团', completion: 'C-03', label: true, temperature: 24,
    tags: ['教学实训', 'DWG 缺角补全'],
    desc: '煤化工学院教学实训楼，位于综合实验楼南侧、南环路北侧。DWG 缺角区域，依据卫星标注图补全。',
  },
  {
    id: 'bldg-4', name: '4号楼', category: '教学科研', x: 52, z: -12, w: 20, d: 15, floors: 4, shape: 'u',
    source: 'satellite', zone: '东区补全组团', completion: 'C-04', label: true, temperature: 24,
    tags: ['U 形平面', 'DWG 缺角补全'],
    desc: '东区教学实训楼，位于体育学院以南、墨子楼以北，西侧临近中轴绿化带与实验楼组团，东南接诗泉湖公园。DWG 缺角区域，依据卫星影像与 2D 校园地图补全。',
  },
  {
    id: 'innovation', name: '墨子创新创业学院', category: '教学科研', x: 99, z: -34, w: 16, d: 12, floors: 3,
    source: 'satellite', zone: '东区补全组团', completion: 'C-05', label: true, temperature: 24,
    tags: ['创新创业', 'DWG 缺角补全'],
    desc: '东区创新创业与实训孵化空间，坐落于诗泉湖公园北端、诗泉湖北岸。DWG 缺角区域，依据卫星标注图与 3D 校园地图补全。',
  },
  {
    id: 'primary-ed', name: '初等教育学院', category: '教学科研', x: 99, z: -65, w: 20, d: 14, floors: 4, shape: 'u',
    source: 'satellite', zone: '东区补全组团', completion: 'C-06', label: true, temperature: 24,
    tags: ['教师教育', 'DWG 缺角补全'],
    desc: '初等教育学院教学办公组团，位于校园东侧、14/15 号学生公寓以东，东临东环路。DWG 右下角及东侧延伸区域缺失，依据卫星标注图补全。',
  },
]

export const CAMPUS_AREAS: CampusArea[] = [
  {
    id: 'plaza-south', name: '南门广场', kind: 'plaza', category: '景观地标', x: 0, z: 43, w: 38, d: 29,
    source: 'dwg', zone: '中轴核心区', label: true, labelDy: 9, temperature: 24,
    tags: ['中轴礼仪广场', '主入口'],
    desc: '南门至综合楼之间的中轴礼仪广场，铺装轴线、花坛与树阵对称展开；广场东西两侧分别设置演示起降点 H1、H2。',
  },
  {
    id: 'garden-axis', name: '中轴花园', kind: 'park', category: '景观地标', x: 0, z: -55, w: 46, d: 30,
    source: 'dwg', zone: '中轴核心区', label: true, labelDy: 11, temperature: 21,
    tags: ['中心绿地', '世界语博物馆'],
    desc: '综合楼以北的中轴绿化带，自南向北串联校史馆、世界语博物馆、实验楼组团与图书馆，是校园礼仪轴线的生态延续。',
  },
  {
    id: 'track-main', name: '主运动场（田径场）', short: '主运动场', kind: 'track', category: '体育运动', x: 41, z: -109, w: 25, d: 43,
    source: 'dwg', zone: '东区文体组团', label: true, temperature: 23,
    tags: ['标准田径场', '足球场'],
    desc: '学校主田径场与足球场，环形跑道围绕标准球场；西邻槐树林与乒乓球场，东侧为舞台看台，北侧为体育馆与健身设施。',
  },
  {
    id: 'track-west', name: '西区运动场', kind: 'track', category: '体育运动', x: -88, z: -14, w: 25, d: 40,
    source: 'dwg', zone: '西区运动区', label: true, temperature: 23,
    tags: ['田径场', '足球场'],
    desc: '西区田径场与足球场，位于校园西侧，北接学生食堂、东临西苑学生公寓，是西区师生日常锻炼与体育教学的主要场地。',
  },
  {
    id: 'courts-basketball', name: '篮球场', kind: 'courts', category: '体育运动', x: 29, z: -76.2, w: 14, d: 10.6,
    source: 'dwg', zone: '东区文体组团', label: true, rows: 1, cols: 3, temperature: 22,
    desc: '体育馆南侧的篮球场组团，总平面图与卫星图标均清晰可见，是东区最活跃的室外球类场地。',
  },
  {
    id: 'courts-volleyball', name: '排球场', kind: 'courts', category: '体育运动', x: 22.5, z: -64, w: 9, d: 9,
    source: 'dwg', zone: '东区文体组团', label: true, rows: 2, cols: 2, temperature: 22,
    desc: '体育馆西侧的室外排球场，紧邻校史馆东北侧绿地。',
  },
  {
    id: 'courts-tennis', name: '网球场', kind: 'courts', category: '体育运动', x: -20.5, z: -88, w: 11, d: 16,
    source: 'dwg', zone: '中轴核心区', label: true, rows: 2, cols: 1, temperature: 22,
    desc: '图书馆西南侧的网球场地，总平面图标注“网球场”，服务体育课程与师生预约锻炼。',
  },
  {
    id: 'courts-badminton', name: '羽毛球场', kind: 'courts', category: '体育运动', x: -20, z: -70, w: 9, d: 12,
    source: 'dwg', zone: '中轴核心区', label: true, rows: 3, cols: 2, temperature: 22,
    desc: '图书馆西侧的室外羽毛球场，北邻网球场，东接图书馆花园。',
  },
  {
    id: 'courts-tabletennis', name: '乒乓球场', kind: 'courts', category: '体育运动', x: 11, z: -112, w: 12, d: 10,
    source: 'dwg', zone: '东区文体组团', label: true, rows: 2, cols: 4, temperature: 22,
    desc: '主运动场西侧的室外乒乓球场地，北邻槐树林，南接车库与运动场入口。',
  },
  {
    id: 'locust-grove', name: '槐树林', kind: 'park', category: '景观地标', x: 11, z: -126.5, w: 16, d: 11,
    source: 'dwg', zone: '东区文体组团', label: true, temperature: 20,
    tags: ['片林', '遮荫绿地'],
    desc: '校园中北部的成片槐树林，总平面图与卫星影像均有清晰标注，夏季浓荫蔽日，是连接西区生活组团与主运动场的绿色廊道。',
  },
  {
    id: 'lake-park', name: '诗泉湖公园', kind: 'park', category: '景观地标', x: 89, z: -18, w: 42, d: 62,
    source: 'satellite', zone: '东区补全组团', label: true, labelDy: -1, temperature: 20,
    tags: ['生态公园', 'DWG 缺角补全'],
    desc: '以诗泉湖为核心的东区生态公园，湖岸步道、亭廊与密林环绕，南接东区景观道，北至墨子创新创业学院，是校园东部的“绿肺”与休憩地。DWG 右下角缺失区域，依据卫星影像、2D 与 3D 校园地图补全。',
  },
  {
    id: 'lake', name: '诗泉湖', kind: 'lake', category: '景观地标', x: 89, z: -12, w: 22, d: 33,
    source: 'satellite', zone: '东区补全组团', completion: 'C-07', label: true, temperature: 20,
    tags: ['生态景观湖', 'DWG 缺角补全'],
    desc: '诗泉湖位于校园东区南部，湖面蜿蜒、岸线自然，湖心设亭、以曲桥连岸，周边步道与密林环绕，是校园标志性生态景观与师生休憩地。2016.06 版 DWG 总平面图该区域缺失，依据卫星影像、2D/3D 校园地图与公开资料补全。',
  },
  {
    id: 'reserve-land', name: '预留教学用地', kind: 'reserve', category: '教学科研', x: 101, z: -113, w: 14, d: 36,
    source: 'dwg', zone: '东区教学实验组团', label: true, temperature: 22,
    tags: ['发展备用地'],
    desc: '总平面图（2016.06）标注的“预留教学用地”，位于东区东北部、第一与第二实验楼东侧，为学校后续教学科研用房建设预留空间。',
  },
]

export const CAMPUS_ROADS: CampusRoad[] = [
  { id: 'south-ring', name: '南环路', points: [[-121, 66], [119, 66]], width: 7, main: true },
  { id: 'north-ring', name: '北环路', points: [[-121, -180], [119, -180]], width: 6 },
  { id: 'west-ring', name: '西环路', points: [[-116, -180], [-116, 66]], width: 6, main: true },
  { id: 'east-ring', name: '东环路', points: [[114, -180], [114, 66]], width: 6, main: true },
  { id: 'central-ew', name: '中央大道', points: [[-113, -84], [111, -84]], width: 5, main: true },
  { id: 'beiyuan', name: '北苑路', points: [[-113, -136], [111, -136]], width: 5 },
  { id: 'axis', name: '中轴大道', points: [[0, 63], [0, 24]], width: 10, main: true },
  { id: 'west-ns', name: '西纵路', points: [[-28, 62], [-28, -18]], width: 5 },
  { id: 'parkway', name: '东区景观道', points: [[70, 9], [80, 9], [110, 9]], width: 4 },
]

export const CAMPUS_PATHS: Vec2[][] = [
  [[0, 21], [0, -16]],
  [[0, -28], [0, -38]],
  [[0, -52], [0, -64]],
  [[0, -79], [0, -99]],
  [[-12, 21], [-12, -99], [24, -99]],
  [[-12, -28], [-12, -64]],
  [[-79, -14], [-62, -14], [-62, -84]],
  [[-16, 30], [-16, 9]],
  [[16, 30], [16, 9]],
  [[-62, -75], [-87, -75]],
  [[-95, -14], [-116, -14]],
  [[-95, -6], [-80, -6], [-80, 0]],
  [[18, -70], [71, -70], [71, -36]],
  [[55, -21], [55, -44], [44, -53], [44, -87]],
  [[28, -87], [28, -53]],
  [[67, -50], [67, 5], [70, 9]],
  [[67, -24], [86, -24], [92, -28]],
  [[96, -40], [96, -56]],
  [[109, -24], [110, -66]],
  [[-106, 24], [-106, 62]],
  [[22, 44], [22, 62]],
  [[-18, 42], [-18, 62]],
  [[-18, 42], [-18, 22], [0, 22]],
]

export const CAMPUS_FACTS = {
  name: '枣庄学院 · 市中校区',
  address: '山东省枣庄市市中区北安路 1 号',
  postcode: '277160',
  code: '10904',
  motto: '兼爱、尚贤、博物、戴行',
  founded: '1971',
  anniversary: '5 月 17 日',
  areaMu: 1027,
  areaMuNote: '市中校区占地 1027 亩（部分早期资料为 1142 亩）；市中、薛城两校区总占地 2912 亩，校舍面积 80 万㎡（市中校区校舍约 39 万㎡）',
}

export const TIMELINE = [
  { year: '1971', title: '枣庄市教师培训学校', text: '学校前身创建，开启师范教育办学历程。' },
  { year: '1984', title: '枣庄师范专科学校', text: '经批准建立枣庄师范专科学校，专科办学体系逐步完善。' },
  { year: '2004', title: '升格为本科院校', text: '经教育部批准升格为普通本科高校，定名枣庄学院。' },
  { year: '2013', title: '世界语博物馆揭幕', text: '11 月 16 日，与中华全国世界语协会共建的国际世界语博物馆在校内揭幕。' },
  { year: '2024', title: '获批硕士学位授予单位', text: '办学层次实现新跃升，形成本科与硕士研究生教育并重的发展格局。' },
]

export const FACTS = [
  { label: '建校起点', value: '1971', note: '前身枣庄市教师培训学校' },
  { label: '升格本科', value: '2004', note: '山东省属公办全日制普通本科高校' },
  { label: '硕士授权', value: '2024', note: '获批硕士学位授予单位' },
  { label: '市中校区占地', value: '1027 亩', note: '早期资料为 1142 亩' },
  { label: '两校区总占地', value: '2912 亩', note: '校舍面积 80 万㎡' },
  { label: '教学院（部）', value: '22 个', note: '全校口径' },
  { label: '本科专业', value: '70 个', note: '全校口径' },
  { label: '全日制在校生', value: '3.2 万余人', note: '全校口径' },
  { label: '馆藏图书', value: '506 万余册', note: '全校口径' },
  { label: '教职工', value: '1900 余人', note: '全校口径' },
  { label: '名誉校长', value: '王梓坤、姚建铨', note: '中国科学院院士' },
  { label: '校庆日', value: '5 月 17 日', note: '院校代码 10904' },
]

export const COLLEGES_SHIZHONG = [
  '心理与教育科学学院', '体育学院', '化学化工与材料科学学院', '生命科学学院', '光电工程学院', '机电工程学院',
  '信息科学与工程学院', '城市与建筑工程学院', '食品科学与制药工程学院', '人工智能学院', '初等教育学院',
]

export const COLLEGES_XUECHENG = [
  '文学院', '马克思主义学院', '数学与统计学院', '社会发展学院', '外国语学院', '经济与管理学院',
  '旅游与资源环境学院', '美术与艺术设计学院', '传媒学院', '音乐与舞蹈学院',
]

export const ESPERANTO = {
  title: '国际世界语博物馆',
  subtitle: 'International Esperanto Museum · 中华全国世界语协会共建',
  opened: '2013 年 11 月 16 日',
  halls: ['序厅', '柴门霍夫厅', '国际厅', '中国厅', '地方厅', '侯志平藏品陈列馆', '李士俊纪念馆', '学术报告厅', '典藏室'],
  facts: [
    { value: '6.5 万件套', label: '接收 26 个国家捐赠及全国世协移交藏品' },
    { value: '3000 余件套', label: '馆藏国家文物' },
    { value: '世界之最', label: '世界展陈面积最大、功能最全的世界语博物馆' },
  ],
}

export const COMPLETION_NOTE = {
  title: 'DWG 右下角缺失补全说明',
  dwg: '《枣庄学院校园总平面图 13 版本》（2016.06，图号 A137011021）',
  summary: '原 DWG 总平面图的右下角（东区南部）图元缺失。我们保留原图全部有效图元作为底图，并以卫星标注图、2D 简化校园地图、3D 校园地图及公开资料为依据，对该区域进行补绘；同时以卫星标注校正了东区 14、15 号楼等建筑名称。',
  method: [
    'DWG 底图：换算出综合楼、理工楼、图书馆、体育馆、学生公寓、食堂等 40 余处建筑与道路的真实相对位置。',
    '缺失范围判定：DWG 有效图元在 x≈48500 以东、y≈63780 以南（东区南部）为空白，对应卫星图上的墨子楼、综合实验楼、诗泉湖一带。',
    '补全内容：墨子楼、综合实验楼、煤化工学院、4 号楼、诗泉湖及湖心亭、墨子创新创业学院、初等教育学院，以及东区景观道、公园绿化与步道。',
    '重要提示：补绘仅用于数字孪生与校园导览展示，位置与形态为示意性还原，不作为测绘成果或工程依据。',
  ],
}

export const SOURCES = [
  { label: '枣庄学院官网 · 学校简介', url: 'https://www.uzz.edu.cn/xxgk/xxjj.htm', note: '办学历史、校区规模、学科专业、在校生与馆藏等公开数据' },
  { label: '国际交流学院 · 世界语博物馆简介', url: 'https://sie.uzz.edu.cn/xygkAbout_Us.htm', note: '世界语博物馆建馆时间、展厅设置、藏品规模' },
  { label: '高德地图搜索', url: 'https://www.amap.com/ssr/search', note: '周边 POI 与地图检索入口' },
  { label: '校园总平面图 DWG（2016.06）', url: '', note: '用户提供 · 底图与建筑位置主要依据（右下角缺失）' },
  { label: '卫星标注图 / 2D 简化图 / 3D 校园图', url: '', note: '用户提供 · 缺角区域与建筑名称补全依据' },
]

// ── 派生集合与查询工具 ────────────────────────────────────────────────
export type CampusPlace =
  | ({ placeType: 'building' } & CampusBuilding)
  | ({ placeType: 'area' } & CampusArea)

export const CAMPUS_PLACES: CampusPlace[] = [
  ...CAMPUS_BUILDINGS.map(b => ({ placeType: 'building' as const, ...b })),
  ...CAMPUS_AREAS.map(a => ({ placeType: 'area' as const, ...a })),
]

export const placeName = (p: CampusPlace) => p.short ?? p.name
export const placeLabel = (p: CampusPlace) => ('short' in p && p.short) || p.name
export const placeCenter = (p: CampusPlace): Vec2 => [p.x, p.z]
export const placeSizeClass = (p: CampusPlace) => (p.placeType === 'building' ? `${p.floors}F · ${Math.round(p.floors * 2.8)} m 模型高` : '室外场地')

export const CATEGORY_COLORS: Record<PlaceCategory, string> = {
  教学科研: '#b9c4bb',
  行政文化: '#e0b47f',
  生活服务: '#7fa3a6',
  体育运动: '#6faeb0',
  景观地标: '#d59a63',
  校门: '#d8b98a',
}

export const SOURCE_LABEL: Record<SourceKind, string> = {
  dwg: 'DWG 总平面图（2016.06）',
  satellite: 'DWG 缺角补全 · 依卫星图等资料',
  poi: '网络 POI 注记',
}

export const AREA_COLORS: Record<AreaKind, string> = {
  track: '#b2573f',
  lake: '#2f93a6',
  park: '#21473d',
  courts: '#35788a',
  plaza: '#4a453a',
  reserve: '#2a3f40',
}

export const LAKE_BLOB: Vec2[] = [
  [89, -28.5], [93.5, -27], [97.5, -22.5], [99, -16], [100.2, -9.5], [98.4, -3.8], [94.6, -0.6], [92, 2.2],
  [88.5, 3.8], [85.4, 1], [84.2, -4], [81, -7.2], [78.6, -12.5], [79, -18.5], [81.4, -23.5], [85, -27],
]

export const completionPlaces = () => CAMPUS_PLACES.filter(p => p.source === 'satellite')
export const completionList = () => CAMPUS_PLACES.filter(p => p.source === 'satellite' && p.completion)

export const ZONE_SUMMARIES = [
  { name: '中轴礼仪区', text: '南门—南门广场—综合楼—中心绿地—校史馆—世界语博物馆—图书馆，构成南北向校园主轴。' },
  { name: '东区文体与生活区', text: '体育馆（体育学院）、健身房、篮球场、排球场、主运动场、舞台看台；东侧为 14、15 号楼与东区教学实验组团。' },
  { name: '东区补全区域', text: 'DWG 缺失的右下角：墨子楼、综合实验楼、煤化工学院、4 号楼、诗泉湖公园、墨子创新创业学院、初等教育学院。' },
  { name: '西区与北苑生活区', text: '西区运动场、学生食堂、学苑餐厅、超市、校医院与西苑 1–9 号公寓；北苑路以北为北苑公寓组团，东北侧为 1/2/3 号学生公寓。' },
]
