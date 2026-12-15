import {
  stressCases,
  openingEquity,
  combine,
  fmt,
  label,
  months,
  orgs,
  spread,
  sum,
  ver,
  weights,
  type Key,
  type Row,
  type State,
} from './domain'

export const periods = ['月度经营', '年度累计', '全年预测']
export const reports = ['经营总览', '利润表', '资产负债表', '现金流量表', '业务指标']
export type Scope = { period: number; month: number; version: number; tab: number; line: string }
export const initialScope: Scope = { period: 2, month: 6, version: 6, tab: 0, line: 'p' }
export const timeLabel = (q: Scope) =>
  q.period === 2 ? 'FY26 ' + ver(q.version) : '2026 年 ' + (q.period ? '1–' : '') + q.month + ' 月'
export type Line = {
  id: string
  name: string
  values: number[]
  children: Line[]
  key: Key
  negative: boolean
  unit: string
  org?: string
  basis?: string
}
const products: Record<string, string[]> = {
  A: ['重疾险', '医疗险', '定期寿险', '年金险'],
  B: ['车险', '财产险', '责任险', '意外险'],
  C: ['个人住房贷款', '消费贷款', '小微贷款', '对公贷款'],
  D: ['投资业务', '科技服务', '其他服务', '合并调整'],
}
const names: Record<string, string[]> = {
  A: ['保险服务收入', '投资收益', '其他收入', '保险服务费用', '分出再保险费用', '其他业务成本'],
  B: ['保费收入', '投资收益', '其他收入', '保险赔付', '再保支出', '理赔管理成本'],
  C: ['贷款利息收入', '手续费收入', '投资收益', '存款利息支出', '信用减值损失', '其他资金成本'],
  D: ['投资收入', '服务收入', '其他收入', '服务成本', '资金成本', '其他成本'],
}
const split = (v: number[], w: number[]) => {
  const columns = v.map((x) => spread(x, w))
  return w.map((_, i) => columns.map((col) => col[i]))
}
const total = (lines: Line[]) => lines[0].values.map((_, i) => sum(lines.map((l) => l.values[i])))
function line(
  id: string,
  name: string,
  values: number[],
  key: Key = 'p',
  children: Line[] = [],
  negative = key === 'c' || key === 'e',
  unit = '亿元',
  basis?: string,
): Line {
  return { id, name, values, key, children, negative, unit, basis }
}
export const display = (x: Line, n: number) =>
  x.unit === '亿元' ? fmt(n) : x.unit === '%' ? (n / 100).toFixed(2) + '%' : n.toLocaleString('zh-CN')
