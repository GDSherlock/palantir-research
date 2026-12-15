import { useState } from 'react'
import {
  Database,
  Target,
  Flag,
  Scale,
  TrendingDown,
  TrendingUp,
  ChevronRight,
  ShieldAlert,
  Search,
} from 'lucide-react'
import { useApp, CaseTag, Delta, Link, Org, Tabs, Empty } from './ui'
import {
  monthly,
  weights,
  spread,
  fmt,
  pct,
  orgs,
  sum,
  titleCase,
  stages,
  ver,
  type Case,
  combine,
} from './domain'

function Progress({ value }: { value: number }) {
  return (
    <div className="track">
      <div style={{ width: Math.min(100, Math.max(0, value * 100)) + '%' }} />
    </div>
  )
}
function Trend() {
  const { s } = useApp(),
    [mode, set] = useState(0),
    [hover, setHover] = useState<number | null>(null)
  const n = s.versions.length,
    actual = s.closed ? 12 : n
  const points = (arr: number[]) => arr.map((x, i) => (mode ? sum(arr.slice(0, i + 1)) : x))
  const vals = points(
    s.closed
      ? s.actual.A.slice(24).map((_, i) => combine(orgs.map((o) => s.actual[o][24 + i])).p)
      : monthly(s, '集团').map((r) => r.p),
  )
  const bud = points(spread(s.budget.集团.p, weights))
  const unit = mode ? 50000 : 5000,
    max = Math.ceil(Math.max(...vals, ...bud, mode ? 350000 : 40000) / unit),
    min = Math.floor(Math.min(0, ...vals) / unit)
  const y = (v: number) => (100 * (max - v / unit)) / (max - min)
  const line = bud.map((b, i) => [((i + 0.5) * 100) / 12, y(b)])
  return (
    <section className="panel trend">
      <div className="bar">
        <h2>
          月度利润走势 <small>单位　亿元</small>
        </h2>
        <Tabs items={['月度', '累计']} i={mode} set={set} />
      </div>
      <div className="plot" onMouseLeave={() => setHover(null)}>
        {Array.from({ length: max - min + 1 }, (_, i) => (
          <div className="gridline" style={{ top: (i * 100) / (max - min) + '%' }} key={i}>
            <span>{(((max - i) * unit) / 10000).toFixed(mode ? 0 : 1)}</span>
          </div>
        ))}
        <div className="columns">
          {vals.map((v, i) => (
            <button
              key={i}
              aria-label={i + 1 + ' 月利润 ' + fmt(v)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              onPointerEnter={() => setHover(i)}
              onClick={() => setHover(i)}
            >
              <div
                className={'column ' + (i >= actual ? 'future' : '')}
                style={{ top: Math.min(y(v), y(0)) + '%', height: Math.abs(y(v) - y(0)) + '%' }}
              />
              <span>{i + 1}月</span>
            </button>
          ))}
        </div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline
            points={line.map(([x, y]) => x + ',' + y).join(' ')}
            fill="none"
            stroke="#455675"
            strokeWidth="1.6"
            strokeDasharray="5 4"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {line.map(([x, y], i) => (
          <div key={i} className="marker" style={{ top: y + '%', left: x + '%' }} />
        ))}
        {hover !== null && (
          <div className="tip" style={{ left: Math.min(68, (hover * 100) / 12) + '%' }}>
            {hover + 1} 月 · {mode ? '累计' : '月度'}
            <br />
            {hover < actual ? '实际' : '预测'}　{fmt(vals[hover])}
            <br />
            预算　{fmt(bud[hover])}
          </div>
        )}
      </div>
      <div className="legend">
        <span>实际利润</span>
        <span>预测利润</span>
        <span>预算</span>
      </div>
    </section>
  )
}
function Concern({ item: c }: { item: Case }) {
  const { go, s } = useApp(),
    latestValue = s.versions.at(-1)![c.org].p,
    d = c.inputs[1].p - c.inputs[0].p
  const Icon = c.type === '线索' ? Search : d > 0 ? TrendingUp : TrendingDown
  return (
    <button className="concern" onClick={() => go(2, c.id)}>
      <span className={'symbol ' + (c.type === '风险' || c.type === '统计' ? 'red' : '')}>
        <Icon size={25} />
      </span>
      <div>
        <h3>
          {titleCase(c)} <CaseTag item={c} />
        </h3>
        <p>
          {c.status === 'executing' || c.status === 'impact'
            ? '批准后跟踪中 · 最新年度预测 ' + fmt(latestValue) + ' 亿元'
            : !['review', 'closed'].includes(c.status)
              ? stages[c.status] + ' · ' + c.history.at(-1)?.split(' · ')[2]
              : c.type === '线索' || c.type === '统计'
                ? c.signals[0]
                : d < 0
                  ? '年度预测下调 ' + fmt(-d) + ' 亿元，占下调总额 ' + c.share
                  : '年度预测上调 ' + fmt(d) + ' 亿元，较上版增长 ' + pct(d, c.inputs[0].p)}
        </p>
      </div>
      <ChevronRight size={19} />
    </button>
  )
}
export default function Overview() {
  const { s, go, open } = useApp(),
    prev = s.versions.at(-2)!,
    current = s.versions.at(-1)!,
    p = current.集团.p,
    target = s.targets.集团,
    delta = p - prev.集团.p
  const queue = s.cases.filter((c) => c.status !== 'closed'),
    pending = queue.filter((x) => x.status === 'pending')
  const cards = [
    {
      icon: Database,
      name: '年度利润预测',
      value: fmt(p),
      sub: (
        <>
          较上版 <Delta n={delta} />
        </>
      ),
    },
    { icon: Target, name: '年度经营目标', value: fmt(target), sub: '年度预算 ' + fmt(s.budget.集团.p) },
    { icon: Flag, name: '目标达成率', value: pct(p, target), sub: <Progress value={p / target} /> },
    {
      icon: Scale,
      name: '剩余目标缺口',
      value: fmt(Math.max(0, target - p)),
      sub: (
        <>
          较上版 <Delta reverse n={Math.max(0, target - p) - Math.max(0, target - prev.集团.p)} />
        </>
      ),
    },
  ]
  return (
    <>
      {s.quality && (
        <button className="warning" onClick={() => open('update')}>
          <ShieldAlert />
          {s.quality} 处理核验 <ChevronRight />
        </button>
      )}
      <section className="panel stats">
        {cards.map(({ icon: I, name, value, sub }) => (
          <div key={name}>
            <div className="bar">
              {name}
              <I />
            </div>
            <strong>{value}</strong>
            <div>{sub}</div>
          </div>
        ))}
      </section>
      <div className="split">
        <Trend />
        <section className="panel concerns">
          <div className="bar">
            <h2>经营关注</h2>
            <Link onClick={() => go(2)}>查看全部</Link>
          </div>
          <div className="issues">
            {queue.slice(0, 2).map((c) => (
              <Concern key={c.id} item={c} />
            ))}
            {!queue.length && (
              <Empty
                title={s.quality ? '等待数据核验' : s.scan}
                detail={
                  s.versions.length === 5
                    ? '模拟提交新一期经营预测后自动调查。'
                    : '当前没有未关闭的经营事项。'
                }
                action=""
              />
            )}
          </div>
          <button className="pending" onClick={() => go(3, pending[0]?.id)}>
            待管理层决策 <b>{pending.length}</b> 项{pending.length > 0 && <ChevronRight size={18} />}
          </button>
        </section>
      </div>
      <section className="panel performance">
        <div className="bar">
          <h2>成员公司经营表现</h2>
          <Link onClick={() => go(1, undefined, '集团')}>查看预测表</Link>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  '成员公司',
                  '上年实际',
                  '年度预算',
                  '上版预测',
                  '最新预测',
                  '版本变动',
                  '目标达成率',
                  '经营状态',
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orgs.map((o) => {
                const c = queue.find((x) => x.org === o),
                  value = current[o].p,
                  change = value - prev[o].p
                return (
                  <tr key={o} onClick={() => go(o==="D"?1:10, undefined, o)}>
                    <td>
                      <button className="plain">
                        <Org o={o} />
                      </button>
                    </td>
                    <td>{fmt(s.prior[o].p)}</td>
                    <td>{fmt(s.budget[o].p)}</td>
                    <td>{fmt(prev[o].p)}</td>
                    <td>{fmt(value)}</td>
                    <td>
                      <Delta n={change} />
                    </td>
                    <td>
                      <div className="completion">
                        {pct(value, s.targets[o])}
                        <Progress value={value / s.targets[o]} />
                      </div>
                    </td>
                    <td>
                      <button
                        className="plain"
                        onClick={(e) => {
                          if (c) {
                            e.stopPropagation()
                            go(2, c.id)
                          }
                        }}
                      >
                        <span className={'dot ' + (c && c.type !== '机会' ? 'alert' : '')} />
                        {c ? (c.type === '机会' ? '良好' : '关注') : '正常'}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
      <div className="foot">
        截至 {s.actual.A.length - 24} 月累计实际利润{' '}
        {fmt(sum(orgs.flatMap((o) => s.actual[o].slice(24).map((x) => x.p))))} 亿元　·　
        {ver(s.versions.length)} 集团利润按四家直接加总，未计合并抵销
      </div>
    </>
  )
}
