import { explain, timeLabel } from '../src/report'
import { companies } from '../src/domain'
import { z } from 'zod'
import { evaluate } from '../src/evaluation'
import {
  agents,
  specialists,
  limits,
  defaults,
  catalog,
  type Settings,
  type Specialist,
  type Assessment,
  type Trace,
  type StreamEvent,
} from '../src/agents'
import {
  actors,
  describe,
  fmt,
  impact,
  keys,
  label,
  member,
  metrics,
  pct,
  stages,
  ver,
  type State,
} from '../src/domain'
import { assignments, days, delay, due, finished, pending, priority } from '../src/operations'
const configSchema = z
  .object({
    enabled: z.boolean(),
    inputs: z.array(z.string()).max(2),
    tools: z.array(z.string()).max(2),
    threshold: z.int().min(0).max(10000000),
    advice: z.boolean(),
    format: z.enum(['经营简报', '要点清单', 'JSON']),
    cite: z.boolean(),
  })
  .strict()
export const settingsSchema = z.record(z.enum(agents), configSchema).superRefine((cfg, ctx) => {
  for (const id of agents) {
    const a = cfg[id],
      available = catalog[id].tools
    if (
      a.threshold > limits[id] ||
      a.inputs.some((source) => !available.some((t) => t[2] === source)) ||
      a.tools.some((key) => !available.some((t) => t[0] === key && a.inputs.includes(t[2]))) ||
      (a.enabled && !a.tools.length)
    )
      ctx.addIssue({ code: 'custom', message: '检查数据源、工具和阈值', path: [id] })
  }
})
// Older installations stored three specialists before the evaluator was added.
export function readPublished(raw: string) {
  return settingsSchema.parse({ evaluation: defaults().evaluation, ...JSON.parse(raw) })
}
export const reportScopeSchema = z.object({
  month: z.int().min(1).max(12),
  version: z.int().min(1).max(12),
  period: z.int().min(0).max(2),
  tab: z.int().min(0).max(4),
  line: z.string().min(1).max(60),
})
export const questionSchema = z.object({
  reportScope: reportScopeSchema.optional(),
  question: z.string().trim().min(1).max(600),
  mode: z.enum(['auto', ...agents]).default('auto'),
  org: z.string().optional(),
  id: z.string().optional(),
  metric: z.enum(keys).default('p'),
  version: z.int().min(2).optional(),
  base: z.int().min(1).optional(),
})
type Question = z.infer<typeof questionSchema>
export function evaluating(q: Question) {
  return (
    q.mode === 'evaluation' ||
    (q.mode === 'auto' && /评估模型|评估.*agent|评估回答|模型表现|质量评估/i.test(q.question))
  )
}
function route(q: Question): Specialist[] {
  if (q.mode === 'evaluation' || evaluating(q)) return [...specialists]
  if (q.mode !== 'auto') return [q.mode]
  if (/综合|全流程|联合|协同分析/.test(q.question)) return [...specialists]
  const choices: Specialist[] = []
  if (/利润|预测|原因|下降|证据|依据|收入|成本|变化|异常|涨/.test(q.question)) choices.push('insight')
  if (/催|待办|任务|延期|阻塞|协调|执行|谁|进度|状态/.test(q.question)) choices.push('action')
  if (/会议|战略|决议|方案|批准|复盘|成效|目标|复议/.test(q.question)) choices.push('strategy')
  return choices
}
export function analyze(s: State, config: Settings, q: Question) {
  const requested =
    Object.keys(companies).find((k) => q.question.includes(companies[k])) ||
    q.question.match(/([A-D])\s*公司/i)?.[1].toUpperCase() ||
    (/集团/.test(q.question) ? '集团' : undefined)
  if (requested && !Object.hasOwn(s.prior, requested)) throw Error('当前身份只能查看本单位数据')
  const org = requested || (q.org && Object.hasOwn(s.prior, q.org) ? q.org : member(s.role) ? s.role : '集团')
  const c = s.cases.find((x) => x.org === org && x.id === q.id) || s.cases.find((x) => x.org === org)
  const v = q.version ?? s.versions.length,
    b = q.base ?? v - 1,
    k = q.metric
  if (v > s.versions.length || b >= v) throw Error('预测版本无效，请刷新页面')
  const scope = q.reportScope
  const modes = route(q)
  if (scope && !modes.length) modes.push('insight')
  const parts: { text: string; trace: Trace; assessment?: Assessment }[] = []
  for (const id of modes) {
    const cfg = config[id],
      spec = catalog[id],
      facts: string[] = [],
      tips: string[] = [],
      rules: string[] = []
    const trace: Trace = { agent: id, tools: [], sources: [], rule: '' }
    function use(tool: string) {
      const t = spec.tools.find((t) => t[0] === tool)
      if (!cfg.enabled || !t || !cfg.tools.includes(tool) || !cfg.inputs.includes(t[2])) return false
      trace.tools.push(t[1])
      return true
    }
    if (scope && use('variance')) {
      const context = org === q.org ? scope : { ...scope, line: 'p', tab: 0 }
      facts.push(explain(s, org, context).text)
      trace.sources.push(label(org) + ' ' + timeLabel(context))
      trace.next = { page: 10, org, title: '查看经营数据' }
    } else if (!scope && use('variance')) {
      const a = s.versions[b - 1][org],
        z = s.versions[v - 1][org],
        delta = z[k] - a[k],
        large = Math.abs(delta) >= cfg.threshold && delta !== 0
      facts.push(
        label(org) +
          '的' +
          metrics[k] +
          '从 ' +
          fmt(a[k]) +
          ' 到 ' +
          fmt(z[k]) +
          ' 亿元，变化 ' +
          fmt(delta, true) +
          ' 亿元。' +
          (k === 'p' ? describe(a, z) + '。' : ''),
      )
      trace.sources.push(label(org) + ' ' + ver(v) + ' / ' + ver(b))
      rules.push(
        '变动绝对值 ' +
          Math.abs(delta) +
          ' 万元，' +
          (large ? '达到' : '未达到') +
          '阈值 ' +
          cfg.threshold +
          ' 万元',
      )
      if (large) tips.push('优先核查大额变动及其业务凭据。')
      trace.next = { page: 1, org, title: '查看预测表' }
    }
    if ((!scope || (scope.version >= 6 && scope.period === 2)) && use('evidence')) {
      if (c) {
        const i = c.insights.at(-1)
        facts.push(
          'V06 调查 · ' +
            stages[c.status] +
            '。' +
            (c.verified
              ? '已核实：' + (i?.response?.note || '已确认业务说明')
              : '业务解释待核实。' + (i?.question || c.explanation)),
        )
        if (i?.response?.refs.length) facts.push('关联凭据 ' + i.response.refs.join('、') + '。')
        trace.sources.push(c.id + ' / I' + c.insights.length)
        trace.next = { page: 2, id: c.id, org, title: '查看事项证据' }
        if (!c.verified && c.status !== 'closed')
          tips.push('请 ' + actors[c.org][0] + ' 补充说明，由企划复核。')
      } else facts.push('当前范围没有关联的单项调查记录。')
    }
    if (use('queue')) {
      const list = assignments(s)
        .filter(
          (j) => !finished(j) && !pending(j) && j.status !== '待分派' && (org === '集团' || j.org === org),
        )
        .sort((a, b) => priority(s, a) - priority(s, b) || days(s, a) - days(s, b))
      const urgent = list.filter((j) => s.board.entries[j.id]?.blocked || days(s, j) <= cfg.threshold)
      const focus = urgent[0] || list[0]
      facts.push('待跟进 ' + list.length + ' 项，其中 ' + urgent.length + ' 项受阻、已逾期或临近到期。')
      for (const j of urgent.slice(0, 3)) {
        const entry = s.board.entries[j.id]
        facts.push(
          j.title +
            ' · ' +
            j.owner +
            '，承诺日 ' +
            due(s, j) +
            '。' +
            (entry?.blocked
              ? '受阻原因：' + entry.blocked
              : entry?.mail.some((m) => m.date === s.date)
                ? '今日已催办。'
                : ''),
        )
      }
      if (c && /谁|状态/.test(q.question))
        facts.push(
          label(org) +
            '事项' +
            stages[c.status] +
            '，当前联系人 ' +
            (c.status === 'waiting' ? actors[c.org][0] : c.status === 'pending' ? '顾衡' : '林岚') +
            '。',
        )
      rules.push('受阻优先，提前 ' + cfg.threshold + ' 天提醒')
      trace.sources.push('任务台账 / ' + s.date)
      if (focus) {
        trace.next = { page: 5, id: focus.id, title: '打开督办事项' }
        if (urgent.length)
          tips.push(
            s.board.entries[focus.id]?.blocked
              ? '先找前置任务负责人协调，再由主责人确认恢复。'
              : '请 ' + focus.owner + ' 反馈「' + focus.title + '」进展，发送前检查今日催办记录。',
          )
      }
    }
    if (use('delay')) {
      const r = delay(s)
      if (r && (org === 'A' || org === '集团')) {
        facts.push('控费若推迟一个月，预计少改善 ' + r.diff + ' 万元。该金额为情景差额。')
        trace.sources.push(r.id)
      } else facts.push('尚无可测算的已批控费措施。')
    }
    if (use('agenda')) {
      const topic = s.board.topics.find(
        (t) => !t.result && (org === '集团' || t.owner === org || (t.caseId === c?.id && !!c)),
      )
      const decision = c?.decision ? c : org === '集团' ? s.cases.find((x) => x.decision) : undefined
      if (decision?.decision)
        facts.push('批准方案 · ' + decision.decision.option.name + '。' + decision.decision.note)
      else if (!member(s.role))
        facts.push(topic ? '待议：' + topic.title + '（' + topic.meeting + '）。' : '当前范围暂无待议事项。')
      else facts.push('本单位暂无已批方案。')
      if (!member(s.role)) {
        trace.sources.push('会议台账')
        trace.next = { page: 6, id: decision?.meeting || topic?.id, title: '查看会议议题' }
      } else if (c?.decision) trace.sources.push(c.id)
    }
    if (use('review')) {
      const item = c?.decision ? c : org === '集团' ? s.cases.find((x) => x.decision) : undefined
      if (item && !item.hold) {
        const i = impact(s, item)
        facts.push(
          '已验收 ' +
            item.tasks.filter((t) => t.status === '已验收').length +
            ' / ' +
            item.tasks.length +
            ' 项。',
        )
        if (i.complete && i.calc.net > 0) {
          const low = i.amount * 100 < i.calc.net * cfg.threshold
          facts.push(
            '改善目标 ' +
              i.calc.net +
              ' 万元，凭据支持估计 ' +
              i.amount +
              ' 万元，目标覆盖 ' +
              pct(i.amount, i.calc.net) +
              '。',
          )
          rules.push('覆盖率' + (low ? '低于' : '达到') + cfg.threshold + '%')
          if (low) tips.push('提请复议，核对未兑现的改善金额。')
        } else facts.push('暂不能评价目标覆盖率，请核对净目标和结算凭据。')
        trace.sources.push(item.id + ' / 任务与效果')
        trace.next = member(s.role)
          ? { page: 4, title: '查看任务与效果' }
          : { page: 8, title: '查看战略复盘' }
      } else facts.push('暂无已分派的改善专项可供复盘。')
    }
    trace.rule = cfg.enabled ? [...rules, cfg.advice ? '输出行动建议' : '仅列事实'].join(' · ') : '已停用'
    if (!cfg.enabled) facts.push(spec.name + ' Agent 已停用。')
    const output = {
      事实: facts,
      ...(cfg.advice && tips.length ? { 建议: tips } : {}),
      ...(cfg.cite && trace.sources.length ? { 来源: trace.sources } : {}),
    }
    const text =
      cfg.format === 'JSON'
        ? JSON.stringify(output, null, 2)
        : [
            ...facts,
            ...(cfg.advice ? tips.map((x) => '建议：' + x) : []),
            ...(cfg.cite && trace.sources.length ? ['来源：' + trace.sources.join('、')] : []),
          ]
            .map((x) => (cfg.format === '要点清单' ? '• ' : '') + x)
            .join('\n')
    const assessment =
      cfg.enabled && config.evaluation.enabled
        ? evaluate(
            s,
            { org, b, v, k, id: q.id, daysAhead: config.action.threshold },
            id,
            text,
            config.evaluation,
          )
        : undefined
    parts.push({ text, trace, assessment })
  }
  return parts
}

