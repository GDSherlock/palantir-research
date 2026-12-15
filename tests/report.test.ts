import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seed } from '../server/investigate'
import { execute, project } from '../server/service'
import { analyze, questionSchema } from '../server/agents'
import { defaults } from '../src/agents'
import { initialScope, report, explain } from '../src/report'
import { combine, orgs, stressCases, sum } from '../src/domain'
test('四个经营视图逐月、累计、逐版与原账本及合并口径一致', () => {
  const s = seed()
  for (const period of [0, 1, 2])
    for (let m = 1; m <= 6; m++) {
      const scope = { ...initialScope, period, version: m, month: m }
      const group = report(s, '集团', scope)
      for (const org of [...orgs, '集团']) {
        const data = report(s, org, scope)
        const profit = data.find('p')!
        const ids = org === '集团' ? orgs : [org]
        const expected =
          period === 2
            ? s.versions[m - 1][org].p
            : sum(ids.map((id) => combine(s.actual[id].slice(period ? 24 : 23 + m, 24 + m)).p))
        assert.equal(profit.values[0], expected)
        for (let i = 0; i < 4; i++) {
          const v = (id: string) => data.find(id)!.values[i]
          assert.equal(v('assets'), v('debt') + v('equity'))
          assert.equal(v('ending'), v('opening') + v('operating') + v('invest') + v('financing'))
          assert.equal(v('r') - v('c') - v('e'), v('p'))
          if (org !== '集团') assert.equal(v('cash'), v('ending'))
        }
        assert.equal(
          sum(explain(s, org, scope).items.map((x) => x.value)),
          expected - profit.values[period === 1 ? 3 : 2],
        )
      }
      assert.equal(group.find('p')!.values[0], sum(group.find('p')!.children.map((x) => x.values[0])))
    }
})
test('九种场景触发本公司事项，受限角色不能越权读取或登记', () => {
  stressCases.forEach(({ org, name }, i) => {
    const s = execute(seed(), 'ceo', 'load', { preset: i + 11, pre: false })
    assert.equal(s.cases.find((c) => c.org === org)?.title, name)
  })
  const s = seed(),
    a = project(s, 'A')
  assert.throws(() => report(a, '银行', initialScope))
  assert.throws(() => report(a, 'C', initialScope))
  assert.throws(() =>
    analyze(a, defaults(), questionSchema.parse({ question: '银行利润', reportScope: initialScope })),
  )
  const data = { org: 'A', scope: { ...initialScope, line: 'claims' } }
  assert.throws(() => execute(s, 'A', 'reportCase', data))
  execute(s, 'plan', 'reportCase', data)
  execute(s, 'plan', 'reportCase', data)
  assert.equal(s.cases.filter((c) => c.id.startsWith('REPORT-')).length, 1)
})
