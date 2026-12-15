// All monetary amounts, including signed contributions, are integer 万元.
export const companies: Record<string, string> = {
  集团: '集团',
  A: '寿险',
  B: '产险',
  C: '银行',
  D: '其他业务及调整',
}
export const orgs = ['A', 'B', 'C', 'D']
export const actors: Record<string, [string, string]> = {
  ceo: ['顾衡', '集团管理层'],
  plan: ['林岚', '集团企划'],
  A: ['许宁', '寿险企划财务'],
  B: ['秦明', '产险企划财务'],
  C: ['叶青', '银行企划财务'],
  D: ['周岩', '其他业务及调整企划财务'],
}
export const member = (role: string) => orgs.includes(role)
export const names = [
  '经营驾驶舱',
  '经营预测',
  '经营洞察',
  '决策工作台',
  '任务与效果',
  '企划督办',
  '会议与战略',
  '今日经营',
  '战略推进',
  'Agent 配置',
  '经营',
]
// V06 changes relative to V05, in 万元. Each scenario is a separate demo run.
export const stressCases = [
  { org: 'A', name: '赔付支出超预算', r: 0, c: 18000, e: 0 },
  { org: 'A', name: '新单减少，价值下降', r: -12000, c: 0, e: 0 },
  { org: 'A', name: '退保压力上升', r: -7000, c: 9000, e: 0 },
  { org: 'B', name: '综合成本率上升', r: 0, c: 6000, e: 6000 },
  { org: 'B', name: '车险承保利润下降', r: -9000, c: 3000, e: 0 },
  { org: 'B', name: '灾害集中报案', r: 0, c: 25000, e: 0 },
  { org: 'C', name: '贷款重定价，净息差收窄', r: -7500, c: 0, e: 0 },
  { org: 'C', name: '信用减值增加', r: 0, c: 11000, e: 0 },
  { org: 'C', name: '存款成本上升', r: 0, c: 8500, e: 0 },
]
export const presets = [
  '主线 · 年度利润下调',
  '收入增长但利润下降',
  '连续四版恶化',
  '正向经营机会',
  '数据缺失 · 暂停发布',
  '集团持平掩盖风险',
  '说明冲突 · 分次补证',
  '探索 · 成本费用抵消',
  '无异常对照',
  '月度成本率离群',
  ...stressCases.map((x) => companies[x.org] + ' · ' + x.name),
]
export const label = (o: string) => companies[o] ?? o
export const ver = (n: number) => 'V' + String(n).padStart(2, '0')
export const money = (n: number) => Math.round(n * 10000)
export function fmt(n: number, signed = false) {
  return (signed && n > 0 ? '+' : '') + (n / 10000).toFixed(n % 100 ? 4 : 2).replace(/(\.\d\d\d)0$/, '$1')
}
export const pct = (n: number, d: number) => (d > 0 ? ((100 * n) / d).toFixed(2) + '%' : '—')
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export const keys = ['r', 'c', 'e', 'p'] as const
export type Key = (typeof keys)[number]
export type Row = Record<Key, number>
export type Book = Record<string, Row>
export const metrics = { r: '营业收入', c: '营业成本', e: '期间费用', p: '净利润' }
export const definitions = {
  r: '保险、投资及银行业务收入，按确认期间归集。',
  c: '保险服务、赔付及资金等业务成本，按正数填报。',
  e: '销售、管理等期间费用，按正数填报。',
  p: '演示简化净利润 = 营业收入 − 营业成本 − 期间费用。其他净影响按 0 计算。',
}
export const row = (r: number, c: number, e: number): Row => ({ r, c, e, p: r - c - e })
export const combine = (a: Row[]) =>
  row(sum(a.map((x) => x.r)), sum(a.map((x) => x.c)), sum(a.map((x) => x.e)))
