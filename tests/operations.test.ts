import test from 'node:test'
import assert from 'node:assert/strict'
import { seed } from '../server/investigate'
import { execute, project } from '../server/service'
import { assignments, delay, taskId, profit } from '../src/operations'

test('条件审批冻结方案，确认分派之前不允许执行，恢复后不重复派发', () => {
  const s = execute(seed(), 'ceo', 'scene', { scene: '会前审议' })
  const c = s.cases[0],
    t = s.board.topics[0]
  const args = { id: c.id, index: 1, note: '按月实施', verdict: 'approve', condition: '需排程', meeting: true }
  assert.throws(() => execute(s, 'plan', 'decide', args))
  execute(s, 'ceo', 'decide', args)
  assert.equal(t.options![1].start[1], 9)
  assert.equal(t.selected, 1)
  assert.equal(project(s, 'A').cases[0].tasks.length, 0)
  assert.throws(() => execute(s, 'plan', 'op.dispatch', { id: t.id }))
  assert.throws(() => execute(s, 'A', 'task', { id: c.id, i: 1, mode: 'report', progress: 20, note: '开始' }))
  execute(s, 'ceo', 'op.release', { id: t.id, note: '排程完成' })
  execute(s, 'plan', 'op.dispatch', { id: t.id })
  assert.throws(() => execute(s, 'plan', 'op.dispatch', { id: t.id }))
  assert.equal(assignments(s).filter((j) => j.topic === t.id).length, 3)
  assert.equal(s.versions[5].集团.p, 292000)
})
test('阻塞不能越过前置验收，升级不重复建单，延期保留原始基准', () => {
  const s = execute(seed(), 'ceo', 'scene', { scene: '控费受阻' })
  const c = s.cases[0],
    id = taskId(c, 1),
    action = (role: string, cmd: string, d = {}) =>
      execute(s, role, 'op.' + cmd, { id, note: '核实进度', ...d })
  assert.equal(delay(s)?.diff, 200)
  assert.equal(delay(s)?.active, true)
  assert.throws(() => action('B', 'resume'))
  action('plan', 'escalate')
  assert.throws(() => action('plan', 'escalate'))
  const t = s.board.topics[0]
  action('ceo', 'resolve', { id: t.id, result: '批准执行', org: 'A', date: '2026-09-30' })
  action('plan', 'dispatch', { id: t.id })
  action('plan', 'coordinate', { org: 'B', owner: '理赔', date: '2026-08-30', title: '排程' })
  const child = s.board.jobs[0]
  assert.throws(() => action('A', 'resume'))
  assert.throws(() => action('A', 'feedback', { id: child.id }))
  action('B', 'feedback', { id: child.id })
  action('plan', 'review', { id: child.id, accept: true })
  action('A', 'resume')
  assert.equal(delay(s)?.active, false)
  action('A', 'delay', { date: '2026-09-05' })
  action('plan', 'extend', { accept: true })
  assert.equal(s.board.entries[id].due, '2026-09-05')
  assert.equal(c.tasks[1].due, '2026-08-31')
  assert.equal(project(s, 'B').board.entries[id], undefined)
  assert.equal(project(s, 'B').board.topics.length, 0)
})
test('企划自建月报，限制催办对象和重复发送，成员交付与验收后续期', () => {
  const s = seed()
  execute(s, 'plan', 'op.create', {
    title: '月报',
    note: '提交说明',
    org: 'D',
    strategy: profit,
    cycle: true,
    date: '2026-07-31',
  })
  const id = s.board.jobs[0].id,
    batch = [{ id, text: '请报送' }]
  assert.throws(() => execute(s, 'ceo', 'op.remind', { batch }))
  assert.throws(() => execute(s, 'plan', 'op.remind', { batch: [{ id: 'report-C', text: '请报送' }] }))
  execute(s, 'plan', 'op.remind', { batch })
  assert.throws(() => execute(s, 'plan', 'op.remind', { batch }))
  assert.throws(() => execute(s, 'A', 'op.read', { id }))
  execute(s, 'D', 'op.feedback', { id, note: '已报' })
  execute(s, 'plan', 'op.review', { id, note: '已验', accept: true })
  assert.equal(s.board.jobs.at(-1)?.due, '2026-08-31')
  assert.ok(s.board.jobs[0].status === '已验收')
})
test('会议退回重提保留第一次上会版本，暂缓生成关联复议', () => {
  const s = execute(seed(), 'ceo', 'scene', { scene: '会前审议' })
  const c = s.cases[0],
    t = s.board.topics[0],
    id = c.id
  execute(s, 'ceo', 'decide', { id, verdict: 'return', note: '新增方案' })
  execute(s, 'plan', 'save', { id, option: { ...c.options[1], name: '修订版' } })
  execute(s, 'plan', 'submit', { id })
  assert.equal(t.options?.length, 3)
  assert.equal(s.board.topics[0].options?.length, 4)
  execute(s, 'ceo', 'decide', { id, verdict: 'defer', note: '下周复议' })
  assert.equal(s.board.topics[0].previous, s.board.topics[1].id)
  assert.equal(s.board.topics[0].result, undefined)
  assert.equal(c.tasks.length, 0)
})
