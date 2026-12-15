import { label as company } from './domain'
import { actors, measures, orgs, simulate, type Case, type State, type Scenario } from './domain'
export type Assignment = {
  id: string
  title: string
  org: string
  owner: string
  due: string
  source: string
  status: string
  detail: string
  strategy: string
  parent?: string
  cycle?: boolean
  topic?: string
}
export type Entry = {
  notes: string[]
  mail: { date: string; text: string; read: boolean }[]
  blocked?: string
  child?: string
  extension?: string
  due?: string
  escalated?: string
}
export type Topic = {
  id: string
  title: string
  meeting: string
  kind: string
  strategy: string
  detail: string
  job?: string
  caseId?: string
  date: string
  result?: string
  reason?: string
  review?: string
  condition?: string
  decided?: string
  owner?: string
  dispatched?: boolean
  previous?: string
  options?: Scenario[]
  selected?: number
  basis?: number
}
export type Direction = { name: string; goal: string; owner: string; due: string; status?: string }
export type Board = {
  jobs: Assignment[]
  entries: Record<string, Entry>
  topics: Topic[]
  directions: Direction[]
  scene?: string
  backup?: number
}
export const profit = '提升盈利质量',
  delivery = '重点客户承保保障',
  efficiency = '提高预测报送效率'
export const meetings = ['月度经营分析会', '专题协调会', '季度战略会']
export const todayPlus = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10)
export function initialBoard(): Board {
  return {
    entries: {},
    directions: [
      { name: profit, goal: '集团年度利润达到 32 亿元', owner: '林岚', due: '2026-12-31' },
      { name: delivery, goal: '重点保单按时签发率 ≥ 98%', owner: '许宁', due: '2026-09-30' },
      { name: efficiency, goal: '4 家单位全部完成报送核验', owner: '林岚', due: '2026-07-02' },
    ],
    jobs: [
      ...orgs.map((org, i) => ({
        id: 'report-' + org,
        title: company(org) + ' · 7 月滚动预测报送',
        org,
        owner: actors[org][0],
        due: '2026-07-02',
        source: '月度报送',
        status: ['未报', '退回', '已核验', '已报'][i],
        detail: i === 1 ? '请补充成本增长依据，重新提交预测说明。' : '提交滚动预测说明及主要偏差依据。',
        strategy: efficiency,
        cycle: true,
      })),
      {
        id: 'delivery',
        title: '梳理重点客户保单签发时间',
        org: 'A',
        owner: '许宁',
        due: '2026-07-01',
        source: '会议决议',
        status: '进行中',
        detail: '提交预计延误保单清单和备选核保排程。',
        strategy: delivery,
        topic: 'initial',
      },
    ],
    topics: [
      {
        id: 'supply',
        title: '是否为重点客户预留核保资源？',
        meeting: meetings[1],
        kind: '协调',
        strategy: delivery,
        date: '2026-07-01',
        detail: '6 月重点保单 100 单中 96 单按时签发，低于 98% 目标。请确定优先保障范围、负责人和复查节点。',
      },
      {
        id: 'initial',
        title: '建立重点保单保障清单',
        meeting: meetings[2],
        kind: '决策',
        strategy: delivery,
        date: '2026-06-20',
        decided: '2026-06-20',
        detail: '重点客户要求交付保障。',
        reason: '先由 寿险试点，按月核对实际交付。',
        owner: 'A',
        review: '2026-07-01',
        result: '批准执行',
        dispatched: true,
      },
    ],
  }
}
export const blank = (): Entry => ({ notes: [], mail: [] })
export const taskId = (c: Pick<Case, 'id'>, i: number) => c.id + '-M' + (i + 1)
export const finished = (j: Assignment) => ['已验收', '已核验', '已反馈'].includes(j.status)
export const pending = (j: Assignment) => ['已报', '待验收'].includes(j.status)
export function assignments(s: State) {
  const jobs = [...s.board.jobs]
  for (const c of s.cases) {
    if (c.inquiry)
      jobs.push({
        id: c.id,
        title: company(c.org) + ' · ' + c.title + '核查',
        org: c.org,
        owner: actors[c.org][0],
        due: c.inquiry.due,
        source: '异常核查',
        status: c.status === 'waiting' ? '待反馈' : '已反馈',
        detail: c.inquiry.text,
        strategy: profit,
      })
    for (const t of c.tasks)
      jobs.push({
        id: taskId(c, t.i),
        title: measures[t.i][0],
        org: c.org,
        owner: t.owner,
        due: t.due,
        source: '改善措施',
        status: c.hold ? '待分派' : t.status,
        detail: measures[t.i][3] + '。' + measures[t.i][4] + '。' + t.note,
        strategy: profit,
        topic: c.meeting,
      })
  }
  return jobs
}
export const due = (s: State, j: Assignment) => s.board.entries[j.id]?.due || j.due
export const days = (s: State, j: Assignment) => (Date.parse(due(s, j)) - Date.parse(s.date)) / 86400000
export function priority(s: State, j: Assignment) {
  const e = s.board.entries[j.id]
  if (finished(j)) return 5
  if (e?.blocked || j.parent || e?.escalated) return 0
  if (pending(j) || e?.extension || days(s, j) < 0) return 1
  if (days(s, j) <= 2 || j.source === '改善措施') return 2
  return 3
}
export function delay(s: State) {
  const c = s.cases.find((x) => x.decision?.option.on[1])
  if (!c) return
  const q = c.decision!.option,
    id = taskId(c, 1)
  if (q.start[1] >= 13) return
  const later = structuredClone(q)
  later.start[1]++
  const base = s.versions[5][s.role === 'A' ? 'A' : '集团']?.p
  if (base === undefined) return
  const value = simulate(q, base).value,
    risk = simulate(later, base).value
  return { id, value, risk, diff: value - risk, active: !!s.board.entries[id]?.blocked, month: q.start[1] }
}