export async function* stream(
  parts: ReturnType<typeof analyze>,
  version: number,
  signal: AbortSignal,
  reviewOnly = false,
) {
  const send = (data: StreamEvent) => JSON.stringify(data) + '\n'
  const reports = parts.flatMap((p) => (p.assessment ? [p.assessment] : []))
  if (reviewOnly) {
    const text = reports.length
      ? '本轮评估了 ' +
        reports.length +
        ' 个业务 Agent，' +
        reports.filter((r) => r.passed).length +
        ' 个达到通过线。展开评分查看逐项依据。'
      : '没有可评分结果，请确认评估器和业务 Agent 均已启用。'
    parts = [
      {
        text,
        trace: {
          agent: 'evaluation',
          tools: ['回答质量检查'],
          sources: reports.map((r) => r.name),
          rule: '按当前配置逐项匹配，未启用的 Agent 不参评',
        },
      },
    ]
  }
  if (!parts.length)
    yield send({ delta: '当前模拟助手支持经营变化、任务督办和战略复盘。试试“综合分析当前经营情况”。' })
  for (const [i, p] of parts.entries()) {
    if (signal.aborted) return
    yield send({ trace: p.trace, version })
    const content =
      (i ? '\n\n' : '') + (parts.length > 1 ? '【' + catalog[p.trace.agent].name + '】\n' : '') + p.text
    for (const delta of content.match(/.{1,4}/gsu) ?? []) {
      if (signal.aborted) return
      yield send({ delta })
      await new Promise<void>((resolve) => setTimeout(resolve, 35))
    }
  }
  yield send({ done: true, reports })
}
