import { z } from 'zod'
import { actors, orgs, type State } from '../src/domain'
import {
  assignments,
  blank,
  delay,
  due,
  finished,
  meetings,
  pending,
  profit,
  todayPlus,
  type Topic,
} from '../src/operations'
const text = z.string().trim().min(1).max(1000),
  date = z.iso.date()
function check(x: unknown, msg = '身份或当前状态不允许该操作'): asserts x {
  if (!x) throw Error(msg)
}
export function redactBoard(s: State, role: string) {
  const b = s.board
  b.jobs = b.jobs.filter((j) => j.org === role)
  b.directions = []
  b.topics = []
  const ids = new Set(assignments(s).map((j) => j.id))
  b.entries = Object.fromEntries(Object.entries(b.entries).filter(([id]) => ids.has(id)))
  for (const j of b.jobs) {
    if (j.parent && !ids.has(j.parent)) delete j.parent
  }
  delete b.backup
}
export function operate(s: State, role: string, cmd: string, d: Record<string, unknown>) {
  const b = s.board,
    plan = role === 'plan',
    ceo = role === 'ceo',
    jobs = assignments(s),
    id = 'op-' + (s.rev + 1) + '-' + (b.jobs.length + b.topics.length)
  const validGoal = () => {
    check(b.directions.some((x) => x.name === d.strategy))
    return text.parse(d.strategy)
  }
  const future = (value: unknown) => date.refine((v) => v >= s.date, '日期不能早于业务日').parse(value)
  const org = () => z.enum(orgs).parse(d.org)
  const t = b.topics.find((x) => x.id === d.id)
  if (cmd === 'op.direction') {
    check(ceo || plan)
    const name = text.max(50).parse(d.title)
    check(!b.directions.some((x) => x.name === name), '已有同名战略')
    b.directions.push({ name, goal: text.parse(d.note), owner: text.parse(d.owner), due: future(d.date) })
    return
  }
  if (cmd === 'op.create') {
    check(plan)
    b.jobs.unshift({
      id,
      title: text.max(100).parse(d.title),
      org: org(),
      owner: actors[org()][0],
      due: future(d.date),
      source: '企划自建',
      status: '待开始',
      detail: text.parse(d.note),
      strategy: validGoal(),
      cycle: d.cycle === true,
    })
    return
  }
  if (cmd === 'op.topic') {
    check(plan || ceo)
    b.topics.unshift({
      id,
      title: text.max(100).parse(d.title),
      strategy: validGoal(),
      meeting: z.enum(meetings).parse(d.meeting),
      kind: z.enum(['通报', '协调', '决策']).parse(d.kind),
      date: future(d.date),
      detail: text.parse(d.note),
    })
    return
  }
  if (cmd === 'op.schedule') {
    check(plan && t && !t.result)
    t.date = future(d.date)
    t.meeting = z.enum(meetings).parse(d.meeting)
    b.topics.splice(b.topics.indexOf(t), 1)
    b.topics.unshift(t)
    return
  }
  if (cmd === 'op.resolve') {
    check(ceo && t && !t.result && !t.caseId)
    const result = z
      .enum([
        '批准执行',
        '附条件批准',
        '继续推进',
        '调整策略',
        '追加资源',
        '暂停专项',
        '扩大试点',
        '退回补证',
        '暂缓决策',
      ])
      .parse(d.result)
    Object.assign(t, {
      result,
      owner: org(),
      review: future(d.date),
      decided: s.date,
      reason: text.parse(d.note),
      condition: result === '附条件批准' ? text.parse(d.condition) : undefined,
    })
    const direction = b.directions.find((x) => x.name === t.strategy)
    if (direction && ['暂停专项', '继续推进', '扩大试点', '调整策略', '追加资源'].includes(result))
      direction.status = result
    if (t.job && !['退回补证', '暂缓决策'].includes(result)) delete b.entries[t.job].escalated
    if (['暂缓决策', '退回补证'].includes(result)) followup(s, t, id)
    return
  }
  if (cmd === 'op.release') {
    check(ceo && t?.condition && !t.dispatched)
    t.reason += ' · 条件已核实：' + text.parse(d.note)
    delete t.condition
    return
  }
  if (cmd === 'op.dispatch') {
    check(
      plan &&
        t?.result &&
        !t.condition &&
        !t.dispatched &&
        !['暂缓决策', '退回补证', '暂停专项'].includes(t.result),
    )
    if (t.caseId) {
      const c = s.cases.find((x) => x.id === t.caseId)
      check(c?.hold)
      delete c.hold
    } else if (t.job) {
      const e = b.entries[t.job]
      e.notes.unshift(s.date + ' · 会议决定 · ' + t.reason)
    } else
      b.jobs.unshift({
        id,
        title: text.max(100).parse(d.title),
        org: t.owner!,
        owner: actors[t.owner!][0],
        due: future(d.date),
        source: '会议决议',
        status: '待开始',
        detail: t.reason!,
        strategy: t.strategy,
        topic: t.id,
      })
    t.dispatched = true
    return
  }
  if (cmd === 'op.remind') {
    check(plan)
    const batch = z
      .array(z.object({ id: text, text }))
      .min(1)
      .max(100)
      .parse(d.batch)
    for (const item of batch) {
      const j = jobs.find((x) => x.id === item.id)
      check(j && !finished(j) && !pending(j) && j.status !== '待分派')
      const e = (b.entries[j.id] ??= blank())
      check(!e.mail.some((m) => m.date === s.date), '今天已催办，请勿重复发送')
      e.mail.unshift({ date: s.date, text: item.text, read: false })
      e.notes.unshift(s.date + ' · 林岚催办 · ' + j.owner)
    }
    return
  }
  if (cmd === 'op.clock') {
    check(plan || ceo)
    const day = future(d.date)
    check(day > s.date && day <= '2026-12-31' && !s.closed, '请选择本年度更晚的日期')
    s.date = day
    return
  }
  const j = jobs.find((x) => x.id === d.id)
  check(j && j.status !== '待分派')
  const mine = j.org === role,
    e = (b.entries[j.id] ??= blank())
  function log(msg: string) {
    e.notes.unshift(s.date + ' · ' + actors[role][0] + ' · ' + msg)
  }
  if (cmd === 'op.read') {
    check(mine)
    e.mail.forEach((m) => (m.read = true))
    return
  }
  const local = b.jobs.find((x) => x.id === j.id)
  check(!finished(j))
  if (cmd === 'op.review') {
    check(plan && local && pending(j))
    local.status = d.accept ? (j.source === '月度报送' ? '已核验' : '已验收') : '退回'
    log(local.status + ' · ' + text.parse(d.note))
    if (local.cycle && d.accept) {
      const next = new Date(j.due)
      next.setUTCMonth(next.getUTCMonth() + 1, 1)
      next.setUTCDate(
        Math.min(
          +j.due.slice(-2),
          new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate(),
        ),
      )
      const day = next.toISOString().slice(0, 10)
      b.jobs.push({
        ...j,
        id,
        due: day,
        title: j.title.replace(/\d+ 月滚动/, +day.slice(5, 7) + ' 月滚动'),
        status: '未报',
        detail: '提交下一期材料。' + j.detail,
      })
    }
    return
  }
  check(!pending(j))
  switch (cmd) {
    case 'op.feedback':
      check(mine && local && !e.blocked && !e.extension)
      local.status = j.source === '月度报送' ? '已报' : '待验收'
      log('提交交付物 · ' + text.parse(d.note))
      break
    case 'op.delay':
      check(mine && !e.extension && future(d.date) > due(s, j))
      e.extension = date.parse(d.date)
      log('申请延期至 ' + e.extension + ' · ' + text.parse(d.note))
      break
    case 'op.extend':
      check(plan && e.extension)
      if (d.accept) e.due = e.extension
      log((d.accept ? '同意延期至 ' : '驳回延期至 ') + e.extension)
      delete e.extension
      break
    case 'op.block':
      check(mine && !e.blocked && !j.parent)
      e.blocked = text.parse(d.note)
      log('受阻 · ' + e.blocked)
      break
    case 'op.coordinate':
      check(plan && e.blocked && !e.child)
      b.jobs.unshift({
        id,
        parent: j.id,
        title: text.parse(d.title),
        org: org(),
        owner: text.parse(d.owner),
        due: future(d.date),
        source: '协同任务',
        status: '待开始',
        detail: e.blocked,
        strategy: j.strategy,
      })
      e.child = id
      log('创建协同任务 · ' + d.owner)
      break
    case 'op.resume':
      check(
        mine && e.blocked && (!e.child || jobs.some((x) => x.id === e.child && finished(x))),
        '请先验收协同任务',
      )
      delete e.blocked
      delete e.child
      log('确认恢复 · ' + text.parse(d.note))
      break
    case 'op.escalate': {
      check(plan && !e.escalated)
      const r = delay(s)
      b.topics.unshift({
        id,
        job: j.id,
        kind: '协调',
        strategy: j.strategy,
        meeting: meetings[1],
        title: '协调 · ' + j.title,
        date: s.date,
        detail:
          (e.blocked || j.detail) +
          '。' +
          (r?.active && j.id === r.id ? '延期一个月预计少改善 ' + r.diff + ' 万元。' : '') +
          text.parse(d.note),
      })
      e.escalated = id
      log('升级至专题协调会')
      break
    }
    default:
      throw Error('未识别操作')
  }
}
export function followup(s: State, t: Topic, id: string) {
  if (t.job) s.board.entries[t.job].escalated = id
  s.board.topics.unshift({
    ...t,
    id,
    date: t.review || todayPlus(s.date, 7),
    title: '复议 · ' + t.title,
    detail: t.reason + '。' + t.detail,
    result: undefined,
    reason: undefined,
    previous: t.id,
    decided: undefined,
    review: undefined,
  })
}
export function addProposal(s: State, caseId: string) {
  const c = s.cases.find((x) => x.id === caseId)!
  s.board.topics.unshift({
    options: structuredClone(c.submitted),
    basis: c.verified,
    id: 'proposal-' + s.board.topics.length,
    caseId,
    title: '是否批准 A 公司利润改善方案？',
    meeting: meetings[0],
    kind: '决策',
    strategy: profit,
    date: s.date,
    detail: '比较分月实施与集中赶工的收益和交付风险，确定采购、销售及合同调整计划。',
  })
}
