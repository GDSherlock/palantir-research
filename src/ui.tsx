import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowRight, X, ChevronRight } from 'lucide-react'
import {
  type Case,
  openingEquity,
  type State,
  type Key,
  fmt,
  label,
  titleCase,
  stages,
  pct,
  combine,
  metrics,
  definitions,
  bridge,
  keys,
  ver,
} from './domain'
export type Modal =
  | 'report'
  | 'guide'
  | 'role'
  | 'settings'
  | 'update'
  | 'analysis'
  | 'rules'
  | 'issue'
  | 'feedback'
  | 'close'
  | 'decision'
  | 'eval'
  | 'advance'
  | 'period'
  | ''
export type Model = {
  s: State
  c?: Case
  page: number
  o: string
  metric: Key
  version: number
  base: number
  modal: Modal
  showChat: () => void
  busy: boolean
  message: string
  go: (page: number, id?: string, org?: string) => void
  focus: (o: string, k: Key, v?: number, base?: number) => void
  open: (name: Modal) => void
  toast: (t: string) => void
  act: (cmd: string, d?: object, success?: string) => Promise<State | null>
  switchTo: (role: string, p?: number, id?: string) => Promise<void>
}
export const Context = createContext<Model>(null!)
export const useApp = () => useContext(Context)
export function Dialog({
  title,
  children,
  side = false,
  wide = false,
}: {
  title: string
  children: ReactNode
  side?: boolean
  wide?: boolean
}) {
  const { open, message } = useApp(),
    ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={(side ? 'side ' : '') + (wide ? 'wide' : '')}
      onCancel={() => open('')}
      onClick={(e) => {
        if (e.target === ref.current) open('')
      }}
      aria-label={title}
    >
      <div>
        <header className="bar">
          <h2>{title}</h2>
          <button aria-label="关闭" className="icon" onClick={() => open('')}>
            <X />
          </button>
        </header>
        <div className="body stack">
          {children}
          {message && (
            <div className="soft" role="status">
              {message}
            </div>
          )}
        </div>
      </div>
    </dialog>
  )
}
export function Delta({ n, reverse = false }: { n: number; reverse?: boolean }) {
  return (
    <span className={'delta ' + (n === 0 ? 'muted' : (reverse ? -n : n) > 0 ? 'good' : 'bad')}>
      {n === 0 ? '—' : n > 0 ? <ArrowUp /> : <ArrowDown />}
      {fmt(Math.abs(n))}
    </span>
  )
}
export function Link({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="link">
      {children} <ArrowRight size={17} />
    </button>
  )
}
export function Org({ o }: { o: string }) {
  return (
    <span className="org">
      <strong>{o === '集团' ? '集' : o}</strong>
      {label(o)}
    </span>
  )
}
export function Tabs({ items, i, set }: { items: string[]; i: number; set: (x: number) => void }) {
  return (
    <div className="tabs">
      {items.map((x, j) => (
        <button className={i === j ? 'active' : ''} key={x} onClick={() => set(j)}>
          {x}
        </button>
      ))}
    </div>
  )
}
export function Tag({ children, tone = '' }: { children: ReactNode; tone?: string }) {
  return <span className={'tag ' + tone}>{children}</span>
}
export function CaseTag({ item }: { item: Case }) {
  const { s } = useApp()
  return (
    <Tag tone={item.type === '风险' ? 'danger' : item.type === '机会' ? '' : 'warn'}>
      {item.type === '风险' && item.score >= (item.majorThreshold ?? s.rules.major) ? '重大' : item.type}
    </Tag>
  )
}
export function Empty({
  title = '暂无待处理事项',
  detail = '',
  page = 2,
  action = '查看经营洞察',
}: {
  title?: string
  detail?: string
  page?: number
  action?: string
}) {
  const { go } = useApp()
  return (
    <div className="empty">
      <h3>{title}</h3>
      {detail && <p>{detail}</p>}
      {action && <Link onClick={() => go(page)}>{action}</Link>}
    </div>
  )
}
export function Handoff({
  role,
  page,
  id,
  text,
}: {
  role: string
  page: number
  id?: string
  text?: string
}) {
  const { s, switchTo, go } = useApp()
  return (
    <button className="primary" onClick={() => (s.role === role ? go(page, id) : switchTo(role, page, id))}>
      {text ?? '切换至' + (role === 'ceo' ? '管理层' : role === 'plan' ? '集团企划' : label(role)) + '处理'}{' '}
      <ChevronRight size={17} />
    </button>
  )
}
export function Bridge({ a, b }: { a: Case['inputs'][0]; b: Case['inputs'][1] }) {
  const all = [a.p, ...bridge(a, b), b.p],
    v = [0, a.p, a.p + all[1], a.p + all[1] + all[2], 0],
    lo = Math.min(...v, b.p),
    hi = Math.max(...v, b.p, 1)
  const y = (n: number) => 170 - (128 * (n - lo)) / (hi - lo)
  return (
    <svg className="waterfall" viewBox="0 0 540 210" role="img" aria-label="利润贡献瀑布图">
      {all.map((n, i) => {
        const x = 18 + i * 106,
          top = Math.max(v[i], v[i] + n),
          end = v[i] + n
        return (
          <g key={i}>
            <rect
              x={x}
              y={y(top)}
              width="78"
              height={Math.max(2, Math.abs(y(v[i]) - y(end)))}
              rx="3"
              fill={i === 0 || i === 4 ? '#285267' : n < 0 ? '#e16d64' : '#008675'}
            />
            {i < 4 && (
              <line x1={x + 78} x2={x + 106} y1={y(end)} y2={y(end)} stroke="#809894" strokeDasharray="4 2" />
            )}
            <text x={x + 39} y={y(top) - 9}>
              {fmt(n, i > 0 && i < 4)}
            </text>
            <text x={x + 39} y="196">
              {['基准', '收入', '成本', '费用', '本期'][i]}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
export function History({ o, k }: { o: string; k: Key }) {
  const { s } = useApp()
  const list = (
    o === '集团'
      ? s.actual.A.map((_, i) => combine(Object.values(s.actual).map((rows) => rows[i])))
      : s.actual[o]
  ).slice(-24)
  const values = list.map((x) => x[k]),
    max = Math.max(...values),
    min = Math.min(0, ...values)
  const offset = (o === '集团' ? s.actual.A : s.actual[o]).length - 24
  const date = (i: number) =>
    2024 + Math.floor((i + offset) / 12) + '-' + String(((i + offset) % 12) + 1).padStart(2, '0')
  return (
    <div>
      <div className="bar">
        <b>近 24 个月实际 · {metrics[k]}</b>
        <small>亿元</small>
      </div>
      <div className="history">
        {values.map((v, i) => (
          <div
            key={i}
            title={date(i) + ' · ' + fmt(v)}
            style={{
              height: (Math.abs(v) * 98) / (max - min || 1) + '%',
              background: v < 0 ? '#df695e' : '',
            }}
          />
        ))}
      </div>
      <div className="bar">
        <small>{date(0)}</small>
        <small>{date(23)}</small>
      </div>
      <details>
        <summary>查看月度明细</summary>
        <div className="month-grid">
          {values.map((v, i) => (
            <small key={i}>
              {date(i)}　{fmt(v)}
            </small>
          ))}
        </div>
      </details>
    </div>
  )
}
export function Analysis() {
  const { s, metric: k, version: v, base, o, go, focus } = useApp()
  const a = s.versions[base - 1][o],
    b = s.versions[v - 1][o],
    c = s.cases.find((x) => x.org === o && v >= 6)
  return (
    <Dialog title={label(o) + ' · 指标分析'} side wide>
      <div className="bar">
        <b>
          FY26　{ver(v)} 对 {ver(base)}
        </b>
        <small>单位　亿元</small>
      </div>
      <Tabs items={Object.values(metrics)} i={keys.indexOf(k)} set={(j) => focus(o, keys[j], v, base)} />
      <div className="soft">
        <h3>
          {metrics[k]}　{fmt(a[k])} → {fmt(b[k])}　<Delta n={b[k] - a[k]} reverse={k === 'c' || k === 'e'} />
        </h3>
        <p>{definitions[k]}</p>
        <small>
          指标关系　
          {k === 'p' ? '收入、成本、费用 → 净利润 → 净利率 → ROE' : metrics[k] + ' → 净利润 → 净利率'}
        </small>
      </div>
      <h3>利润金额桥</h3>
      <Bridge a={a} b={b} />
      <h3>杜邦比率拆解</h3>
      <table>
        <thead>
          <tr>
            {['版本', '净利率', '资产周转率', '权益乘数', 'ROE'].map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[a, b].map((x, i) => (
            <tr key={i}>
              <td>{ver(i ? v : base)}</td>
              <td>{pct(x.p, x.r)}</td>
              <td>{(x.r / s.assets[o]).toFixed(3)}</td>
              <td>{(s.assets[o] / openingEquity(s, o)).toFixed(2)}</td>
              <td>{pct(x.p, openingEquity(s, o))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <small>
        期初资产 {fmt(s.assets[o])} · 期初权益 {fmt(openingEquity(s, o))} · ROE = 净利率 × 资产周转率 ×
        权益乘数
      </small>
      <History o={o} k={k} />
      {c && (
        <div className="soft">
          <p>{c.explanation}</p>
          <Link onClick={() => go(2, c.id)}>
            查看{titleCase(c)} · {stages[c.status]}
          </Link>
        </div>
      )}
    </Dialog>
  )
}
