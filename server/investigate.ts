import { initialBoard } from '../src/operations'
import {
  actors,
  openingEquity,
  book,
  bridge,
  describe,
  fmt,
  label,
  money,
  months,
  orgs,
  pct,
  row,
  sum,
  stressCases,
  weights,
  type Case,
  type State,
  type ResponseData,
  type Call,
} from '../src/domain'

const sheet = (cells: number[][]) =>
  book(Object.fromEntries(cells.map(([r, c, e], i) => [orgs[i], row(money(r), money(c), money(e))])))
const fy24 = sheet([
  [46, 32, 6.5],
  [68, 48, 8.5],
  [37, 26, 5.5],
  [29, 21.5, 4],
])
const fy25 = sheet([
  [48, 33, 7],
  [70, 49, 9],
  [38, 27, 5],
  [30, 22, 4],
])
const budget = sheet([
  [52, 36, 7.6],
  [72, 50.5, 9.2],
  [40, 28, 5.7],
  [31, 22.8, 4.2],
])
const five = sheet([
  [50, 35, 7.2],
  [70, 49, 9.1],
  [40, 28, 5.7],
  [30, 22, 4.1],
])
export const six = sheet([
  [51, 36.5, 7.5],
  [70, 49.1, 9.1],
  [41, 28.8, 5.7],
  [30, 22, 4.1],
])
const versions = [
  [8.2, 12.1, 6.1, 4],
  [8.1, 12, 6.2, 4],
  [8.2, 12, 6.2, 3.9],
  [8, 12, 6.3, 3.9],
].map((v) =>
  book(
    Object.fromEntries(
      orgs.map((o, i) => {
        const { r, e } = five[o]
        return [o, row(r, r - e - money(v[i]), e)]
      }),
    ),
  ),
)
export function seed(preset = 1, pre = false): State {
  const draft = structuredClone([1, 5, 6].includes(preset) ? six : five)
  if (preset === 2) draft.A = row(510000, 364000, 72000)
  if (preset === 3) draft.A = row(500000, 351500, 72000)
  if (preset === 4) draft.C = six.C
  if (preset === 6) draft.C = row(420000, 291000, 57000)
  if (preset === 7) draft.A = six.A
  if (preset === 8) draft.B = row(700000, 491800, 89200)
  const stress = stressCases[preset - 11]
  if (stress) {
    const a = five[stress.org]
    draft[stress.org] = row(a.r + stress.r, a.c + stress.c, a.e + stress.e)
  }
  const actual: State['actual'] = {}
  for (const o of orgs) {
    const last = months(fy25[o], weights, true)
    actual[o] = [...months(fy24[o], weights, true), ...last, ...last.slice(0, 6)]
  }
  if (preset === 10) actual.B[29] = row(63000, 48000, 8100)
  const state: State = {
    rev: 0,
    board: initialBoard(),
    run: globalThis.crypto.randomUUID(),
    date: '2026-06-30',
    role: 'ceo',
    preset,
    actual,
    versions: structuredClone([...versions, five]),
    prior: fy25,
    budget,
    targets: { A: 86000, B: 126000, C: 66000, D: 42000, 集团: 320000 },
    assets: { A: 400000, B: 600000, C: 6000000, D: 250000, 集团: 7250000 },
    cases: [],
    draft: book(draft),
    claim: [1, 5, 6, 7].includes(preset),
    quality: preset === 5 ? '其他业务及调整 · 营业成本缺失，V06 已隔离。请由 其他业务及调整补填。' : '',
    custom: false,
    scan: '待提交 V06',
    rules: {
      drop: 3000,
      percent: 5,
      budget: 8,
      yoy: 10,
      major: 75,
      trend: 5000,
      orgs: [...orgs],
      dupont: true,
      opportunity: 2000,
    },
  }
  if (!pre && !state.quality) publish(state)
  return state
}
export function publish(s: State) {
  s.versions.push(book(s.draft))
  s.cases = scan(s)
  s.scan = 'V06 · 扫描完成，发现 ' + s.cases.length + ' 项'
}
function median(x: number[]) {
  const v = x.sort((a, b) => a - b)
  return (v[Math.floor((v.length - 1) / 2)] + v[Math.floor(v.length / 2)]) / 2
}
function deviations(s: State, o: string) {
  const a = s.actual[o].slice(11, 30)
  return (['c', 'e'] as const).map((k) => {
    const pre = a
      .slice(0, -1)
      .filter((r) => r.r > 0)
      .map((r) => r[k] / r.r)
    const m = median(pre),
      mad = median(pre.map((v) => Math.abs(v - m))),
      v = a.at(-1)!,
      delta = v[k] / v.r - m
    return { m, delta, z: pre.length < 12 ? 0 : delta / Math.max(0.005, 1.4826 * mad) }
  })
}
export function scan(s: State) {
  const list: Case[] = [],
    r = s.rules,
    base = s.versions[4],
    cur = s.versions[5] ?? s.draft
  const gd = cur.集团.p - base.集团.p
  for (const org of r.orgs) {
    const a = base[org],
      b = cur[org],
      d = b.p - a.p,
      py = s.prior[org].p,
      bd = s.budget[org].p
    const total = sum(
      orgs
        .map((o) => cur[o].p - base[o].p)
        .filter((x) => x * d > 0)
        .map(Math.abs),
    )
    const signals: string[] = []
    const hist = [s.versions[2][org].p, s.versions[3][org].p, a.p, b.p]
    const trend = hist.every((x, i) => i === 0 || x < hist[i - 1]) && hist[0] - b.p >= r.trend
    if ((py - b.p) * 100 >= r.yoy * py)
      signals.push('R1 预测同比下降 ' + pct(py - b.p, py) + ' ≥ ' + r.yoy + '%')
    if ((bd - b.p) * 100 >= r.budget * bd)
      signals.push('R2 低于预算 ' + pct(bd - b.p, bd) + ' ≥ ' + r.budget + '%')
    if (-d >= r.drop && -d * 100 >= r.percent * a.p)
      signals.push('R3 预测下调 ' + fmt(-d) + ' 亿元，降幅 ' + pct(-d, a.p))
    if (d >= r.opportunity && d * 100 >= 3 * a.p)
      signals.push('R3 预测上调 ' + fmt(d) + ' 亿元，增幅 ' + pct(d, a.p))
    if (trend) signals.push('R4 连降三版，累计下降 ' + fmt(hist[0] - b.p))
    if (b.r - a.r >= 5000 && d <= -2000 && a.p / a.r - b.p / b.r >= 0.01)
      signals.push('R6 收入增加 ' + fmt(b.r - a.r) + '，利润下降 ' + fmt(-d))
    if (Math.abs(d) >= 3000 && Math.abs(d) * 2 >= total)
      signals.push(
        'R7 同向贡献占比 ' +
          pct(Math.abs(d), total) +
          (Math.abs(gd) * 100 <= base.集团.p ? ' · 总量掩盖' : ''),
      )
    const stress = stressCases[s.preset - 11]
    const claim = org === 'A' && s.claim
    if (claim && a.c !== b.c) signals.push('R8 成本持平声明与数据不符，差额 ' + fmt(b.c - a.c, true))
    const [cr, er] = deviations(s, org)
    let type: Case['type'] = d > 0 ? '机会' : '风险'
    if (cr.z >= 3.5 && cr.delta >= 0.02) {
      signals.push(
        'R5 成本率较前 18 月中位数高 ' + (cr.delta * 100).toFixed(2) + ' 个百分点，稳健分 ' + cr.z.toFixed(2),
      )
      if (signals.length === 1) type = '统计'
    }
    const gross = sum(bridge(a, b).map(Math.abs))
    if (
      !signals.length &&
      ((gross >= 3000 && Math.abs(d) * 5 <= gross) || (Math.abs(cr.z) >= 2 && Math.abs(er.z) >= 2))
    ) {
      type = '线索'
      signals.push(
        gross >= 3000
          ? '探索 · 贡献总波动 ' + fmt(gross) + '，抵消度 ' + pct(gross - Math.abs(d), gross)
          : '探索 · 成本率和费用率联合偏移',
      )
    }
    if (!signals.length) continue
    const score = Math.round(
      40 * Math.min(1, Math.abs(d) / 8000) +
        25 * Math.min(1, (Math.abs(d) * 10) / a.p) +
        20 * (total ? Math.abs(d) / total : 0) +
        (trend ? 15 : 0),
    )
    const c: Case = {
      id: 'CASE-' + org + '-26-01',
      org,
      type,
      score,
      majorThreshold: r.major,
      signals,
      inputs: [a, b],
      groupChange: gd,
      share: pct(Math.abs(d), total),
      at: s.date,
      title:
        stress?.org === org
          ? stress.name
          : type === '线索'
            ? '成本与费用抵消'
            : type === '统计'
              ? '月度成本率偏高'
              : d < 0
                ? '利润预测下调'
                : d > 0
                  ? '利润预测上调'
                  : '经营说明待核实',
      explanation:
        stress?.org === org
          ? '模拟假设 · ' + stress.name + '，需核对业务依据'
          : claim
            ? 'EX-01 · 财务说明称本版营业成本与上版持平'
            : org === 'C'
              ? 'EX-C · 可能有新增贷款，放款明细待核实'
              : '尚未提供业务说明',
      status: 'review',
      insights: [],
      history: [s.date + ' · V06 发布，归并 ' + signals.length + ' 条信号'],
      tasks: [],
      options: [],
    }
    if (type !== '线索') investigate(s, c)
    list.push(c)
  }
  return list.sort((a, b) => b.score - a.score)
}
export function log(s: State, c: Case, text: string) {
  c.at = s.date
  c.history.push(s.date + ' · ' + actors[s.role][0] + ' · ' + text)
}
export function investigate(s: State, c: Case, feedback?: ResponseData) {
  const [a, b] = c.inputs,
    o = c.org,
    logs: Call[] = []
  function tool(name: string, input: string, fn: () => string) {
    const t = performance.now(),
      result = fn()
    logs.push({ tool: name, input, result, ms: +(performance.now() - t).toFixed(3) })
    return result
  }
  const scope = label(o) + ' · FY26 · V05 → V06'
  tool('validate_data', scope, () =>
    [a, b].every((v) => v.r - v.c - v.e === v.p) ? '损益平衡，单位为亿元' : '数据阻断',
  )
  const delta = tool(
    'compare_forecast_versions',
    scope,
    () => fmt(a.p) + ' → ' + fmt(b.p) + '，变化 ' + fmt(b.p - a.p, true),
  )
  const bridgeText = tool(
    'decompose_profit',
    scope,
    () => describe(a, b) + '。残差 ' + fmt(b.p - a.p - sum(bridge(a, b))),
  )
  tool(
    'calculate_yoy_change',
    label(o) + ' · FY25 全年实际',
    () => fmt(b.p - s.prior[o].p, true) + '，' + pct(b.p - s.prior[o].p, s.prior[o].p),
  )
  tool(
    'calculate_budget_variance',
    label(o) + ' · FY26 预算',
    () => fmt(b.p - s.budget[o].p, true) + '，' + pct(b.p - s.budget[o].p, s.budget[o].p),
  )
  tool('get_metric_history', label(o) + ' · 2024.07 – 2026.06', () =>
    s.actual[o]
      .slice(6, 30)
      .map((v) => fmt(v.p))
      .join(' / '),
  )
  tool(
    'get_related_metrics',
    scope,
    () => '营业收入 ' + fmt(b.r) + ' − 营业成本 ' + fmt(b.c) + ' − 期间费用 ' + fmt(b.e),
  )
  if (s.rules.dupont)
    tool(
      'perform_dupont_analysis',
      scope,
      () =>
        '净利率 ' +
        pct(b.p, b.r) +
        '，周转率 ' +
        (b.r / s.assets[o]).toFixed(3) +
        '，权益乘数 ' +
        (s.assets[o] / openingEquity(s, o)).toFixed(2) +
        '，ROE ' +
        pct(b.p, openingEquity(s, o)),
    )
  tool('rank_contributors', '集团 · V05 → V06', () =>
    orgs
      .map((x) => ({ x, n: s.versions[5][x].p - s.versions[4][x].p }))
      .sort((a, b) => a.n - b.n)
      .map((x) => label(x.x) + ' ' + fmt(x.n, true))
      .join(' / '),
  )
  tool(
    'calculate_group_impact',
    '集团 · V05 → V06',
    () => '集团净变动 ' + fmt(c.groupChange!, true) + '，' + label(o) + ' 同向占比 ' + c.share,
  )
  if (c.type === '统计') tool('robust_cost_rate', '产险 · 2026.06 月实际', () => c.signals.join('，'))
  tool('retrieve_historical_cases', label(o) + ' · 已关闭', () =>
    o === 'A'
      ? 'HIST-01 · FY25 赔付偏高，曾复核医疗账单。仅供核查。'
      : o === 'C'
        ? 'HIST-02 · FY25 贷款组合改善，曾核实放款量。'
        : '无同类历史事项',
  )
  tool('retrieve_business_explanations', scope, () =>
    feedback
      ? feedback.note +
        ' · ' +
        feedback.refs.join(' / ') +
        (feedback.supplement ? ' · 模拟补充凭据 ' + feedback.supplement : '')
      : c.explanation,
  )
  let consistent = false,
    question = ''
  if (feedback) {
    const costDiff = b.c - a.c - sum(feedback.parts.slice(0, 3)),
      feeDiff = b.e - a.e - feedback.parts[3]
    const checks = feedback.parts.every(
      (v, i) => v === 0 || feedback.refs.includes(['O-17', 'Q-21', 'L-08', 'S-11'][i]),
    )
    const matchedAmounts = feedback.parts.every((v, i) => v === 0 || v === [8000, 5000, 2000, 3000][i])
    const sourceMatches = checks && matchedAmounts && b.r - a.r === 10000 && feedback.refs.includes('O-17')
    const supplement = !!feedback.supplement && feedback.supplement.trim().length >= 6
    consistent = !costDiff && !feeDiff && (sourceMatches || supplement) && o === 'A' && c.type === '风险'
    if (supplement)
      tool(
        'read_supplement',
        scope,
        () => '成员自报模拟补充凭据 · ' + feedback.supplement + '。待人工核对，替代原模拟单据。',
      )
    tool(
      'check_evidence',
      scope,
      () =>
        '成本未对平 ' +
        fmt(costDiff, true) +
        '，费用未对平 ' +
        fmt(feeDiff, true) +
        (consistent ? '，凭据匹配，待人工确认' : '，请补齐匹配的本单位凭证并核实收入差额'),
    )
    if (o !== 'A' || c.type !== '风险') question = '此场景请企划人工研判业务说明，记录结案意见或继续补问。'
    else if (!consistent)
      question =
        '请补充成本差额 ' +
        fmt(costDiff, true) +
        '、费用差额 ' +
        fmt(feeDiff, true) +
        ' 的明细，并核对对应单据及收入变化。'
  } else
    question = c.id.startsWith('REPORT-')
      ? '请核对登记指标和业务依据。' + c.explanation
      : o === 'C'
        ? '请核对贷款投放、存款利息和减值明细。'
        : c.type === '机会'
          ? '请核对贷款投放明细和本期改善的可持续性。'
          : c.type === '统计'
            ? '请核实 6 月实际控费成本和结算时点。'
            : '请核实营业成本变化 ' +
              fmt(b.c - a.c, true) +
              ' 的保单规模、案均赔款和出险率明细，并说明期间费用变化 ' +
              fmt(b.e - a.e, true) +
              ' 的合同依据。'
  if (question) tool('generate_investigation_task', label(o) + ' · 草拟未发送', () => question)
  const summary =
    c.type === '统计' ? c.signals[0] : '年度利润 ' + delta + '。' + bridgeText.split('。')[0] + '。'
  c.insights.push({ at: s.date, summary, logs, consistent, question, response: feedback })
  c.status = 'review'
  c.history.push(s.date + ' · Mock 自动调查 I' + c.insights.length + ' 完成 · ' + logs.length + ' 次工具调用')
}
