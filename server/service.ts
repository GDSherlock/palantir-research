import { reportScopeSchema } from './agents'
import { report, explain, timeLabel, reportCaseId } from '../src/report'
import { addProposal, operate, redactBoard, followup } from './operations'
import { taskId, todayPlus } from '../src/operations'
import { z } from 'zod'
import {
  actors,
  book,
  combine,
  fmt,
  member,
  months,
  orgs,
  presets,
  receiptData,
  measures,
  row,
  simulate,
  template,
  weights,
  supported,
  type State,
} from '../src/domain'
import { seed, six, scan, publish, investigate, log } from './investigate'
const txt = z.string().trim().min(1).max(1200),
  date = z.iso.date(),
  pos = z.int().min(0).max(10000000),
  idx = z.int().min(0).max(2)
const three = <T extends z.ZodType>(t: T) => z.array(t).length(3)
const option = z.object({
  name: txt,
  gross: three(pos),
  cost: three(pos),
  on: three(z.boolean()).refine((a) => a.some(Boolean)),
  start: three(z.int().min(8).max(13)),
  pressure: pos,
  overlap: pos,
})
const input = z.object({ r: pos, c: pos, e: pos })
const rules = z.object({
  orgs: z
    .array(z.enum(['A', 'B', 'C', 'D']))
    .min(1)
    .max(4)
    .refine((a) => new Set(a).size === a.length),
  drop: pos.min(1),
  percent: z.number().min(0).max(100),
  major: z.int().min(1).max(100),
  budget: z.number().min(1).max(100),
  yoy: z.number().min(1).max(100),
  trend: pos.min(1),
  opportunity: pos.min(1),
  dupont: z.boolean(),
})
const allowed = (x: unknown, msg = '当前身份或事项状态不允许此操作') => {
  if (!x) throw new Error(msg)
}
function submitted(s: State, org: string, fields: unknown, cutoff: number) {
  const { r, c, e } = input.parse(fields),
    ytd = combine(s.actual[org].slice(24, 24 + cutoff))
  allowed(r >= ytd.r && c >= ytd.c && e >= ytd.e, '全年明细不能低于已关账累计')
  return row(r, c, e)
}
export function project(state: State, role: string) {
  const s = structuredClone(state)
  s.role = role
  if (member(role)) {
    delete s.discovery
    const only = <T>(obj: Record<string, T>) => ({ [role]: obj[role] })
    s.versions = s.versions.map(only)
    s.actual = only(s.actual)
    s.assets = only(s.assets)
    s.prior = only(s.prior)
    s.budget = only(s.budget)
    s.targets = only(s.targets)
    s.draft = only(s.draft)
    if (s.closed) s.closed = only(s.closed)
    if (role !== 'D') s.quality = ''
    if (role !== 'A') s.claim = false
    s.scan = '本单位数据'
    s.rules.orgs = [role]
    s.cases = s.cases
      .filter((c) => c.org === role && c.type !== '线索')
      .map((c) => {
        delete c.share
        delete c.groupChange
        delete c.submitted
        c.options = []
        c.signals = c.signals.filter((x) => !x.startsWith('R7'))
        c.insights.forEach(
          (i) =>
            (i.logs = i.logs.filter(
              (l) => !['rank_contributors', 'calculate_group_impact'].includes(l.tool),
            )),
        )
        c.history = c.history.filter(
          (h) => !h.includes('提审') && !h.includes('拒绝') && !h.includes('退回方案'),
        )
        return c
      })
    for (const c of s.cases) {
      if (c.hold) c.tasks = []
    }
    redactBoard(s, role)
  }
  return s
}
export function execute(s: State, role: string, cmd: string, data: Record<string, unknown>) {
  const d = data
  s.role = role
  const plan = role === 'plan',
    ceo = role === 'ceo'
  if (cmd.startsWith('op.')) {
    operate(s, role, cmd, d)
    return s
  }
  if (cmd === 'scene') {
    const scene = z.enum(['会前审议', '控费受阻', '年结复盘']).parse(d.scene)
    const x = seed()
    x.board.scene = scene
    const c = x.cases[0]
    const run = (role: string, cmd: string, args: object = {}) => execute(x, role, cmd, { id: c.id, ...args })
    run('plan', 'issue', { text: '请核查控费和理赔成本差异', due: '2026-07-03' })
    run('A', 'respond', {
      feedback: {
        note: '已核对保单和合同',
        parts: [8000, 5000, 2000, 3000],
        refs: ['O-17', 'Q-21', 'L-08', 'S-11'],
        proposal: '分月改善',
      },
    })
    run('plan', 'verify')
    run('plan', 'submit')
    if (scene !== '会前审议') {
      run('ceo', 'decide', { note: '分月执行，跟踪交付风险', index: 1, verdict: 'approve', meeting: true })
      run('plan', 'op.dispatch', { id: c.meeting })
      run('A', 'advance', { step: 'next', values: row(511400, 364500, 74700) })
      x.date = '2026-08-29'
      if (scene === '控费受阻')
        run('A', 'op.block', { id: taskId(c, 1), note: '审核完成，等待理赔确认赔案复核排程。' })
      else {
        x.date = '2026-09-30'
        for (const t of c.tasks) {
          run('A', 'task', {
            i: t.i,
            mode: 'report',
            note: '按期完成，附件已核对',
            finish: t.due,
            progress: 100,
          })
          run('plan', 'task', { i: t.i, mode: 'accept' })
        }
        run('A', 'advance', { step: 'close', values: row(511500, 364400, 74700) })
        for (const t of c.tasks) run('A', 'task', { i: t.i, mode: 'receipt' })
      }
    }
    x.board.backup = s.board.backup ?? s.rev
    return x
  }
  if (cmd === 'load') {
    const fresh = seed(z.int().min(1).max(presets.length).parse(d.preset), true)
    fresh.rev = s.rev
    fresh.rules = s.rules
    if (!d.pre && !fresh.quality) publish(fresh)
    return fresh
  }
  if (cmd === 'publish') {
    allowed(
      member(role) &&
        ((s.quality && role === 'D') || (!s.quality && role === 'A')) &&
        s.versions.length === 5,
    )
    const entry = submitted(s, role, d.values, 6)
    s.draft[role] = entry
    if (role === 'A') s.claim = d.claim === true
    s.quality = ''
    s.draft = book(s.draft)
    s.custom = orgs.some((o) => {
      const a = s.draft[o],
        b = six[o]
      return a.c !== b.c || a.r !== b.r || a.e !== b.e
    })
    publish(s)
    return s
  }
  if (cmd === 'rules') {
    allowed(plan)
    s.rules = rules.parse(d.rules)
    return s
  }
  if (cmd === 'reportCase') {
    const org = z.enum(['A', 'B', 'C', 'D']).parse(d.org)
    const q = reportScopeSchema.parse(d.scope)
    allowed((ceo || plan) && q.version === 6 && s.versions.length === 6)
    const scope = { ...q, line: q.line.split('-')[0] }
    const l = report(s, org, scope).find(scope.line)
    if (!l) throw Error('请选择有效指标')
    const id = reportCaseId(org, scope)
    if (s.cases.some((x) => x.id === id)) return s
    const a = s.versions[4],
      b = s.versions[5]
    const note = explain(s, org, scope).text
    const item: State['cases'][number] = {
      id,
      org,
      type: '线索',
      score: 0,
      title: l.name + '核查',
      at: s.date,
      status: 'review',
      signals: [timeLabel(q) + ' · 人工登记'],
      inputs: [a[org], b[org]],
      groupChange: b.集团.p - a.集团.p,
      share: '待核实',
      explanation: note,
      insights: [],
      history: [s.date + ' · ' + note],
      options: [],
      tasks: [],
    }
    s.cases.push(item)
    s.scan = 'V06 · 含人工登记，共 ' + s.cases.length + ' 项'
    return s
  }
  const c = s.cases.find((x) => x.id === d.id)
  if (!c) throw Error('请选择一个可处理的经营事项')
  const topic = s.board.topics.find((t) => t.caseId === c.id && !t.result)
  const mine = c.org === role
  const latest = c.insights.at(-1)
  switch (cmd) {
    case 'acceptLead':
      allowed(plan && c.type === '线索' && c.status === 'review')
      c.type = '风险'
      investigate(s, c)
      log(s, c, '接受探索线索')
      break
    case 'issue': {
      allowed(plan && c.status === 'review' && latest)
      const due = date.parse(d.due)
      allowed(due >= s.date, '截止日不能早于当前业务日')
      c.inquiry = { text: txt.parse(d.text), due }
      c.status = 'waiting'
      log(s, c, '下发核实单 · ' + c.inquiry.text + ' · ' + actors[c.org][0] + ' · ' + due)
      break
    }
    case 'respond': {
      allowed(mine && c.status === 'waiting')
      allowed(
        !s.board.entries[c.id]?.blocked && !s.board.entries[c.id]?.extension,
        '请先在企划督办处理延期或阻塞',
      )
      const f = z
        .object({
          note: txt,
          parts: z.array(z.int().min(-10000000).max(10000000)).length(4),
          refs: z.array(z.enum(['O-17', 'Q-21', 'L-08', 'S-11'])).max(4),
          proposal: z.string().max(1000),
          supplement: z.string().trim().max(300).optional(),
        })
        .parse(d.feedback)
      allowed(!f.supplement || (s.custom && mine && role === 'A'), '标准样本只支持登记对应的预设凭据')
      log(s, c, '提交反馈 · ' + f.note)
      investigate(s, c, f)
      break
    }
    case 'verify':
      allowed(plan && c.status === 'review' && latest?.consistent)
      c.verified = c.insights.length
      const parts = latest!.response!.parts
      c.options = [0, 1, 2].map((i) => {
        const q = template(i)
        // Suggested gross improvements are bounded by the identified exposure.
        q.gross = [
          Math.min(2000, Math.max(0, parts[0])),
          Math.min(1500, Math.max(0, parts[1] + parts[2])),
          Math.min(1000, Math.max(0, parts[3])),
        ]
        q.on = q.gross.map((x) => x > 0)
        if (!q.on.some(Boolean)) q.on[0] = true
        return q
      })
      c.status = 'ready'
      log(s, c, '人工核实 I' + c.verified + '，已关联三项措施')
      break
    case 'save':
      allowed((plan && c.status === 'ready') || (ceo && c.status === 'pending'))
      c.options.push(option.parse(d.option))
      allowed(c.options.length <= 30, '已达本轮方案数上限')
      if (ceo) {
        c.status = 'ready'
        if (topic)
          Object.assign(topic, {
            result: '退回补证',
            reason: '管理层修改另存并退回企划复核',
            decided: s.date,
          })
        log(s, c, '管理层修改另存并退回企划复核')
      } else log(s, c, '另存 ' + c.options.at(-1)!.name)
      break
    case 'submit':
      allowed(plan && c.status === 'ready' && s.versions.length === 6)
      c.submitted = structuredClone(c.options)
      addProposal(s, c.id)
      c.status = 'pending'
      log(s, c, '提审 ' + c.options.map((q) => q.name).join('、'))
      break
    case 'rework':
      allowed(plan && c.status === 'rejected')
      c.status = 'ready'
      log(s, c, '重新拟案')
      break
    case 'decide': {
      allowed(ceo && c.status === 'pending' && !c.decision && s.versions.length === 6)
      const note = txt.parse(d.note)
      if (topic) {
        topic.decided = s.date
        topic.reason = note
        topic.review = d.date
          ? date.refine((v) => v >= s.date, '日期不能早于业务日').parse(d.date)
          : todayPlus(s.date, 30)
        topic.owner = c.org
        if (d.verdict === 'defer') {
          topic.result = '暂缓决策'
          followup(s, topic, 'follow-' + s.board.topics.length)
          log(s, c, '暂缓 · ' + note)
          break
        }
        topic.result = d.verdict === 'approve' ? '批准执行' : d.verdict === 'return' ? '退回补证' : '拒绝'
        if (d.condition && d.verdict === 'approve') {
          topic.condition = txt.parse(d.condition)
          topic.result = '附条件批准'
        }
      }
      if (d.verdict === 'approve') {
        if (topic) {
          c.meeting = topic.id
          c.hold = d.meeting === true || !!topic.condition
          topic.dispatched = !c.hold
        }
        const q = c.submitted?.[z.int().min(0).parse(d.index)]
        if (!q) throw Error('情景无效，请刷新')
        if (topic) topic.selected = Number(d.index)
        const calc = simulate(q, c.inputs[1].p)
        c.decision = { option: q, note, at: s.date, insight: c.verified! }
        c.tasks = q.on.flatMap((on, i) =>
          on
            ? [
                {
                  i,
                  owner: measures[i][1],
                  due:
                    '2026-' +
                    String(q.start[i] - 1).padStart(2, '0') +
                    '-' +
                    [31, 31, 30, 31, 30, 31][q.start[i] - 8],
                  progress: 0,
                  status: '待开始',
                  target: calc.parts[i],
                  note: '',
                },
              ]
            : [],
        )
        c.status = 'executing'
        log(s, c, 'DEC-01 · 批准 ' + q.name + ' · ' + note + ' · 净目标 ' + fmt(calc.net))
      } else {
        allowed(d.verdict === 'return' || d.verdict === 'reject')
        c.status = d.verdict === 'return' ? 'ready' : 'rejected'
        log(s, c, (c.status === 'ready' ? '退回方案' : '拒绝') + ' · ' + note)
      }
      break
    }
    case 'task': {
      allowed(c.status === 'executing' || c.status === 'impact')
      const index = idx.parse(d.i)
      const t = c.tasks.find((t) => t.i === index)
      if (!t) throw Error('未找到执行任务')
      const entry = s.board.entries[taskId(c, index)]
      allowed(!c.hold && !entry?.blocked && !entry?.extension, '请先完成决议分派、解除阻塞或处理延期申请')
      if (d.mode === 'receipt') {
        allowed(
          mine &&
            s.closed &&
            t.status === '已验收' &&
            !t.receipt &&
            !c.evaluation &&
            !s.custom &&
            c.decision!.option.start[t.i] === [8, 9, 10][t.i],
          '仅标准生效月可匹配本组模拟凭据',
        )
        t.receipt = receiptData[t.i]
        log(s, c, '补交 ' + t.receipt.ref + ' · 累计支持净额 ' + fmt(supported(c.tasks)))
        break
      }
      if (d.mode === 'report') {
        allowed(mine && ['进行中', '待开始'].includes(t.status))
        t.progress = z.int().min(0).max(100).parse(d.progress)
        t.note = txt.parse(d.note)
        if (t.progress === 100) {
          t.finish = date.parse(d.finish)
          allowed(t.finish <= s.date && t.finish >= c.decision!.at, '实际完成日不在有效区间')
          t.status = '待验收'
        } else t.status = '进行中'
      } else {
        allowed(plan && t.status === '待验收' && (d.mode === 'accept' || d.mode === 'back'))
        if (d.mode === 'accept') t.status = '已验收'
        else {
          t.status = '进行中'
          t.note = txt.parse(d.note)
          delete t.finish
        }
      }
      if (c.tasks.every((t) => t.status === '已验收')) c.status = 'impact'
      log(s, c, measures[t.i][0] + ' · ' + t.status + ' · ' + t.note)
      break
    }
    case 'advance': {
      allowed(c.decision && !s.closed && ['executing', 'impact'].includes(c.status))
      if (d.step === 'next') {
        allowed(mine && s.versions.length === 6)
        const next = structuredClone(s.versions[5])
        for (const o of orgs) s.actual[o].push(s.actual[o][18])
        next[role] = submitted(s, role, d.values, 7)
        if (next[role].p !== 72200) s.custom = true
        s.versions.push(book(next))
        if (s.date < '2026-07-31') s.date = '2026-07-31'
        s.scan = 'V07 · 已更新效果跟踪'
        log(
          s,
          c,
          '发布 V07 · 年度利润 ' + fmt(next[role].p) + ' · 较 V06 ' + fmt(next[role].p - c.inputs[1].p, true),
        )
      } else if (d.step === 'close') {
        allowed(s.versions.length === 7 && mine && c.status === 'impact')
        const closed = structuredClone(s.versions[6])
        closed[role] = submitted(s, role, d.values, 7)
        if (closed[role].p !== 72400) s.custom = true
        s.closed = book(closed)
        for (const o of orgs) {
          const y = combine(s.actual[o].slice(24)),
            a = closed[o]
          s.actual[o].push(...months(row(a.r - y.r, a.c - y.c, a.e - y.e), weights.slice(7)))
        }
        s.date = '2026-12-31'
        log(s, c, '年结实际 ' + fmt(closed[role].p) + ' · 待核凭证')
      } else {
        allowed(s.versions.length === 7)
        const newDate = date.parse(d.date)
        allowed(newDate > s.date && newDate <= '2026-12-31', '请选择更晚的年度内日期')
        s.date = newDate
        log(s, c, '推进模拟时钟')
      }
      break
    }
    case 'evaluate':
      allowed(plan && s.closed && c.status === 'impact' && !c.evaluation)
      c.evaluation = txt.parse(d.note)
      log(s, c, '确认评价 · ' + c.evaluation)
      break
    case 'close':
      allowed(
        plan && ((c.status === 'impact' && c.evaluation) || c.status === 'review' || c.status === 'rejected'),
      )
      c.followup = txt.parse(d.note)
      c.status = 'closed'
      log(s, c, '结案 · ' + c.followup)
      break
    default:
      throw Error('未识别的操作')
  }
  return s
}
export function preview(s: State, r: unknown) {
  const test = structuredClone(s)
  test.rules = rules.parse(r)
  if (test.quality) throw Error('存在数据质量问题，请先核验')
  if (test.versions.length === 5) test.versions.push(test.draft)
  return scan(test).map(
    (c) => c.org + ' · ' + c.score + ' 分 · ' + c.signals.map((x) => x.split(' ')[0]).join(' / '),
  )
}
