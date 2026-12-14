import assert from 'node:assert/strict'
import test from 'node:test'
import { analyze, questionSchema, settingsSchema, stream } from '../server/agents'
import { seed } from '../server/investigate'
import { execute, project } from '../server/service'
import { defaults } from '../src/agents'

test('联合分析读取同一模拟场景，禁用工具和来源后不执行相应计算', () => {
  const s = project(execute(seed(), 'ceo', 'scene', { scene: '采购受阻' }), 'plan')
  const config = defaults(),
    q = questionSchema.parse({ question: '综合分析', org: 'A' })
  const list = analyze(s, config, q)
  assert.equal(list.length, 3)
  assert.match(list[1].text, /200 万元/)
  config.action.inputs = ['任务台账']
  assert.throws(() => settingsSchema.parse(config))
  config.action.tools = ['queue']
  config.action.format = 'JSON'
  config.action.cite = false
  config.action.advice = false
  const item = analyze(s, settingsSchema.parse(config), q)[1]
  assert.equal(item.trace.tools.length, 1)
  assert.deepEqual(Object.keys(JSON.parse(item.text)), ['事实'])
  assert.doesNotMatch(item.text, /预计少改善/)
})
test('成员查询隔离和复议阈值', () => {
  const s = execute(seed(), 'ceo', 'scene', { scene: '年结复盘' }),
    cfg = defaults()
  const q = questionSchema.parse({ question: '复盘', org: 'A' })
  assert.throws(() => analyze(project(s, 'B'), cfg, { ...q, question: 'A 公司利润' }))
  const data = analyze(project(s, 'B'), cfg, q)
  assert.doesNotMatch(data[0].text, /53.33|1600 万元/)
  const group = project(s, 'ceo')
  assert.match(analyze(group, cfg, q)[0].text, /提请复议/)
  cfg.strategy.threshold = 50
  assert.doesNotMatch(analyze(group, cfg, q)[0].text, /提请复议/)
})
test('流式协议支持停止，完整输出可拼回模拟计算结果', async () => {
  const cfg = defaults(),
    s = seed(),
    q = questionSchema.parse({ question: '为什么下降', org: 'A' })
  const parts = analyze(s, cfg, q)
  const controller = new AbortController()
  const events = stream(parts, 1, controller.signal)
  assert.match((await events.next()).value!, /trace/)
  assert.match((await events.next()).value!, /delta/)
  controller.abort()
  assert.ok((await events.next()).done)
  let content = ''
  for await (const x of stream([{ ...parts[0], text: '中文分片测试' }], 1, new AbortController().signal))
    content += JSON.parse(x).delta || ''
  assert.equal(content, '中文分片测试')
})

import { evaluate } from '../src/evaluation'
import { readPublished } from '../server/agents'
test('评估器匹配实际金额和引用，能区分错误回答、遗漏来源及阈值', () => {
  const s = seed(),
    scope = { org: 'A', v: 6, b: 5, k: 'p' as const, daysAhead: 2 },
    cfg = defaults().evaluation
  const text = '净利润从 7.80 到 7.00 亿元，变化 -0.80 亿元。'
  const score = (answer: string) => evaluate(s, scope, 'insight', answer, cfg)
  assert.equal(score(text + '来源 V05 / V06').score, 100)
  assert.equal(score(text).score, 80)
  assert.equal(score(text).passed, false)
  cfg.threshold = 80
  assert.equal(score(text).passed, true)
  assert.ok(score(text.replace('7.00', '7.01')).score < 80)
  assert.match(score(text.replace('7.00', '7.01')).advice!, /V06 净利润 7.00/)
  cfg.tools = ['accuracy']
  assert.equal(score(text).score, 100)
  cfg.tools = ['attribution']
  assert.equal(score(text).score, 0)
})
test('评估范围遵守角色权限，跳过停用对象和评估器自身，向后兼容旧版配置', () => {
  const cfg = defaults(),
    q = questionSchema.parse({ mode: 'evaluation', question: '评估模型表现' })
  const s = project(execute(seed(), 'ceo', 'scene', { scene: '年结复盘' }), 'B')
  const { insight, action, strategy } = cfg
  insight.threshold = 4700
  const legacy = readPublished(JSON.stringify({ insight, action, strategy }))
  assert.equal(legacy.insight.threshold, 4700)
  assert.equal(legacy.evaluation.threshold, 85)
  const list = analyze(s, legacy, q)
  assert.equal(list.length, 3)
  assert.doesNotMatch(JSON.stringify(list), /53.33|CASE-A|方敏|A 公司/)
  action.enabled = false
  assert.equal(analyze(s, cfg, q).filter((x) => x.assessment).length, 2)
  cfg.evaluation.enabled = false
  assert.equal(analyze(s, cfg, q).filter((x) => x.assessment).length, 0)
})