export const adverse = (l: Line) => (l.negative ? l.values[0] > l.values[1] : l.values[0] < l.values[1])
export function flatten(lines: Line[]): Line[] {
  return lines.flatMap((x) => [x, ...flatten(x.children)])
}
export const actualCount = (s: State, o: string) => s.actual[o === '集团' ? 'A' : o].length - 24
function books(s: State, o: string, q: Scope) {
  const history = s.actual[o],
    m = q.month
  const pick = (a: Row[], end: number) => combine(a.slice(end - (q.period === 1 ? m : 1), end))
  const budget = months(s.budget[o], weights)
  if (q.period === 2)
    return [s.versions[q.version - 1][o], s.budget[o], s.versions[Math.max(0, q.version - 2)][o], s.prior[o]]
  return [pick(history, 24 + m), pick(budget, m), pick(history, 23 + m), pick(history, 12 + m)]
}
function company(s: State, o: string, q: Scope) {
  const rows = books(s, o, q),
    vec = (k: Key) => rows.map((x) => x[k])
  const r = vec('r'),
    c = vec('c'),
    e = vec('e'),
    p = vec('p')
  const n = names[o],
    bank = o === 'C',
    insurance = o === 'A' || o === 'B'
  const parts = (id: string, v: number[], k: Key, labels: string[], w: number[], detail = false): Line[] => {
    const cols = split(v, w)
    return labels.map((name, i) =>
      line(
        id + i,
        name,
        cols[i],
        k,
        detail ? parts(id + i + '.', cols[i], k, products[o], [42, 28, 18, 12]) : [],
      ),
    )
  }
  // Attribute a V06 stress to its business line, keeping the other lines at V05.
  const stress = stressCases[s.preset - 11]
  const targeted = q.period === 2 && q.version === 6 && stress?.org === o
  function allocate(lines: Line[], target: number, delta: number) {
    lines.forEach((l, i) => {
      l.values[0] = l.values[2] + (i === target ? delta : 0)
      l.children = parts(l.id + '.', l.values, l.key, products[o], [42, 28, 18, 12])
    })
  }
  const income = line('r', '营业收入', r, 'r', parts('r', r, 'r', n.slice(0, 3), [78, 16, 6], true))
  const costs = parts('c', c, 'c', n.slice(3), [78, 16, 6], true)
  if (targeted) {
    allocate(income.children, 0, r[0] - r[2])
    allocate(costs, s.preset === 18 ? 1 : 0, c[0] - c[2])
  }
  if (insurance) {
    const [claims, service] = split(costs[0].values, [90, 10])
    if (targeted) {
      service[0] = service[2]
      claims[0] = costs[0].values[0] - service[0]
    }
    costs[0].children = [
      line('claims', '赔付支出', claims, 'c', parts('claim', claims, 'c', products[o], [42, 28, 18, 12])),
      line('handling', '理赔服务费', service, 'c'),
    ]
  }
  const cost = line('c', '营业成本', c, 'c', costs)
  const expense = line(
    'e',
    '期间费用',
    e,
    'e',
    parts('e', e, 'e', ['销售费用', '管理费用', '技术服务费'], [45, 40, 15], true),
  )
  const profit = line(
    'p',
    '净利润',
    p,
    'p',
    [],
    false,
    '亿元',
    '营业收入 − 营业成本 − 期间费用，其他影响按零处理',
  )
  // Simplified stock bridge. Monthly flows accumulate to the same closing balances as YTD.
  const priorProfit = (end: number) => sum(s.actual[o].slice(24, end).map((x) => x.p))
  const accumulated =
    q.period === 2
      ? p
      : [
          priorProfit(24 + q.month),
          combine(months(s.budget[o], weights).slice(0, q.month)).p,
          q.month === 1 ? s.prior[o].p : priorProfit(23 + q.month),
          combine(s.actual[o].slice(12, 12 + q.month)).p,
        ]
  const start = s.assets[o],
    assets = accumulated.map((x) => start + x),
    debt = p.map(() => start - openingEquity(s, o)),
    equity = accumulated.map((x) => openingEquity(s, o) + x)
  const block = (id: string, name: string, v: number[], labels: string[], k: Key = 'p') =>
    line(id, name, v, k, parts(id, v, k, labels, bank && id === 'debt' ? [82, 12, 1, 5] : [4, 3, 2, 1]))
  const cash = accumulated.map((x) => Math.round(start * 0.2) + x)
  const balance = [
    line('assets', '资产合计', assets, 'p', [
      line('cash', '货币资金', cash),
      block(
        'investment',
        bank ? '贷款及投资资产' : '投资资产',
        assets.map((x, i) => x - cash[i]),
        bank ? ['零售贷款', '公司贷款', '债券', '其他资产'] : ['债券', '权益类投资', '定期存款', '其他资产'],
      ),
    ]),
    block('debt', '负债合计', debt, [
      bank ? '客户存款' : insurance ? '保险合同负债' : '应付账款',
      '应付债券',
      '应付职工薪酬',
      '其他负债',
    ]),
    block('equity', '所有者权益合计', equity, ['实收资本', '资本公积', '盈余公积', '未分配利润']),
  ]
  // Keep paid-in capital and reserves fixed. Only retained earnings move.
  const capital = balance[2].children
  const fixed = spread(openingEquity(s, o), [4, 3, 2, 1])
  capital.forEach((l, i) => {
    l.values = accumulated.map((x) => fixed[i] + (i === 3 ? x : 0))
  })
  const cashflow = [
    line(
      'operating',
      '经营活动现金流量净额',
      p,
      'p',
      [
        block('in', '经营现金流入', r, ['业务回款', '投资回款', '服务收款', '其他回款'], 'r'),
        block(
          'out',
          '经营现金流出',
          c.map((x, i) => x + e[i]),
          ['业务支出', '人员支出', '服务支出', '其他支出'],
          'c',
        ),
      ],
      false,
      '亿元',
      '经营现金流入 − 经营现金流出',
    ),
    line(
      'invest',
      '投资活动现金流量净额',
      p.map(() => 0),
    ),
    line(
      'financing',
      '筹资活动现金流量净额',
      p.map(() => 0),
    ),
    line(
      'opening',
      '期初现金余额',
      cash.map((x, i) => x - p[i]),
    ),
    line('ending', '期末现金余额', cash),
  ]
  const ratio = (id: string, name: string, a: number[], b: number[], negative: boolean, basis: string) =>
    line(
      id,
      name,
      a.map((x, i) => (b[i] ? Math.round((x * 10000) / b[i]) : 0)),
      negative ? 'c' : 'p',
      [],
      negative,
      '%',
      basis,
    )
  const volume = income.children[0].values,
    paid = insurance ? costs[0].children[0].values : costs[0].values
  const indicators = [
    ratio('margin', '净利率', p, r, false, '净利润 / 营业收入'),
    ratio('rate', '费用率', e, r, true, '期间费用 / 营业收入'),
    ratio('roe', '期间权益回报率', p, equity, false, '期间净利润 / 期末权益，未年化'),
  ]
  if (insurance) indicators.push(ratio('loss', '赔付率', paid, volume, true, '赔付支出 / 保险业务收入'))
  if (o === 'A')
    indicators.push(
      line(
        'nbv',
        '新业务价值',
        p.map((x) => Math.round(x * 0.35)),
        'p',
        [],
        false,
        '亿元',
        '模拟净利润 × 35%',
      ),
      ratio(
        'nbvm',
        '新业务价值率',
        p.map((x) => Math.round(x * 0.35)),
        volume.map((x) => Math.round(x * 0.3)),
        false,
        '模拟新业务价值 / 新单保费（保险服务收入的 30%）',
      ),
      ratio(
        'surrender',
        '退保率',
        c.map((x) => Math.round(x * 0.04)),
        volume,
        true,
        '模拟退保金额（成本的 4%） / 保险服务收入',
      ),
    )
  if (o === 'B')
    indicators.push(
      ratio(
        'combined',
        '综合成本率',
        c.map((x, i) => x + e[i]),
        volume,
        true,
        '（营业成本 + 期间费用）/ 保费收入',
      ),
      line(
        'underwrite',
        '承保利润',
        volume.map((x, i) => x - c[i] - e[i]),
        'p',
        [],
        false,
        '亿元',
        '保费收入 − 营业成本 − 期间费用',
      ),
    )
  if (bank)
    indicators.push(
      ratio(
        'nim',
        '期间净息差',
        volume.map((x, i) => x - paid[i]),
        balance[0].children[1].values,
        false,
        '利息净收入 / 期末生息资产，未年化',
      ),
      ratio(
        'npl',
        '不良贷款率',
        costs[1].values.map((x) => Math.round(x * 1.1)),
        balance[0].children[1].values.map((x) => Math.round(x * 0.7)),
        true,
        '模拟不良余额（减值的 110%）/ 贷款余额',
      ),
      ratio(
        'fund',
        '期间存款成本率',
        paid,
        balance[1].children[0].values,
        true,
        '存款利息支出 / 期末客户存款，未年化',
      ),
    )
  const operatingMetrics = [
    ratio('costRate', '营业成本率', c, r, true, '营业成本 / 营业收入'),
    ratio('assetReturn', '期间资产回报率', p, assets, false, '期间净利润 / 期末资产，未年化'),
    ratio('leverage', '资产负债率', debt, assets, true, '期末负债 / 期末资产'),
    ratio('mix', n[0] + '占比', volume, r, false, n[0] + ' / 营业收入'),
    ratio('adminRate', '管理费用率', expense.children[1].values, r, true, '管理费用 / 营业收入'),
  ]
  if (bank)
    operatingMetrics.push(
      line(
        'interest',
        '利息净收入',
        volume.map((x, i) => x - paid[i]),
        'r',
        [],
        false,
        '亿元',
        '贷款利息收入 − 存款利息支出',
      ),
    )
  if (insurance)
    operatingMetrics.push(
      line(
        'retained',
        '扣除赔付后收入',
        volume.map((x, i) => x - paid[i]),
        'r',
        [],
        false,
        '亿元',
        '保险业务收入 − 赔付支出',
      ),
    )
  const dimensions = [
    products[o],
    ['华东', '华南', '华北', '其他区域'],
    bank ? ['网点', '手机银行', '合作机构', '直销'] : ['代理人', '银保', '直销', '合作渠道'],
    ['个人', '小微', '企业', '其他客群'],
  ]
  const business = dimensions.map((d, i) =>
    line(
      'dim' + i,
      ['产品', '区域', '渠道', '客群'][i] + '收入',
      r,
      'r',
      parts('dim' + i + '.', r, 'r', d, [42 - i * 3, 28, 18, 12 + i * 3]),
    ),
  )
  return {
    income,
    cost,
    expense,
    profit,
    balance,
    cashflow,
    indicators,
    business: [...operatingMetrics, ...business],
    dimensions,
  }
}
export function report(s: State, o: string, q: Scope) {
  if (
    !Object.hasOwn(s.prior, o) ||
    q.version < 1 ||
    q.version > s.versions.length ||
    q.month < 1 ||
    q.month > actualCount(s, o)
  )
    throw Error('无权查看或期间不可用')
  const group = o === '集团',
    ids = group ? orgs : [o],
    all = ids.map((x) => company(s, x, q))
  function merge(lines: Line[]): Line {
    if (!group) return lines[0]
    const root = lines[0]
    return {
      ...root,
      values: total(lines),
      children: lines.map((l, i) => ({
        ...l,
        id: root.id + '-' + ids[i],
        org: ids[i],
        name: label(ids[i]),
        children: [],
      })),
    }
  }
  const core = (['income', 'cost', 'expense', 'profit'] as const).map((k) => merge(all.map((x) => x[k])))
  const balance = all[0].balance.map((_, i) => merge(all.map((x) => x.balance[i])))
  const cashflow = all[0].cashflow.map((_, i) => merge(all.map((x) => x.cashflow[i])))
  const [r, c, e, p] = core
  const metrics = group
    ? [
        line(
          'roe',
          '期末权益回报率',
          p.values.map((x, i) => Math.round((10000 * x) / balance[2].values[i])),
          'p',
          [],
          false,
          '%',
          '净利润 / 期末权益，未年化',
        ),
        ...core,
      ]
    : [...all[0].indicators, ...all[0].business]
  const tabs = [
    [p, r, c, e, ...(group ? metrics.slice(0, 1) : all[0].indicators)],
    core,
    balance,
    cashflow,
    metrics,
  ]
  const find = (id: string) => flatten(tabs.flat()).find((l) => l.id === id)
  const cards = [
    p,
    ...(group
      ? [r, c, metrics[0]]
      : o === 'A'
        ? [incomeCard(), find('nbv')!, find('loss')!]
        : o === 'B'
          ? [incomeCard(), find('combined')!, find('underwrite')!]
          : o === 'C'
            ? [incomeCard(), find('nim')!, find('npl')!]
            : [r, c, e]),
  ]
  function incomeCard() {
    return r.children[0]
  }
  return { tabs, find, cards, dimensions: group ? [ids.map(label)] : all[0].dimensions }
}

