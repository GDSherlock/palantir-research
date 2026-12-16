import {workflows,type Finding} from './discovery'
import { label as company } from './domain'
import { useState } from 'react'
import {
  ArrowRight,
  Boxes,
  ClipboardList,
  GitBranch,
  TrendingDown,
  ChartNoAxesCombined,
  Target,
  CalendarDays,
  FileSearch,
  ArrowUpRight,
} from 'lucide-react'
import { actors, fmt, member, stages, ver, titleCase, type State } from './domain'
import { assignments, delay, finished, priority, days, profit, efficiency, due } from './operations'
import { useApp, Tag } from './ui'
export function Trend({ s, org }: { s: State; org: string }) {
  const values = s.versions.map((v) => v[org].p),
    goal = s.targets[org],
    min = Math.min(...values, goal),
    max = Math.max(...values, goal),
    step = Math.ceil((max - min + 1000) / 4000) * 1000,
    lo = Math.floor(min / step) * step - step
  const x = (i: number) => 74 + i * (474 / (values.length - 1)),
    y = (v: number) => 171 - (134 * (v - lo)) / (step * 6)
  const pts = values.map((v, i) => x(i) + ',' + y(v)).join(' ')
  return (
    <svg className="series" viewBox="0 0 600 200" role="img" aria-label="年度利润预测走势，单位亿元">
      <defs>
        <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#2d72d2" stopOpacity=".20" />
          <stop offset="1" stopColor="#2d72d2" stopOpacity=".015" />
        </linearGradient>
      </defs>
      {Array.from({ length: 7 }, (_, i) => {
        const v = lo + i * step
        return (
          <g key={v}>
            <text x="0" y={y(v) + 4}>
              {fmt(v)}
            </text>
            <path d={'M42 ' + y(v) + 'H592'} stroke="#e1e5ea" />
          </g>
        )
      })}
      <path d={'M42 ' + y(goal) + 'H592'} stroke="#738091" strokeDasharray="5 4" />
      <polygon points={'74,171 ' + pts + ' 548,171'} fill="url(#area)" />
      <polyline points={pts} fill="none" stroke="#215db0" strokeWidth="2.3" />
      {values.map((v, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(v)} r="4" fill="white" stroke="#215db0" strokeWidth="2" />
          <text x={x(i)} y={y(v) - 11} textAnchor="middle" style={{ fill: '#1c375b', fontWeight: 600 }}>
            {fmt(v)}
          </text>
          <text x={x(i)} y="192" textAnchor="middle">
            {ver(i + 1)}
          </text>
        </g>
      ))}
    </svg>
  )
}
export function Goals() {
  const { s, go } = useApp(),
    a = assignments(s)
  return (
    <div className="sheet">
      <div className="cap">
        <Target />
        战略方向推进
        <button className="link" onClick={() => go(8)}>
          查看战略 <ArrowUpRight />
        </button>
      </div>
      {s.board.directions.map((x, i) => {
        const items = a.filter((j) => j.strategy === x.name && !j.parent),
          count = items.filter(finished).length
        const v =
          x.name === profit
            ? (s.closed ?? s.versions.at(-1)!).集团.p / 320000
            : x.name === efficiency
              ? a.filter((j) => j.cycle && j.id.startsWith('report-') && finished(j)).length / 4
              : i === 1
                ? 0.96
                : items.length
                  ? count / items.length
                  : 0
        return (
          <button key={x.name} className="goalrow" onClick={() => go(8, String(i))}>
            <b>{x.name}</b>
            <span>{x.owner}</span>
            <span>{x.goal}</span>
            <meter min="0" max="1" value={Math.max(0, Math.min(1, v))} />
            <strong>{i > 2 && !items.length ? '待启动' : (100 * v).toFixed(1) + '%'}</strong>
            <ArrowRight />
          </button>
        )
      })}
    </div>
  )
}
export default function Home() {
  const { s, go, open, focus, showChat } = useApp(),
    restricted = member(s.role),
    org = restricted ? s.role : '集团',
    values = s.versions.map((v) => v[org].p),
    v = values.at(-1)!,
    delta = v - values.at(-2)!,
    gap = Math.max(0, s.targets[org] - v)
  const jobs = assignments(s)
      .filter((x) => !finished(x))
      .sort((a, b) => priority(s, a) - priority(s, b) || days(s, a) - days(s, b)),
    topics = s.board.topics.filter((t) => !t.result),
    risk = delay(s)
  const findings=s.discovery?workflows(s.discovery).flatMap(w=>w.error?[]:w.runs[0]?.findings.filter(f=>!w.muted.includes(f.org))??[]):[]
  const related=(f:Finding)=>f.title==='净利润下调'?s.cases.find(c=>c.org===f.org&&c.status!=='closed'&&c.type==='风险'):undefined
  const findingKey=(f:Finding)=>related(f)?.id??'auto-'+f.org+'-'+f.title
  const discoveryFor=(key:string)=>findings.find(f=>findingKey(f)===key)
  const items = [
    ...findings.filter(f=>!related(f)&&discoveryFor(findingKey(f))===f).map(f=>({
      key:findingKey(f),category:'经营洞察',title:company(f.org)+f.title,state:'待核实',owner:'林岚',desc:f.basis,impact:fmt(f.impact)+' 亿',page:10,icon:FileSearch,action:'查看经营数据',urgent:true,at:s.date
    })),
    ...s.cases
      .filter((c) => c.status !== 'closed')
      .map((c) => ({
        key: c.id,
        category: '经营洞察',
        title: titleCase(c),
        state: stages[c.status],
        owner: c.status === 'waiting' ? actors[c.org][0] : c.status === 'pending' ? '顾衡' : '林岚',
        desc:
          (c.inputs[1].r > c.inputs[0].r && c.inputs[1].p < c.inputs[0].p ? '增收不增利。' : '') +
          (c.insights.at(-1)?.summary || c.explanation),
        impact: fmt(c.inputs[1].p - c.inputs[0].p, true) + ' 亿',
        page: 2,
        icon: FileSearch,
        action: '查看经营洞察',
        urgent: c.type === '风险',
        at: c.at,
      })),
    ...topics.map((t) => ({
      key: t.id,
      category: '会议议题',
      title: t.title,
      state: '待' + t.kind,
      owner: '顾衡',
      desc: t.detail,
      impact: t.meeting,
      page: 6,
      icon: CalendarDays,
      action: '进入会议',
      urgent: false,
      at: t.date,
    })),
    ...jobs.map((j) => ({
      key: j.id,
      category: '企划督办',
      title: j.title,
      state: s.board.entries[j.id]?.blocked ? '受阻' : j.status,
      owner: j.owner,
      desc: s.board.entries[j.id]?.blocked || j.detail,
      impact: days(s, j) < 0 ? '逾期 ' + -days(s, j) + ' 天' : j.source,
      page: 5,
      icon: ClipboardList,
      action: '查看督办',
      urgent: priority(s, j) === 0,
      at: due(s, j),
    })),
  ]
  const [selected, select] = useState(''),
    [filter, F] = useState('全部')
  const filtered = items.filter((x) => filter === '全部' || x.category === filter)
  const item =
    filtered.find((x) => x.key === selected) ||
    filtered.find((x) => x.key === risk?.id && risk.active) ||
    filtered[0]
  const c = s.cases.find((c) => item?.key === c.id)
  const finding=item&&discoveryFor(item.key)
  const stats = [
    ['年度利润预测', fmt(v), '亿元', ver(values.length) + ' 较上版 ' + fmt(delta, true), 1],
    ['年度目标缺口', fmt(gap), '亿元', '目标 ' + fmt(s.targets[org]) + ' 亿', 1],
    ['重点督办', jobs.length, '项', '逾期 ' + jobs.filter((j) => days(s, j) < 0).length + ' 项', 5],
    [
      restricted ? '未读催办' : '待议事项',
      restricted
        ? Object.values(s.board.entries).flatMap((e) => e.mail.filter((m) => !m.read)).length
        : topics.length,
      '项',
      restricted ? '本单位收件箱' : '管理层会议',
      restricted ? 5 : 6,
    ],
  ] as const
  return (
    <>
      <div className="bar wrap">
        <div className="actions">
          <h1>今日经营</h1>
          <span className="muted">
            {s.scan}　·　{company(org)} / FY26
          </span>
        </div>
        <div className="actions">
          {!restricted && (
            <button onClick={() => go(0)}>
              集团经营驾驶舱 <ArrowUpRight />
            </button>
          )}
          <button onClick={() => open('update')}>模拟数据更新</button>
        </div>
      </div>
      {s.quality && <div className="warning">{s.quality}</div>}
      {risk?.active && (
        <div className="warning bar wrap">
          控费受阻 · 若推迟一个月，预计少改善 {risk.diff} 万元{' '}
          <button onClick={() => go(5, risk.id)}>查看阻塞</button>
        </div>
      )}
      <div className="sheet factstrip">
        {stats.map(([title, value, u, sub, p], i) => {
          const Icon = [ChartNoAxesCombined, TrendingDown, ClipboardList, CalendarDays][i]
          return (
            <button key={title} onClick={() => go(p)}>
              <span>
                <Icon />
                {title}
              </span>
              <b>
                {value} <small>{u}</small>
              </b>
              <small className={i === 0 && delta < 0 ? 'red' : ''}>{sub}</small>
            </button>
          )
        })}
      </div>
      <div className="desk">
        <div className="stack">
          <div className="sheet">
            <div className="cap">
              <Boxes />
              经营事项 <small>{filtered.length}</small>
              <div className="actions">
                {['全部', '经营洞察', '企划督办', ...(restricted ? [] : ['会议议题'])].map((x) => (
                  <button key={x} className={filter === x ? 'on' : ''} onClick={() => F(x)}>
                    {x}
                  </button>
                ))}
              </div>
            </div>
            <div className="objrow rowhead">
              <span>事项名称</span>
              <span>状态</span>
              <span>负责人</span>
              <span>影响 / 来源</span>
            </div>
            <div className="objectqueue">
              {filtered.map((x) => (
                <button
                  key={x.key}
                  className={'objrow ' + (item === x ? 'chosen' : '')}
                  onClick={(e) => {
                    select(x.key)
                    if (innerWidth <= 900 || e.currentTarget.closest('.desk')!.clientWidth <= 825)
                      requestAnimationFrame(() => document.querySelector('.inspector')?.scrollIntoView())
                  }}
                >
                  <span>
                    <x.icon className={'object' + x.page} />
                    {x.title}{discoveryFor(x.key)&&<em className="auto-tag">✦ 自动探索</em>}
                  </span>
                  <span>
                    <Tag tone={x.urgent ? 'danger' : ''}>{x.state}</Tag>
                  </span>
                  <span>{x.owner}</span>
                  <span className={x.urgent ? 'red' : ''}>{x.impact}</span>
                </button>
              ))}
              {!filtered.length && <p className="pad">当前暂无此类事项</p>}
            </div>
          </div>
          <div className="sheet">
            <div className="cap">
              <ChartNoAxesCombined />
              年度利润预测走势 <small>亿元</small>
              <button className="link" onClick={() => go(1)}>
                目标 {fmt(s.targets[org])} <ArrowUpRight />
              </button>
            </div>
            <Trend s={s} org={org} />
          </div>
        </div>
        <div className="sheet inspector">
          <div className="cap">
            <GitBranch />
            事项详情 <small>{item?.key}</small>
          </div>
          {item ? (
            <div className="pad stack">
              <div>
                <small>
                  {item.category}　/　{item.state}
                </small>
                <h2>{item.title} {finding&&<em className="auto-tag">✦ 自动探索</em>}</h2>
              </div>
              <div className="grid2">
                <div>
                  <small>负责人</small>
                  <h3>{item.owner}</h3>
                </div>
                <div>
                  <small>{item.page === 5 ? '承诺日期' : '业务日期'}</small>
                  <h3>{item.at}</h3>
                </div>
              </div>
              <div className="brief">
                <div className="bar"><h3>经营简报</h3>{findings.filter(f=>findingKey(f)===item.key).map(f=><button key={f.run} className="link discovery-trace" onClick={()=>go(9,'discovery-'+f.run)}>查看探索过程{findings.filter(x=>findingKey(x)===item.key).length>1?' · '+workflows(s.discovery!).find(w=>w.runs[0]?.id===f.run)?.name:''}</button>)}</div>
                <p>{finding?.basis??item.desc}</p>
                {finding&&!c&&<p>{finding.next}</p>}
              </div>
              {c && (
                <div className="stack tight">
                  <h3>
                    关联指标 <small>V06 对 V05 · 亿元</small>
                  </h3>
                  {(['r', 'c', 'e', 'p'] as const).map((k, i) => {
                    const change = c.inputs[1][k] - c.inputs[0][k]
                    return (
                      <button
                        key={k}
                        className="metricrow"
                        onClick={() => {
                          focus(c.org, k, 6, 5)
                          open('analysis')
                        }}
                      >
                        {['营业收入', '营业成本', '期间费用', '净利润'][i]}
                        <span>
                          {fmt(c.inputs[0][k])} → {fmt(c.inputs[1][k])}
                        </span>
                        <b className={change * ([1, 2].includes(i) ? -1 : 1) < 0 ? 'red' : 'green'}>
                          {fmt(change, true)}
                        </b>
                      </button>
                    )
                  })}
                </div>
              )}
              {c && (
                <div className="stack tight">
                  <h3>下一步</h3>
                  <p>
                    {c.status === 'review'
                      ? c.insights.at(-1)?.question || '由企划复核异常与业务凭据。'
                      : c.status === 'waiting'
                        ? '等待成员公司补交业务依据。'
                        : c.status === 'pending'
                          ? '方案已提交经营会，等待管理层决策。'
                          : c.decision
                            ? '核对任务交付与经营成效。'
                            : '比较可执行的方案并提请审批。'}
                  </p>
                </div>
              )}
              {risk?.id === item.key && risk?.active && (
                <p>
                  若延后一个月生效，情景值将从 {fmt(risk.value)} 降至 {fmt(risk.risk)} 亿元。
                </p>
              )}
              <div className="actions">
                <button className="primary" onClick={() => finding&&!c?go(10,finding.metric,finding.org):go(item.page, item.key)}>
                  {item.action}
                  <ArrowRight />
                </button>
                {c?.status === 'pending' && !restricted && (
                  <button onClick={() => go(6, topics.find((x) => x.caseId === c.id)?.id)}>进入经营会</button>
                )}
                {c && (
                  <button
                    onClick={() => {
                      go(7, c.id)
                      showChat()
                    }}
                  >
                    询问助手
                  </button>
                )}
              </div>
            </div>
          ) : (
            <p className="pad">请选择经营事项</p>
          )}
        </div>
      </div>
      {!restricted && <Goals />}
    </>
  )
}
