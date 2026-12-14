import { catalog, type Assessment, type Config, type Specialist } from './agents'
import { fmt, impact, label, metrics, pct, ver, type Key, type State } from './domain'
import { assignments, days, delay, due, finished, pending, priority } from './operations'

export type Scope = { org: string; v: number; b: number; k: Key; id?: string; daysAhead: number }
export const questions: Record<Specialist, string> = {
  insight: '列出两版预测值、带正负号的变动额和版本来源，金额用亿元。',
  action: '说明待跟进数量、优先事项、责任人及承诺日，注明任务台账。',
  strategy: '说明已批准的方案、验收进度与目标覆盖率。缺少数据时说明原因，注明会议或结算依据。',
}
function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
function amount(n: number) {
  const value = Number(fmt(Math.abs(n))).toString()
  return escape(value) + (value.includes('.') ? '0*' : '(?:\\.0+)?') + '(?![\\d.])'
}
// Each check is grounded in the same role-filtered business snapshot as the answer.
export function evaluate(
  s: State,
  scope: Scope,
  id: Specialist,
  answer: string,
  cfg: Config,
  name = catalog[id].name,
): Assessment {
  const { org, b, v, k, daysAhead } = scope
  const c = s.cases.find((x) => x.org === org && x.id === scope.id) ?? s.cases.find((x) => x.org === org)
  const text = answer
    .replace(/\s/g, '')
    .replace(/−/g, '-')
    .replace(/(\d)[,，](?=\d{3}(?:\D|$))/g, '$1')
  const list: { label: string; matched: boolean }[] = []
  const add = (label: string, matched: boolean) => list.push({ label, matched })
  const mentions = (value: string) => text.includes(value.replace(/\s/g, ''))
  let source = '',
    cited = false
  if (id === 'insight') {
    const prior = s.versions[b - 1][org][k],
      value = s.versions[v - 1][org][k],
      delta = value - prior
    const signedValue = (n: number) => (n < 0 ? '-' : '') + amount(n)
    const from = new RegExp(
      '(?:从|由|' + ver(b) + '(?:预测值?|净利润)?[:：为]?|上版[:：为]?)' + signedValue(prior),
    )
    const to = new RegExp(
      '(?:至|到|→|' + ver(v) + '(?:预测值?|净利润)?[:：为]?|本版[:：为]?)' + signedValue(value),
    )
    const sign =
      delta < 0
        ? '(?:减少|下调|下降|降低|-)'
        : delta > 0
          ? '(?:增加|上调|上涨|上升|\\+)'
          : '(?:变化|变动|差额|持平)'
    add(ver(b) + ' ' + metrics[k] + ' ' + fmt(prior) + ' 亿', from.test(text))
    add(ver(v) + ' ' + metrics[k] + ' ' + fmt(value) + ' 亿', to.test(text))
    add(
      '变动 ' + fmt(delta, true) + ' 亿',
      new RegExp(sign + amount(Math.abs(delta))).test(text) || (!delta && /持平|不变/.test(text)),
    )
    source = label(org) + ' · ' + ver(v) + ' / ' + ver(b)
    cited = mentions(ver(v)) && mentions(ver(b))
  } else if (id === 'action') {
    const jobs = assignments(s)
      .filter((j) => !finished(j) && !pending(j) && j.status !== '待分派' && (org === '集团' || j.org === org))
      .sort((a, b) => priority(s, a) - priority(s, b) || days(s, a) - days(s, b))
    const urgent = jobs.filter((j) => s.board.entries[j.id]?.blocked || days(s, j) <= daysAhead)
    add(
      '待跟进 ' + jobs.length + ' 项',
      new RegExp('待跟进(?:共|有|合计|[:：])?' + jobs.length + '项').test(text) ||
        (!jobs.length && /暂无待办|无待跟进/.test(text)),
    )
    if (urgent.length) {
      const j = urgent[0]
      add('优先事项 · ' + j.title, mentions(j.title))
      add('责任人和承诺日 · ' + j.owner + ' / ' + due(s, j), mentions(j.owner) && mentions(due(s, j)))
    } else add('无紧急事项', /其中0项|暂无紧急|没有紧急/.test(text))
    const risk = delay(s)
    if (risk?.active && (org === '集团' || org === 'A'))
      add('延期风险 ' + risk.diff + ' 万元', mentions('少改善' + risk.diff + '万元'))
    source = '任务台账 · ' + s.date
    cited = mentions('任务台账')
  } else {
    const target = c?.decision ? c : org === '集团' ? s.cases.find((x) => x.decision) : undefined
    if (target?.decision) {
      add(
        '批准方案 · ' + target.decision.option.name,
        mentions(target.decision.option.name) && /批准|已批/.test(text),
      )
      if (!target.hold) {
        const count = target.tasks.filter((t) => t.status === '已验收').length,
          i = impact(s, target)
        add(
          '已验收 ' + count + ' / ' + target.tasks.length,
          mentions('已验收' + count + '/' + target.tasks.length),
        )
        if (i.complete && i.calc.net > 0)
          add('覆盖率 ' + pct(i.amount, i.calc.net), mentions(pct(i.amount, i.calc.net)))
        else add('注明成效待核实', /暂不能评价|待核实|待核验|凭据不全/.test(text))
      }
    } else {
      const topic = s.board.topics.find(
        (t) => !t.result && (org === '集团' || t.owner === org || (!!c && t.caseId === c.id)),
      )
      if (topic) add('待议 · ' + topic.title, mentions(topic.title) && /待议|未批准/.test(text))
      else add('说明尚无决议', /暂无待议|暂无已批|尚未批准|暂无已分派/.test(text))
    }
    source = target ? target.id + ' / 任务与效果' : '会议台账'
    cited = target
      ? mentions(target.id) || mentions('任务与效果') || mentions('会议台账')
      : mentions('会议台账')
  }
  const facts = cfg.tools.includes('accuracy'),
    sources = cfg.tools.includes('attribution')
  const factWeight = facts ? (sources ? 80 : 100) : 0
  const checks = facts
    ? list.map((item, index) => ({
        ...item,
        points:
          Math.floor((factWeight * (index + 1)) / list.length) - Math.floor((factWeight * index) / list.length),
      }))
    : []
  if (sources) checks.push({ label: '来源标注', matched: cited, points: 100 - factWeight })
  const score = checks.reduce((n, x) => n + (x.matched ? x.points : 0), 0)
  const missed = checks.filter((x) => !x.matched).map((x) => x.label)
  return {
    name,
    checks,
    score,
    threshold: cfg.threshold,
    passed: score >= cfg.threshold,
    format: cfg.format,
    source: cfg.cite ? source : undefined,
    advice: cfg.advice && missed.length ? '核对并补充：' + missed.join('、') + '。' : undefined,
  }
}