export const reportCaseId = (org: string, q: Scope) =>
  ['REPORT', org, q.period, q.period === 2 ? 0 : q.month, q.line.split('-')[0]].join('-')
export const comparison = (q: Scope) =>
  q.period === 2 ? (q.version === 1 ? '首版' : ver(q.version - 1)) : q.period ? '上年同期' : '上月'
export function variance(l: Line, n: number) {
  return (n > 0 ? '+' : '') + (l.unit === '%' ? (n / 100).toFixed(2) + ' 个百分点' : fmt(n))
}
export function drivers(o: string, l: Line, q: Scope) {
  const idx = q.period === 1 ? 3 : 2
  const delta = l.values[0] - l.values[idx]
  if (l.children.length)
    return l.children.map((x, i) => ({
      name: x.name,
      value: (l.id === 'operating' && !x.org && i === 1 ? -1 : 1) * (x.values[0] - x.values[idx]),
    }))
  const labels = l.id.startsWith('claim')
    ? ['保单规模', '出险频率', '案均赔款']
    : o === 'C'
      ? ['业务规模', '利率变化', '客群结构']
      : ['业务规模', '单位金额', '业务结构']
  const values = spread(delta, [8, 2, 5])
  return labels.map((name, i) => ({ name, value: values[i] }))
}
export function explain(s: State, o: string, q: Scope) {
  const data = report(s, o, q),
    l = data.find(q.line)
  if (!l) throw Error('当前报表没有该指标')
  const idx = q.period === 1 ? 3 : 2
  const items =
    l.id === 'p' && o !== '集团'
      ? data.tabs[1]
          .slice(0, 3)
          .map((x, i) => ({ name: x.name, value: (i ? -1 : 1) * (x.values[0] - x.values[idx]) }))
      : drivers(o, l, q)
  if (q.period === 2 && q.version === 1)
    return {
      items: [],
      text:
        label(o) +
        ' · ' +
        timeLabel(q) +
        ' · ' +
        reports[q.tab] +
        '，' +
        l.name +
        '为 ' +
        display(l, l.values[0]) +
        '。首版无上版可比较。',
    }
  return {
    items,
    text:
      label(o) +
      ' · ' +
      timeLabel(q) +
      ' · ' +
      reports[q.tab] +
      '，' +
      l.name +
      '为 ' +
      display(l, l.values[0]) +
      (l.unit === '%' ? '' : ' 亿元') +
      '，较' +
      comparison(q) +
      '变化 ' +
      variance(l, l.values[0] - l.values[idx]) +
      '。' +
      (l.basis ? l.basis + '。' : '') +
      '模拟拆解（非因果结论）' +
      items.map((x) => x.name + ' ' + variance(l, x.value)).join('，') +
      '。',
  }
}
