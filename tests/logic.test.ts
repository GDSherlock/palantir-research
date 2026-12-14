import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seed } from '../server/investigate'
import { execute, project, preview } from '../server/service'
import { combine, impact, monthly, orgs, row, simulate, sum, template, type State } from '../src/domain'
const feedback = {
  note: '已更正',
  parts: [8000, 5000, 2000, 3000],
  refs: ['O-17', 'Q-21', 'L-08', 'S-11'],
  proposal: '分月执行',
}
function operate(s: State) {
  const id = s.cases[0]?.id
  return (role: string, cmd: string, args: object = {}) => execute(s, role, cmd, { id, ...args })
}
const inquiry = { due: '2026-07-03', text: '请核实本版成本' }
function pending() {
  const s = seed(),
    call = operate(s)
  call('plan', 'issue', inquiry)
  call('A', 'respond', { feedback })
  call('plan', 'verify')
  call('plan', 'submit')
  return { s, call, c: s.cases[0] }
}
const approval = { index: 1, note: '跟踪交期', verdict: 'approve' }
test('月度样本和集团合计与各版本年度利润一致', () => {
  const s = seed()
  assert.deepEqual(
    s.versions.map((v) => v.集团.p),
    [304000, 303000, 303000, 302000, 299000, 292000],
  )
  for (const o of [...orgs, '集团']) {
    for (let i = 1; i <= 6; i++) assert.deepEqual(combine(monthly(s, o, i)), s.versions[i - 1][o])
    if (o !== '集团') assert.deepEqual(combine(s.actual[o].slice(12, 24)), s.prior[o])
  }
  assert.equal(sum(orgs.map((o) => combine(s.actual[o].slice(24)).p)), 144000)
})
test('S01 · 同一 A 事项七条信号，正向机会独立，无提问自动调查', () => {
  const s = seed()
  assert.deepEqual(
    s.cases.map((c) => [c.org, c.score, c.type]),
    [
      ['A', 98, '风险'],
      ['C', 38, '机会'],
    ],
  )
  assert.equal(s.cases[0].signals.length, 7)
  assert.equal(s.cases[0].share, '88.89%')
  assert.match(s.cases[0].insights[0].logs[2].result, /成本贡献 -1.50/)
  assert.ok(s.cases[0].insights[0].question)
})
test('S02 · 改数触发背离须同时满足金额和净利率门槛', () => {
  const s = seed(2, true)
  operate(s)('A', 'publish', { values: row(510000, 363000, 72000) })
  assert.ok(!s.cases[0].signals.some((x) => x.startsWith('R6')))
  assert.ok(seed(2).cases[0].signals.some((x) => x.startsWith('R6')))
  const changed = seed(1, true)
  operate(changed)('A', 'publish', { values: row(510000, 363000, 75000), claim: true })
  assert.equal(changed.versions[5].集团.p, 294000)
  assert.match(changed.cases[0].insights[0].summary, /-1.30/)
})
test('S03 连降、S04 机会、S06 抵消、S09 无命中、S10 MAD 离群', () => {
  assert.deepEqual(
    seed(3).cases[0].signals.map((x) => x.slice(0, 2)),
    ['R2', 'R4'],
  )
  assert.equal(seed(4).cases[0].org, 'C')
  assert.equal(seed(6).cases[0].groupChange, 0)
  assert.ok(seed(6).cases.some((c) => c.org === 'A' && c.signals.some((x) => x.includes('总量掩盖'))))
  assert.deepEqual(seed(9).cases, [])
  assert.match(seed(10).cases[0].signals[0], /R5.*6.19/)
})
test('S05 缺项隔离、越权禁止、修正一次发布', () => {
  const s = seed(5),
    call = operate(s),
    args = { values: row(300000, 220000, 41000) }
  assert.equal(s.cases.length, 0)
  assert.equal(s.versions.length, 5)
  assert.throws(() => call('A', 'publish', args))
  assert.throws(() => call('D', 'publish', { values: { r: 300000, e: 41000 } }))
  call('D', 'publish', args)
  assert.equal(s.versions[5].集团.p, 292000)
  assert.throws(() => call('D', 'publish', args))
})
test('S07 缺少报价单阻止确认，复查追加 I2/I3', () => {
  const s = seed(7),
    call = operate(s),
    c = s.cases[0],
    old = structuredClone(c.insights[0])
  call('plan', 'issue', inquiry)
  call('A', 'respond', {
    feedback: { ...feedback, parts: [8000, 0, 2000, 3000], refs: ['O-17', 'S-11', 'L-08'] },
  })
  assert.match(c.insights[1].question, /0.50/)
  assert.throws(() => call('plan', 'verify'))
  call('plan', 'issue', inquiry)
  call('A', 'respond', { feedback })
  assert.throws(() => call('A', 'verify'))
  call('plan', 'verify')
  assert.equal(c.verified, 3)
  assert.deepEqual(c.insights[0], old)
})
test('S08 只有人工接受线索后执行调查，规则试跑无副作用', () => {
  const s = seed(8),
    call = operate(s),
    c = s.cases[0]
  assert.equal(c.type, '线索')
  assert.equal(c.insights.length, 0)
  assert.deepEqual(preview(s, { ...s.rules, orgs: ['A'] }), [])
  assert.equal(c.insights.length, 0)
  call('plan', 'acceptLead')
  assert.equal(c.insights.length, 1)
})
test('情景去重、推迟、禁用、次年及逐月分配尾差', () => {
  assert.deepEqual(
    [0, 1, 2].map((i) => simulate(template(i), 70000).net),
    [2200, 3000, 3600],
  )
  const q = template()
  q.start[1] = 10
  assert.equal(simulate(q, 70000).value, 72300)
  q.on[1] = false
  assert.equal(simulate(q, 70000).net, 2300)
  q.start = [13, 13, 13]
  assert.equal(simulate(q, 70000).net, -300)
  q.start = [8, 8, 8]
  q.gross[0] = 2002
  assert.equal(sum(simulate(q, 70000).calendar[0]), 2002)
})
test('成员可见范围、退回、拒绝及重复审批保护', () => {
  const { s, c, call } = pending()
  const a = project(s, 'A')
  assert.deepEqual(Object.keys(a.versions[5]), ['A'])
  assert.equal(a.cases[0].share, undefined)
  assert.equal(a.cases.length, 1)
  assert.ok(!JSON.stringify(a.cases).includes('集团净变动'))
  assert.throws(() => call('plan', 'decide', approval))
  call('ceo', 'decide', { ...approval, verdict: 'return' })
  assert.equal(c.tasks.length, 0)
  call('plan', 'submit')
  call('ceo', 'decide', { ...approval, verdict: 'reject' })
  assert.equal(c.tasks.length, 0)
  call('plan', 'rework')
  call('plan', 'submit')
  call('ceo', 'decide', approval)
  assert.throws(() => call('ceo', 'decide', approval))
  assert.equal(c.tasks.length, 3)
})
test('观察、实际、支持净额与未解释额分开，补交不改完成日期', () => {
  const { s, call, c } = pending()
  call('ceo', 'decide', approval)
  call('A', 'advance', { step: 'next', values: row(511400, 364500, 74700) })
  assert.equal(impact(s, c).latest, 72200)
  assert.equal(impact(s, c).obs, undefined)
  call('plan', 'advance', { date: '2026-09-30' })
  for (const t of c.tasks) {
    call('A', 'task', { mode: 'report', i: t.i, progress: 100, note: '已实施', finish: t.due })
    call('plan', 'task', { mode: 'accept', i: t.i })
  }
  call('A', 'advance', { step: 'close', values: row(511500, 364400, 74700) })
  for (const t of c.tasks) call('A', 'task', { mode: 'receipt', i: t.i })
  assert.throws(() => call('A', 'task', { mode: 'receipt', i: 0 }))
  const value = impact(s, c)
  assert.equal(value.amount, 1600)
  assert.equal(value.obs! - value.ref - value.amount, 1300)
  assert.equal(s.closed!.集团.p, 294400)
  assert.equal(c.tasks[1].finish, '2026-08-31')
  assert.deepEqual(combine(s.actual.A.slice(24)), s.closed!.A)
  assert.throws(() => call('plan', 'close', { note: '未复核' }))
})

import { selectEvidence } from '../server/provider'
test('模型适配边界仅允许引用已读取证据，拒绝虚构数值和写操作', async () => {
  const c = seed().cases[0],
    model = '测试替身'
  assert.deepEqual(
    await selectEvidence(c, {
      model,
      next: async ({ evidence }) =>
        evidence.length
          ? { kind: 'cite', tools: ['decompose_profit'] }
          : { kind: 'read', tool: 'decompose_profit' },
    }),
    { model, tools: ['decompose_profit'] },
  )
  for (const bad of [
    { kind: 'read', tool: 'approve' },
    { kind: 'cite', tools: ['decompose_profit'] },
    { kind: 'cite', tools: ['decompose_profit'], amount: 920 },
  ]) {
    await assert.rejects(selectEvidence(c, { model, next: async () => bad }))
  }
})