export const book = (a: Book) => ({ ...a, 集团: combine(orgs.map((o) => a[o])) }) as Book
export const weights = [7, 7, 8, 8, 9, 9, 8, 8, 8, 9, 9, 10]
export function spread(n: number, w: number[]) {
  const d = sum(w),
    a = w.map((v) => Math.floor((Math.abs(n) * v) / d))
  w.map((v, i) => ({ i, f: (Math.abs(n) * v) % d }))
    .sort((a, b) => b.f - a.f)
    .slice(0, Math.abs(n) - sum(a))
    .forEach(({ i }) => a[i]++)
  return a.map((x) => Math.sign(n) * x)
}
export function months(a: Row, w: number[], noise = false) {
  const parts = [a.r, a.c, a.e].map((n) => spread(n, w))
  return w.map((_, i) =>
    row(
      parts[0][i],
      parts[1][i] + (noise ? [-200, 100, 0, 200, -100, 0, 100, -200, 0, -100, 200, 0][i] : 0),
      parts[2][i],
    ),
  )
}
export function monthly(s: State, o: string, v = s.versions.length) {
  if (o === '集团') return weights.map((_, i) => combine(orgs.map((org) => monthlyMember(s, org, v)[i])))
  return monthlyMember(s, o, v)
}
function monthlyMember(s: State, o: string, v: number) {
  const fixed = s.actual[o].slice(24, 24 + v),
    a = combine(fixed),
    b = s.versions[v - 1][o]
  return [...fixed, ...months(row(b.r - a.r, b.c - a.c, b.e - a.e), weights.slice(v))]
}
export const stages = {
  review: '待企划审核',
  waiting: '待成员反馈',
  ready: '待拟案',
  pending: '待管理层决策',
  executing: '执行中',
  impact: '待复盘',
  rejected: '已拒绝',
  closed: '已关闭',
}
export type Stage = keyof typeof stages
export type Call = { tool: string; input: string; result: string; ms: number }
export type ResponseData = {
  note: string
  parts: number[]
  refs: string[]
  proposal: string
  supplement?: string
}
export type Insight = {
  at: string
  logs: Call[]
  summary: string
  question: string
  consistent: boolean
  response?: ResponseData
}
export type Scenario = {
  name: string
  gross: number[]
  cost: number[]
  start: number[]
  on: boolean[]
  pressure: number
  overlap: number
}
export const template = (i = 1): Scenario => ({
  name: ['保守', '基准改善', '积极'][i],
  gross: [2000, 1500, 1000],
  cost: [200, 100, 100],
  start: [
    [9, 10, 11],
    [8, 9, 10],
    [8, 8, 8],
  ][i],
  on: [true, true, true],
  pressure: 500,
  overlap: 100,
})
export function simulate(q: Scenario, base: number) {
  const calendar = q.gross.map((v, i) =>
    spread(q.on[i] ? v : 0, [1, 1, 1, 1, 1]).map((x, j) => (j + 8 >= q.start[i] ? x : 0)),
  )
  const gross = calendar.map(sum),
    cost = q.cost.map((v, i) => (q.on[i] ? v : 0))
  const overlap = sum(calendar[0].map((v, i) => Math.min(v, calendar[1][i], q.overlap)))
  const parts = gross.map((x, i) => x - cost[i] - (i === 1 ? overlap : 0)),
    net = sum(parts)
  return { gross: sum(gross), cost: sum(cost), overlap, parts, net, value: base - q.pressure + net, calendar }
}
export const measures = [
  ['优化新单承保结构', '罗晨', 'O-17', '核保岗复核新单风险分层', '关注续保率与客户流失'],
  ['医疗控费与理赔复核', '方敏', 'Q-21 · L-08', '理赔岗复核医疗账单与结算差额', '关注理赔时效和申诉率'],
  ['调整服务合同范围', '郑洁', 'S-11', '预算岗复核合同，核对可比服务费', '关注服务水平与履约投诉'],
]
export const refNames = ['O-17 保单规模', 'Q-21 案均赔款', 'L-08 出险频率', 'S-11 服务合同']
export const receiptData = [
  { ref: 'A1 · F1', basis: '12 万件 × 100 元', gross: 1200, duplicate: 0, paid: 200 },
  { ref: 'A2 · F2', basis: '10 万件 × 70 元，含 D01 / D02', gross: 700, duplicate: 200, paid: 100 },
  { ref: 'A3 · F3', basis: '服务费 800 − 500 万元', gross: 300, duplicate: 0, paid: 100 },
]
export type Task = {
  i: number
  owner: string
  due: string
  progress: number
  status: string
  note: string
  finish?: string
  receipt?: (typeof receiptData)[number]
}
export const supported = (tasks: Task[]) =>
  sum(tasks.map(({ receipt: r }) => (r ? r.gross - r.duplicate - r.paid : 0)))
export type Case = {
  id: string
  org: string
  type: '风险' | '机会' | '线索' | '统计'
  title: string
  score: number
  majorThreshold?: number
  signals: string[]
  status: Stage
  at: string
  inputs: [Row, Row]
  groupChange?: number
  share?: string
  explanation: string
  insights: Insight[]
  history: string[]
  inquiry?: { text: string; due: string }
  verified?: number
  options: Scenario[]
  submitted?: Scenario[]
  decision?: { option: Scenario; note: string; at: string; insight: number }
  tasks: Task[]
  hold?: boolean
  meeting?: string
  evaluation?: string
  followup?: string
}
export type Rules = {
  drop: number
  percent: number
  yoy: number
  budget: number
  trend: number
  major: number
  orgs: string[]
  dupont: boolean
  opportunity: number
}
export type State = {
 discovery?:import('./discovery').Discovery
  board: import('./operations').Board
  rev: number
  run: string
  role: string
  date: string
  preset: number
  versions: Book[]
  prior: Book
  budget: Book
  targets: Record<string, number>
  assets: Record<string, number>
  actual: Record<string, Row[]>
  cases: Case[]
  rules: Rules
  quality: string
  closed?: Book
  draft: Book
  claim: boolean
  custom: boolean
  scan: string
}
// Simulated opening capital. Group equity is the sum of its consolidated units.
export function openingEquity(s: State, o: string): number {
  return o === '集团' ? sum(orgs.map((x) => openingEquity(s, x))) : s.assets[o] / (o === 'C' ? 10 : 2)
}
export const titleCase = (c: Case) => label(c.org) + c.title
export function impact(s: State, c: Case) {
  const d = c.decision!.option,
    base = c.inputs[1].p,
    ref = base - d.pressure,
    calc = simulate(d, base),
    obs = s.closed?.[c.org].p,
    latest = s.versions.at(-1)![c.org].p
  return {
    base,
    ref,
    calc,
    obs,
    latest,
    amount: supported(c.tasks),
    complete: c.tasks.every((t) => t.receipt),
  }
}
export function bridge(a: Row, b: Row) {
  return [b.r - a.r, a.c - b.c, a.e - b.e]
}
export const describe = (a: Row, b: Row) =>
  bridge(a, b)
    .map((v, i) => ['收入', '成本', '费用'][i] + '贡献 ' + fmt(v, true))
    .join('，')
