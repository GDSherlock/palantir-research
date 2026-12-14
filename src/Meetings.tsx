import { Milestones } from './Relations'
import { useState, useEffect } from 'react'
import {
  ArrowUpRight,
  CalendarDays,
  Expand,
  Minimize,
  Plus,
  Target,
  History,
  FileText,
  ClipboardList,
} from 'lucide-react'
import { actors, fmt, impact, measures, pct, simulate, type Case } from './domain'
import {
  assignments,
  finished,
  meetings,
  profit,
  delivery,
  efficiency,
  todayPlus,
  due,
  delay,
  type Topic,
} from './operations'
import { useApp, Handoff, Tag } from './ui'
import { Company, DateField, GoalsSelect } from './Supervision'

function NewItem({ strategy, close, index }: { strategy: boolean; close: () => void; index: number }) {
  const { s, act, go } = useApp(),
    goalName = s.board.directions[index]?.name,
    review = !strategy && index >= 0,
    linked = goalName === profit ? s.cases.find((x) => x.decision) : undefined,
    data = linked ? impact(s, linked) : undefined
  const initial = review
    ? '复核目标与执行进度。' +
      (data?.complete
        ? '净改善目标 ' + data.calc.net + ' 万元，凭据支持估计 ' + data.amount + ' 万元，请明确后续措施。'
        : s.board.directions[index].goal)
    : ''
  const [title, T] = useState(review ? '复议 · ' + goalName : ''),
    [note, N] = useState(initial),
    [date, D] = useState(s.date),
    [meeting, M] = useState(meetings[review ? 2 : 0]),
    [kind, K] = useState('决策'),
    [owner, O] = useState('林岚'),
    [goal, G] = useState(s.board.directions[index]?.name || profit)
  return (
    <div className="panel stack">
      <div className="grid2">
        <label>
          {strategy ? '战略方向' : '议题名称'}
          <input value={title} onChange={(e) => T(e.target.value)} />
        </label>
        <DateField value={date} set={D} title={strategy ? '目标日期' : '会议日期'} />
        {strategy ? (
          <label>
            牵头人
            <input value={owner} onChange={(e) => O(e.target.value)} />
          </label>
        ) : (
          <>
            <GoalsSelect value={goal} set={G} />
            <label>
              会议
              <select value={meeting} onChange={(e) => M(e.target.value)}>
                {meetings.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label>
              类型
              <select value={kind} onChange={(e) => K(e.target.value)}>
                {['通报', '协调', '决策'].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
      <label>
        {strategy ? '目标与衡量标准' : '背景、依据与待决策问题'}
        <textarea value={note} onChange={(e) => N(e.target.value)} />
      </label>
      <div className="actions">
        <button onClick={close}>取消</button>
        <button
          className="primary"
          onClick={async () => {
            const x = await act(
              strategy ? 'op.direction' : 'op.topic',
              { title, note, owner, date, meeting, kind, strategy: goal },
              '记录已创建',
            )
            if (x) {
              close()
              strategy ? go(8, String(x.board.directions.length - 1)) : go(6, x.board.topics[0].id)
            }
          }}
        >
          确认创建
        </button>
      </div>
    </div>
  )
}
function Agenda({ t }: { t: Topic }) {
  const { s, go, act } = useApp(),
    plan = s.role === 'plan',
    c = s.cases.find((x) => x.id === t.caseId),
    jobs = assignments(s),
    options = t.options || c?.submitted || [],
    r = delay(s)
  const [index, I] = useState(Math.min(1, options.length - 1)),
    [result, R] = useState('批准执行'),
    [note, N] = useState(''),
    [date, D] = useState(todayPlus(s.date, 30)),
    [condition, C] = useState(''),
    [org, O] = useState('A'),
    [title, T] = useState('落实 · ' + t.title),
    [schedule, S] = useState(false),
    [meeting, M] = useState(t.meeting),
    [day, Y] = useState(t.date < s.date ? s.date : t.date)
  const active = options[index],
    linked = jobs.filter((j) => j.topic === t.id || j.id === t.job),
    choices = c
      ? ['批准执行', '附条件批准', '退回补证', '暂缓决策']
      : [
          '批准执行',
          '附条件批准',
          '继续推进',
          '调整策略',
          '追加资源',
          '暂停专项',
          '扩大试点',
          '退回补证',
          '暂缓决策',
        ]
  async function decide() {
    const verdict = result === '退回补证' ? 'return' : result === '暂缓决策' ? 'defer' : 'approve'
    const x = await act(
      c ? 'decide' : 'op.resolve',
      {
        id: c?.id ?? t.id,
        result,
        index,
        verdict,
        meeting: true,
        note,
        date,
        org,
        condition: result === '附条件批准' ? condition : '',
      },
      '决议已记录',
    )
    if (x) N('')
  }
  return (
    <div className="sheet">
      <div className="cap">
        <CalendarDays />
        {t.meeting} <small>{t.date}</small>
        {plan && !t.result && <button onClick={() => S(!schedule)}>调整议程</button>}
      </div>
      <div className="pad stack">
        {schedule && (
          <div className="actions">
            <select value={meeting} onChange={(e) => M(e.target.value)}>
              {meetings.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <input type="date" value={day} onChange={(e) => Y(e.target.value)} />
            <button
              onClick={async () => {
                if (await act('op.schedule', { id: t.id, meeting, date: day }, '已调整至议程首位')) S(false)
              }}
            >
              保存并置顶
            </button>
          </div>
        )}
        <div className="bar wrap">
          <div className="actions">
            <Tag>{t.kind}</Tag>
            <small>
              {t.id} / {t.strategy}
            </small>
          </div>
          <button
            className="link"
            onClick={() => go(8, String(s.board.directions.findIndex((x) => x.name === t.strategy)))}
          >
            查看战略 <ArrowUpRight />
          </button>
        </div>
        <h2>{t.title}</h2>
        <p>{t.detail}</p>
        {t.previous && (
          <button className="link" onClick={() => go(6, t.previous)}>
            追溯上一项决议
          </button>
        )}
        {t.job && (
          <div className="soft bar wrap">
            {r?.active && r.id === t.job
              ? '延期情景 ' + fmt(r.risk) + ' 亿，较原方案 ' + fmt(r.value) + ' 亿少 ' + r.diff + ' 万元'
              : '关联督办 · ' + t.job}
            <button onClick={() => go(5, t.job)}>查看协同记录</button>
          </div>
        )}
        {c && (
          <>
            <div className="brief bar wrap">
              <span>
                V06 集团预测 <b>{fmt(s.versions[5].集团.p)} 亿</b>　目标 {fmt(s.targets.集团)} 亿
              </span>
              <button onClick={() => go(2, c.id)}>核查证据 I{t.basis || c.verified}</button>
              <button onClick={() => go(3, c.id)}>{t.result ? '查看测算' : '调整测算'}</button>
            </div>
            <div className="compare">
              {options.map((q, i) => {
                const v = simulate(q, s.versions[5].集团.p)
                return (
                  <button
                    className={(t.result ? t.selected === i : i === index) ? 'chosen' : ''}
                    key={i}
                    onClick={() => I(i)}
                    disabled={!!t.result}
                  >
                    <b>{q.name}</b>
                    <strong>{fmt(v.value)} 亿</strong>
                    <span>净改善 {v.net.toLocaleString()} 万</span>
                    <small>目标缺口 {fmt(Math.max(0, s.targets.集团 - v.value))} 亿</small>
                    <small>
                      {q.on
                        .map((on, j) => (on ? (q.start[j] === 13 ? '次年' : q.start[j] + '月') : '停用'))
                        .join(' / ')}
                    </small>
                  </button>
                )
              })}
            </div>
            {active && !t.result && (
              <p>
                选中 {active.name} · 实施成本 {simulate(active, 0).cost} 万元。
                {active.on
                  .map((on, i) => (on ? measures[i][4] : ''))
                  .filter(Boolean)
                  .join('，')}
                。{active.start.every((m) => m === 8) && '需提前安排三组资源。'}
              </p>
            )}
          </>
        )}
        {!t.result ? (
          <>
            <div className="bar wrap">
              <h3>管理层意见</h3>
              <small>决策人 顾衡　·　{c ? '证据、方案已关联' : '会前材料见议题说明'}</small>
            </div>
            {plan ? (
              <Handoff role="ceo" page={6} id={t.id} text="切换至管理层决策" />
            ) : (
              <>
                <div className="actions">
                  {choices.map((x) => (
                    <button key={x} className={result === x ? 'on' : ''} onClick={() => R(x)}>
                      {x}
                    </button>
                  ))}
                </div>
                <div className="grid2">
                  {!c ? (
                    <Company org={org} set={O} />
                  ) : (
                    <label>
                      牵头负责人<b>许宁 · A 公司</b>
                    </label>
                  )}
                  <DateField title="复议日期" value={date} set={D} />
                </div>
                {result === '附条件批准' && (
                  <label>
                    启动条件
                    <input value={condition} onChange={(e) => C(e.target.value)} />
                  </label>
                )}
                <label>
                  决策理由
                  <textarea
                    placeholder="记录资源取舍、执行边界与下次检查重点"
                    value={note}
                    onChange={(e) => N(e.target.value)}
                  />
                </label>
                <div className="actions end submit-verdict">
                  <button
                    className="primary"
                    disabled={!note.trim() || (result === '附条件批准' && !condition.trim())}
                    onClick={decide}
                  >
                    确认决议 · {result}
                  </button>
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <div className="brief stack tight">
              <h3>
                {t.result} {c?.meeting === t.id && ' · ' + c.decision?.option.name}
              </h3>
              <p>{t.reason}</p>
              <small>
                顾衡 · {t.decided}　{t.owner && '牵头 ' + actors[t.owner][0]}　{t.review && '复议 ' + t.review}
              </small>
            </div>
            {t.condition && (
              <>
                <p>待满足条件 · {t.condition}</p>
                {!plan ? (
                  <>
                    <input placeholder="填写条件核实依据" value={note} onChange={(e) => N(e.target.value)} />
                    <button
                      disabled={!note.trim()}
                      onClick={() => act('op.release', { id: t.id, note }, '条件已核实')}
                    >
                      确认满足条件
                    </button>
                  </>
                ) : (
                  <Handoff role="ceo" page={6} id={t.id} />
                )}
              </>
            )}
            {linked.map((j) => (
              <button key={j.id} className="bar wrap" onClick={() => go(5, j.id)}>
                {j.title}
                <span>
                  {j.owner} / {due(s, j)} · {j.status}
                </span>
              </button>
            ))}
            {!t.dispatched &&
              !t.condition &&
              !['暂停专项', '暂缓决策', '退回补证', '拒绝'].includes(t.result) &&
              (plan ? (
                <>
                  {!t.caseId && !t.job && (
                    <>
                      <label>
                        行动事项
                        <input value={title} onChange={(e) => T(e.target.value)} />
                      </label>
                      <DateField value={date} set={D} />
                    </>
                  )}
                  <button
                    className="primary"
                    onClick={async () => {
                      const x = await act('op.dispatch', { id: t.id, title, date }, '决议已下发')
                      if (x)
                        go(
                          5,
                          t.job ||
                            linked.find((j) => j.id.endsWith('M2'))?.id ||
                            linked[0]?.id ||
                            x.board.jobs[0].id,
                        )
                    }}
                  >
                    {t.job ? '同步决议至原任务' : '确认分派行动'}
                  </button>
                </>
              ) : (
                <Handoff role="plan" page={6} id={t.id} text="切换至企划分派" />
              ))}
            {t.dispatched && <Tag>已同步督办</Tag>}
          </>
        )}
      </div>
    </div>
  )
}
function Review({ c }: { c: Case }) {
  const { s, go } = useApp(),
    i = impact(s, c),
    r = delay(s)
  return (
    <div className="stack">
      <div className="bar wrap">
        <h3>A 公司利润改善专项 · {c.decision!.option.name}</h3>
        <button onClick={() => go(4, c.id)}>
          执行与凭据 <ArrowUpRight />
        </button>
      </div>
      <div className="compare">
        {[
          ['行动验收', c.tasks.filter((x) => x.status === '已验收').length + ' / ' + c.tasks.length],
          ['净改善目标', i.calc.net + ' 万元'],
          ['凭据支持估计', i.complete ? i.amount + ' 万元' : '待核验'],
          ['目标覆盖', i.complete ? pct(i.amount, i.calc.net) : '待核验'],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      {r?.active && <p className="warning">采购延期风险 · 可能减少改善 {r.diff} 万元。</p>}
      {i.complete && i.obs !== undefined && (
        <p className="brief">
          年结实际与无措施情景相差 {i.obs - i.ref} 万元，凭据支持估计 {i.amount} 万元，尚有{' '}
          {i.obs - i.ref - i.amount} 万元未解释。
          {i.amount < i.calc.net && '距离净改善目标仍差 ' + (i.calc.net - i.amount) + ' 万元，建议提请复议。'}{' '}
          该估计不能证明因果关系。
        </p>
      )}
    </div>
  )
}
export default function Meetings({ strategy, id }: { strategy: boolean; id?: string }) {
  const { s, go } = useApp(),
    b = s.board,
    [filter, F] = useState('全部'),
    [add, A] = useState(''),
    [screen, P] = useState(false)
  const topics = b.topics.filter(
    (t) =>
      filter === '全部' ||
      (filter === '待决策' ? !t.result : filter === '决议记录' ? t.result : t.meeting === filter),
  )
  const t = topics.find((x) => x.id === id) || topics[0],
    i = b.directions[Number(id)] ? Number(id) : 0,
    goal = b.directions[i]
  const jobs = assignments(s).filter((x) => x.strategy === goal.name),
    history = b.topics.filter((x) => x.strategy === goal.name),
    c = s.cases.find((x) => x.decision)
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') P(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [])
  return (
    <div className={'stack ' + (screen ? 'present' : '')}>
      <div className="bar wrap">
        <div className="actions">
          {!screen && (
            <>
              <button
                className={!strategy ? 'on' : ''}
                onClick={() => {
                  F('全部')
                  go(6)
                }}
              >
                会议议程
              </button>
              <button className={strategy ? 'on' : ''} onClick={() => go(8)}>
                战略推进
              </button>
            </>
          )}
          {screen && t && (
            <>
              <b>
                议题 {topics.indexOf(t) + 1} / {topics.length}
              </b>
              <button onClick={() => go(6, topics[(topics.indexOf(t) + topics.length - 1) % topics.length].id)}>
                上一项
              </button>
              <button onClick={() => go(6, topics[(topics.indexOf(t) + 1) % topics.length].id)}>下一项</button>
            </>
          )}
        </div>
        <div className="actions">
          {!screen && (
            <>
              {strategy && (
                <button onClick={() => A('goal')}>
                  <Plus />
                  新建战略
                </button>
              )}
              <button onClick={() => A('topic')}>
                <Plus />
                {strategy ? '提请复议' : '新增议题'}
              </button>
            </>
          )}
          {!strategy && t && (
            <button className="primary" onClick={() => P(!screen)}>
              {screen ? <Minimize /> : <Expand />}
              {screen ? '退出投屏' : '会议投屏'}
            </button>
          )}
        </div>
      </div>
      {add && (
        <NewItem
          strategy={add === 'goal'}
          index={strategy ? i : -1}
          close={() => {
            A('')
            F('全部')
          }}
        />
      )}
      <div className={screen ? '' : 'workspace'}>
        {!screen && (
          <div className="sheet">
            <div className="cap">
              {strategy ? <Target /> : <FileText />}
              {strategy ? '战略方向' : '议题池'}
              <small>{strategy ? b.directions.length : topics.length}</small>
            </div>
            {strategy ? (
              b.directions.map((x, n) => (
                <button
                  className={'pick ' + (i === n ? 'chosen' : '')}
                  key={x.name}
                  onClick={() => go(8, String(n))}
                >
                  <b>{x.name}</b>
                  <small>
                    {x.owner} · {x.due}
                  </small>
                </button>
              ))
            ) : (
              <>
                <div className="pad">
                  <select
                    className="widepick"
                    aria-label="议程筛选"
                    value={filter}
                    onChange={(e) => F(e.target.value)}
                  >
                    {['全部', '待决策', '决议记录', ...meetings].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </div>
                {topics.map((x) => (
                  <button
                    className={'pick ' + (x === t ? 'chosen' : '')}
                    key={x.id}
                    onClick={() => go(6, x.id)}
                  >
                    <small>
                      {x.date} · {x.meeting}
                    </small>
                    <b>{x.title}</b>
                    <Tag>{x.result || '待' + x.kind}</Tag>
                  </button>
                ))}
                <div className="pad stack tight">
                  <h3>到期复议</h3>
                  {b.topics
                    .filter(
                      (t) =>
                        t.result &&
                        t.review &&
                        t.review <= s.date &&
                        !b.topics.some((x) => x.previous === t.id),
                    )
                    .map((t) => (
                      <button
                        className="link"
                        key={t.id}
                        onClick={() => go(8, String(b.directions.findIndex((x) => x.name === t.strategy)))}
                      >
                        {t.strategy} · {t.review}
                      </button>
                    ))}
                  <h3>往期承诺 · 未完成</h3>
                  {assignments(s)
                    .filter((j) => j.topic && !finished(j))
                    .map((j) => (
                      <button className="link" key={j.id} onClick={() => go(5, j.id)}>
                        {j.title} · {due(s, j)}
                      </button>
                    ))}
                </div>
              </>
            )}
          </div>
        )}
        {!strategy ? (
          t ? (
            <Agenda key={t.id + s.role} t={t} />
          ) : (
            <p className="panel">当前筛选没有议题</p>
          )
        ) : (
          <div className="sheet">
            <div className="cap">
              <Target />
              {goal.name}
            </div>
            <div className="pad stack">
              <div>
                <h2>{goal.goal}</h2>
                <p>
                  牵头人 {goal.owner}　·　检查日期 {goal.due}　{goal.status && <Tag>{goal.status}</Tag>}
                </p>
              </div>
              {goal.name === profit && (
                <>
                  <p>
                    全年预测 {fmt(s.versions.at(-1)!.集团.p)} 亿　·　实际{' '}
                    {s.closed ? fmt(s.closed.集团.p) + ' 亿' : '待年结'}
                  </p>
                  {c && <Review c={c} />}
                </>
              )}
              {goal.name === delivery && (
                <div className="brief">
                  6 月重点订单准时交付 96 / 100 单，准时率 96%，低于目标 2 个百分点。留单率待核实。
                </div>
              )}
              {goal.name === efficiency && (
                <p>
                  7 月报送已核验 {jobs.filter((j) => j.id.startsWith('report-') && finished(j)).length} / 4 家
                </p>
              )}
              <h3>
                <ClipboardList size={17} /> 行动与里程碑
              </h3>
              <Milestones jobs={jobs} />
              <h3>
                <History size={17} /> 历次议题与决议
              </h3>
              {history.map((x) => (
                <button className="pick" key={x.id} onClick={() => go(6, x.id)}>
                  <b>
                    {x.title} · {x.result || '待' + x.kind}
                  </b>
                  <small>
                    {x.date}　{x.reason || x.detail}　{x.review && '复议 ' + x.review}
                  </small>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
