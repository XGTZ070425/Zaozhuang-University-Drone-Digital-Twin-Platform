import { ArrowLeft, ArrowUpRight, BookOpen, Building2, GraduationCap, Landmark, Map as MapIcon, ShieldCheck } from 'lucide-react'
import {
  CAMPUS_FACTS, COLLEGES_SHIZHONG, COLLEGES_XUECHENG, COMPLETION_NOTE, ESPERANTO, FACTS, SOURCES, TIMELINE, ZONE_SUMMARIES,
  completionList,
} from '../campus/data'
import './campus-views.css'

export function CampusProfile({ onOpenAtlas, onBack }: { onOpenAtlas: () => void; onBack: () => void }) {
  const completion = completionList()
  return <section className="campus-view profile-view" data-testid="campus-profile" aria-label="校情档案">
    <div className="profile-inner">
      <header className="profile-hero glass-panel">
        <div className="profile-hero-main">
          <span className="eyebrow">CAMPUS PROFILE · 校情档案</span>
          <h1>枣庄学院 · 市中校区</h1>
          <p className="profile-motto">校训 · {CAMPUS_FACTS.motto}</p>
          <p className="profile-lead">山东省属公办全日制普通本科高校，前身创建于 1971 年，2004 年升格为本科院校，2024 年获批硕士学位授予单位。学校现有市中、薛城两个校区，市中校区坐落于枣庄市市中区北安路 1 号。</p>
          <dl className="profile-meta">
            <div><dt>地址</dt><dd>{CAMPUS_FACTS.address}</dd></div>
            <div><dt>邮编</dt><dd>{CAMPUS_FACTS.postcode}</dd></div>
            <div><dt>院校代码</dt><dd>{CAMPUS_FACTS.code}</dd></div>
            <div><dt>校庆日</dt><dd>{CAMPUS_FACTS.anniversary}</dd></div>
            <div><dt>建校</dt><dd>{CAMPUS_FACTS.founded} 年</dd></div>
          </dl>
        </div>
        <div className="profile-hero-actions">
          <button type="button" className="profile-primary" onClick={onOpenAtlas}><MapIcon size={16} aria-hidden="true" />打开校园地图<ArrowUpRight size={14} aria-hidden="true" /></button>
          <button type="button" className="profile-ghost" onClick={onBack}><ArrowLeft size={15} aria-hidden="true" />返回任务台</button>
        </div>
      </header>

      <section className="profile-facts" aria-label="学校关键数据">
        {FACTS.map(fact => <article key={fact.label} className="profile-fact glass-panel"><span>{fact.label}</span><strong>{fact.value}</strong><small>{fact.note}</small></article>)}
      </section>
      <p className="profile-note">以上为学校公开简介口径的概览数据（部分为全校口径，含薛城校区）；市中校区占地 1027 亩（部分早期资料为 1142 亩），校舍面积约 39 万㎡。</p>

      <div className="profile-grid">
        <section className="profile-block glass-panel" aria-label="学校简介">
          <div className="profile-block-head"><BookOpen size={18} aria-hidden="true" /><h2>学校简介</h2></div>
          <p>枣庄学院是山东省属公办全日制普通本科高校，坐落于山东省枣庄市。学校前身为 1971 年创建的枣庄市教师培训学校，1984 年建立枣庄师范专科学校，2004 年经教育部批准升格为本科院校，2024 年获批硕士学位授予单位，形成了本科教育与硕士研究生教育并重的发展格局。</p>
          <p>学校现有市中、薛城两个校区，总占地 2912 亩，校舍面积 80 万㎡；其中市中校区占地 1027 亩（部分早期资料为 1142 亩），校舍面积约 39 万㎡。学校设有 22 个教学院（部）、70 个本科专业，全日制在校生 3.2 万余人，教职工 1900 余人，馆藏图书 506 万余册。</p>
          <p>学校名誉校长为中国科学院院士王梓坤、姚建铨。学校以“兼爱、尚贤、博物、戴行”为校训，校庆日为每年 5 月 17 日，院校代码 10904。2013 年 11 月 16 日，学校与中华全国世界语协会共建的国际世界语博物馆在校内揭幕。</p>
          <p className="profile-caveat">简介内容依据学校官网公开资料整理，统计口径与数据以学校最新公布为准。</p>
        </section>

        <section className="profile-block glass-panel" aria-label="历史沿革">
          <div className="profile-block-head"><Landmark size={18} aria-hidden="true" /><h2>历史沿革</h2></div>
          <ol className="profile-timeline">
            {TIMELINE.map(item => <li key={item.year}><span>{item.year}</span><div><strong>{item.title}</strong><p>{item.text}</p></div></li>)}
          </ol>
        </section>
      </div>

      <section className="profile-block glass-panel" aria-label="校区格局">
        <div className="profile-block-head"><Building2 size={18} aria-hidden="true" /><h2>市中校区格局</h2><span className="profile-block-hint">依据 DWG 总平面图与卫星标注图整理</span></div>
        <div className="profile-zones">
          {ZONE_SUMMARIES.map(zone => <article key={zone.name}><h3>{zone.name}</h3><p>{zone.text}</p>{zone.name === '东区补全区域' && <span className="zone-badge">含 DWG 缺角补全对象</span>}</article>)}
        </div>
      </section>

      <section className="profile-block glass-panel" aria-label="教学院部分布">
        <div className="profile-block-head"><GraduationCap size={18} aria-hidden="true" /><h2>教学院（部）分布</h2><span className="profile-block-hint">按校区整理，供参考</span></div>
        <div className="profile-colleges">
          <div>
            <h3>市中校区 · {COLLEGES_SHIZHONG.length} 个学院</h3>
            <ul>{COLLEGES_SHIZHONG.map(name => <li key={name}>{name}</li>)}</ul>
          </div>
          <div>
            <h3>薛城校区 · {COLLEGES_XUECHENG.length} 个学院</h3>
            <ul>{COLLEGES_XUECHENG.map(name => <li key={name}>{name}</li>)}</ul>
          </div>
        </div>
        <p className="profile-caveat">学院名单根据公开资料与校区标注整理，部分学院跨校区办学，具体设置以学校最新公布为准。</p>
      </section>

      <section className="profile-block glass-panel" aria-label="国际世界语博物馆">
        <div className="profile-block-head"><BookOpen size={18} aria-hidden="true" /><h2>{ESPERANTO.title}</h2><span className="profile-block-hint">{ESPERANTO.opened} 揭幕</span></div>
        <p className="profile-sub">{ESPERANTO.subtitle}</p>
        <p>国际世界语博物馆位于市中校区中轴核心区（校史馆·学术交流中心北侧），由枣庄学院与中华全国世界语协会共建，2013 年 11 月 16 日揭幕，是世界上展陈面积最大、功能最全的世界语博物馆。馆内设 {ESPERANTO.halls.length} 个厅室，接收 26 个国家捐赠及全国世协移交藏品 6.5 万件套，馆藏国家文物 3000 余件套。</p>
        <div className="profile-esperanto-facts">{ESPERANTO.facts.map(fact => <div key={fact.value}><strong>{fact.value}</strong><span>{fact.label}</span></div>)}</div>
        <div className="profile-halls">{ESPERANTO.halls.map(hall => <span key={hall}>{hall}</span>)}</div>
      </section>

      <section className="profile-block glass-panel profile-completion" id="completion" aria-label={COMPLETION_NOTE.title}>
        <div className="profile-block-head"><MapIcon size={18} aria-hidden="true" /><h2>{COMPLETION_NOTE.title}</h2><span className="zone-badge">东区南部 · 补全 {completion.length} 项</span></div>
        <p className="profile-sub">原图：{COMPLETION_NOTE.dwg}</p>
        <p>{COMPLETION_NOTE.summary}</p>
        <ul className="completion-method">{COMPLETION_NOTE.method.map((line, index) => <li key={index}>{line}</li>)}</ul>
        <div className="completion-table-wrap">
          <table className="completion-table">
            <caption>缺角区域补全对象清单（位置与形态为示意性还原）</caption>
            <thead><tr><th scope="col">编号</th><th scope="col">名称</th><th scope="col">类型</th><th scope="col">资料依据</th><th scope="col"><span className="p-sr-only">操作</span></th></tr></thead>
            <tbody>
              {completion.map(place => <tr key={place.id}>
                <td><span className="completion-code">{place.completion}</span></td>
                <td><strong>{place.name}</strong></td>
                <td>{place.placeType === 'building' ? `${place.floors}F 建筑 · ${place.category}` : place.category}</td>
                <td>卫星标注图等公开资料补绘</td>
                <td><button type="button" onClick={onOpenAtlas}>在地图上查看<ArrowUpRight size={13} aria-hidden="true" /></button></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <p className="atlas-warn">{COMPLETION_NOTE.method[3]}</p>
      </section>

      <div className="profile-grid">
        <section className="profile-block glass-panel" aria-label="资料来源">
          <div className="profile-block-head"><Landmark size={18} aria-hidden="true" /><h2>资料来源</h2></div>
          <ul className="profile-sources">
            {SOURCES.map(source => <li key={source.label}>
              {source.url ? <a href={source.url} target="_blank" rel="noreferrer">{source.label}<ArrowUpRight size={13} aria-hidden="true" /></a> : <strong>{source.label}</strong>}
              <span>{source.note}</span>
            </li>)}
          </ul>
        </section>
        <section className="profile-block glass-panel" aria-label="演示声明">
          <div className="profile-block-head"><ShieldCheck size={18} aria-hidden="true" /><h2>演示声明</h2></div>
          <ul className="profile-disclaimer">
            <li>本网站的校园三维场景、机队、遥测、巡检航线与机载视角均为浏览器内的本地演示模拟，不连接任何真实设备，也不代表学校实时运行数据。</li>
            <li>校园地图依据 2016.06 版 DWG 总平面图换算绘制；DWG 右下角缺失区域依据卫星标注图、2D/3D 校园地图与公开资料示意性补全，不作为测绘成果或工程依据。</li>
            <li>校情数据来自学校官网等公开渠道，可能随时间变化，请以学校官方最新发布为准。地图底图资料版权归原权利人所有。</li>
          </ul>
        </section>
      </div>

      <footer className="profile-foot">
        <button type="button" className="profile-primary" onClick={onOpenAtlas}><MapIcon size={16} aria-hidden="true" />打开校园地图<ArrowUpRight size={14} aria-hidden="true" /></button>
        <button type="button" className="profile-ghost" onClick={onBack}><ArrowLeft size={15} aria-hidden="true" />返回任务台</button>
      </footer>
    </div>
  </section>
}
