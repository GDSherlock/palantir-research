import { label as company } from './domain'
import { useState } from 'react'
import { Bell, ClipboardList, Plus, CalendarDays, List, Columns3, Mail, History } from 'lucide-react'
import { actors, fmt, member, orgs } from './domain'
import {
  assignments,
  blank,
  days,
  delay,
  due,
  finished,
  pending,
  priority,
  todayPlus,
  type Assignment,
} from './operations'
import { useApp, Tag, Handoff } from './ui'

export function Company({ org, set }: { org: string; set: (v: string) => void }) {
  return (
    <label>
      责任单位
      <select value={org} onChange={(e) => set(e.target.value)}>
        {orgs.map((o) => (
          <option key={o} value={o}>
            {company(o)} · {actors[o][0]}
          </option>
        ))}
      </select>
    </label>
  )
}
export function DateField({
  value,
  set,
  title = '截止日期',
}: {
  value: string
  set: (v: string) => void
  title?: string
}) {
  return (
    <label>
      {title}
      <input type="date" value={value} onChange={(e) => set(e.target.value)} />
    </label>
  )
}
export function GoalsSelect({ value, set }: { value: string; set: (v: string) => void }) {
  const { s } = useApp()
  return (
    <label>
      关联战略
      <select value={value} onChange={(e) => set(e.target.value)}>
        {s.board.directions.map((x) => (
          <option key={x.name}>{x.name}</option>
        ))}
      </select>
    </label>
  )
}
function JobDetail({ j, show }: { j: Assignment; show: (id: string) => void }) {
  const { s, act, go } = useApp(),
    e = s.board.entries[j.id] || blank(),
    mine = s.role === j.org,
    plan = s.role === 'plan',
    r = delay(s)
  const [mode, M] = useState(''),
    [note, N] = useState(''),
    [date, D] = useState(todayPlus(due(s, j) > s.date ? due(s, j) : s.date, 3)),
    [org, O] = useState(j.org),
    [owner, W] = useState('理赔协调岗'),
    [title, T] = useState('确认赔案复核排程')
  const child = s.board.jobs.find((x) => x.id === e.child),
    open = !finished(j) && !pending(j) && j.status !== '待分派',
    caseTask = j.source === '改善措施',
    inquiry = j.source === '异常核查'
  async function run(key: string, accept?: boolean) {
    if (await act('op.' + key, { id: j.id, note, org, owner, date, title, accept }, '事项已更新')) M('')
  }
  const action = (k: string, txt: string, defaultText = '') => (
    <button
      onClick={() => {
        M(k)
        N(defaultText)
        if (k === 'coordinate') D(due(s, j) > s.date ? due(s, j) : todayPlus(s.date, 1))
      }}
    >
      {txt}
    </button>
  )
  return (
    <div className="sheet">
      <div className="cap">
        <ClipboardList />
        任务详情 <small>{j.id}</small>
      </div>
      <div className="pad stack">
        <div>
          <small>
            {j.source} / {j.strategy}
          </small>
          <h2>{j.title}</h2>
        </div>
        <div className="bar wrap">
          <b>
            {company(j.org)} · {j.owner}
          </b>
          <Tag tone={e.blocked ? 'danger' : ''}>{e.blocked ? '受阻' : j.status}</Tag>
        </div>
        <p>{j.detail}</p>
        <div>
          原定 {j.due}
          {e.due && ' · 新承诺 ' + e.due}
          {!finished(j) && days(s, j) < 0 && <b className="red">　逾期 {-days(s, j)} 天</b>}
        </div>
        {r?.id === j.id && (
          <div className="brief">
            <h3>
              {r.active ? '当前延期风险' : '延期测算'} · {r.diff} 万元
            </h3>
            <p>
              控费由 {r.month} 月推迟一个月，{mine ? '本公司' : '集团'}情景利润由 {fmt(r.value)} 降至{' '}
              {fmt(r.risk)} 亿元。已扣除重叠变化。
            </p>
          </div>
        )}
        {!finished(j) && days(s, j) <= -3 && !e.escalated && !pending(j) && (
          <div className="warning">已逾期至少 3 天，建议企划核实进度或升级协调。</div>
        )}
        {e.extension && <p>申请延期至 {e.extension}</p>}
        {e.blocked && <div className="warning">阻塞原因 · {e.blocked}</div>}
        <div className="actions">
          {child && <button onClick={() => show(child.id)}>协同任务 · {child.status}</button>}
          {j.parent && <button onClick={() => show(j.parent!)}>查看受阻任务</button>}
          {j.topic && !member(s.role) && <button onClick={() => go(6, j.topic)}>原始决议</button>}
          {e.escalated && !member(s.role) && <button onClick={() => go(6, e.escalated)}>查看升级议题</button>}
          {inquiry && (
            <button className="primary" onClick={() => go(2, j.id)}>
              查看核查与反馈
            </button>
          )}
          {caseTask && !e.blocked && j.status !== '待分派' && (
            <button onClick={() => go(4)}>执行反馈与验收</button>
          )}
          {open &&
            mine &&
            !e.blocked &&
            !e.extension &&
            !caseTask &&
            !inquiry &&
            action('feedback', '提交成果', j.parent ? '已确认复核窗口，按原排程执行。' : '')}
          {open &&
            mine &&
            !j.parent &&
            !e.blocked &&
            action('block', '报告受阻', j.id === r?.id ? '医疗费用审核完成，等待理赔确认赔案复核排程。' : '')}
          {open && mine && !e.extension && action('delay', '申请延期')}
          {mine &&
            e.blocked &&
            (!child || finished(child)) &&
            action('resume', '确认恢复', '已复核前置条件，按原计划继续。')}
          {plan && open && e.blocked && !child && action('coordinate', '发起协同', '请协调排程')}
          {plan && open && !e.escalated && action('escalate', '升级上会', '请管理层协调资源并确认时间表。')}
          {plan && e.extension && (
            <>
              <button onClick={() => run('extend', true)}>同意延期</button>
              <button onClick={() => run('extend', false)}>驳回延期</button>
            </>
          )}
          {plan && pending(j) && !caseTask && action('review', '核验交付物', '材料已核对。')}
          {!mine && open && (
            <Handoff role={j.org} page={5} id={j.id} text={'切换至 ' + company(j.org) + '反馈'} />
          )}
          {!plan && !finished(j) && <Handoff role="plan" page={5} id={j.id} text="切换至企划督办" />}
        </div>
        {mode && (
          <div className="soft stack tight">
            {mode === 'coordinate' && (
              <>
                <label>
                  协同事项
                  <input value={title} onChange={(e) => T(e.target.value)} />
                </label>
                <Company org={org} set={O} />
                <label>
                  协同人
                  <input value={owner} onChange={(e) => W(e.target.value)} />
                </label>
              </>
            )}
            {['delay', 'coordinate'].includes(mode) && <DateField value={date} set={D} title="承诺日期" />}
            {mode !== 'coordinate' && (
              <label>
                办理说明
                <textarea value={note} onChange={(e) => N(e.target.value)} />
              </label>
            )}
            <div className="actions">
              <button onClick={() => M('')}>取消</button>
              {mode === 'review' && <button onClick={() => run(mode, false)}>退回</button>}
              <button className="primary" onClick={() => run(mode, true)}>
                {mode === 'review' ? '验收通过' : '确认提交'}
              </button>
            </div>
          </div>
        )}
        {e.mail.length > 0 && (
          <div className="stack tight">
            <h3>
              <Mail size={16} /> 催办收件箱
            </h3>
            {e.mail.map((m) => (
              <div key={m.date} className="soft">
                <small>
                  {m.date} · {m.read ? '已读' : '未读'}
                </small>
                <p>{m.text}</p>
              </div>
            ))}
            {mine && e.mail.some((m) => !m.read) && <button onClick={() => run('read')}>标记已读</button>}
          </div>
        )}
        <h3>
          <History size={16} /> 处理记录 · 催办 {e.mail.length} 次
        </h3>
        {e.notes.map((n, i) => (
          <p key={i} className="record">
            {n}
          </p>
        ))}
        {!e.notes.length && <small>暂无催办或协调记录</small>}
      </div>
    </div>
  )
}
export default function Supervision({ id }: { id?: string }) {
  const { s, go, act } = useApp(),
    plan = s.role === 'plan',
    jobs = assignments(s).sort((a, b) => priority(s, a) - priority(s, b) || days(s, a) - days(s, b)),
    r = delay(s)
  const [view, V] = useState(0),
    [query, Q] = useState(''),
    [filter, F] = useState('全部'),
    [source, S] = useState(''),
    [checked, C] = useState<string[]>([]),
    [draft, B] = useState<{ id: string; text: string }[]>([]),
    [create, A] = useState(false),
    [title, T] = useState(''),
    [note, N] = useState(''),
    [date, D] = useState(todayPlus(s.date, 2)),
    [org, O] = useState('A'),
    [goal, G] = useState(s.board.directions[0]?.name || ''),
    [cycle, Y] = useState(false)
  const filterNames = ['全部', '待处理', '受阻', '已逾期', '待验收', '已完成', '未读催办']
  const display = (j: Assignment) => (s.board.entries[j.id]?.blocked ? '受阻' : j.status)
  const items = jobs.filter(
    (j) =>
      [j.title, j.owner, j.strategy, company(j.org), j.source].join(' ').includes(query) &&
      (!source || source === j.source) &&
      [
        true,
        !finished(j) && !pending(j),
        display(j) === '受阻',
        !finished(j) && days(s, j) < 0,
        pending(j),
        finished(j),
        s.board.entries[j.id]?.mail.some((m) => !m.read),
      ][filterNames.indexOf(filter)],
  )
  const active = items.find((x) => x.id === id) || items[0]
  function show(key: string) {
    F('全部')
    Q('')
    S('')
    go(5, key)
  }
  const eligible = (j: Assignment) =>
    !pending(j) &&
    !finished(j) &&
    j.status !== '待分派' &&
    !s.board.entries[j.id]?.mail.some((m) => m.date === s.date)
  function remind(list: Assignment[]) {
    B(
      list.filter(eligible).map((j) => ({
        id: j.id,
        text:
          j.owner +
          '，请在 ' +
          due(s, j) +
          ' 前反馈「' +
          j.title +
          '」进度及所需支持。' +
          (j.id === r?.id ? '若延后一个月，预计少改善 ' + r.diff + ' 万元。' : '') +
          (s.board.entries[j.id]?.blocked || j.detail),
      })),
    )
  }
  const row = (j: Assignment) => (
    <div key={j.id} className={'jobline ' + (active === j ? 'chosen' : '')}>
      {plan && (
        <input
          type="checkbox"
          aria-label={'选择' + j.title}
          disabled={!eligible(j)}
          checked={checked.includes(j.id)}
          onChange={(e) => C(e.target.checked ? [...checked, j.id] : checked.filter((x) => x !== j.id))}
        />
      )}
      <button
        onClick={(e) => {
          go(5, j.id)
          if (innerWidth <= 900 || (e.currentTarget.closest('.desk')?.clientWidth ?? Infinity) <= 825)
            requestAnimationFrame(() => document.querySelector('.desk>.sheet:last-child')?.scrollIntoView())
        }}
      >
        <span>
          <b>{j.title}</b>
          <small>
            {j.owner} · {j.source}　
            {finished(j)
              ? '已办结'
              : priority(s, j) === 0
                ? '关键依赖'
                : days(s, j) < 0
                  ? '逾期 ' + -days(s, j) + ' 天'
                  : days(s, j) <= 2
                    ? '即将到期'
                    : ''}
          </small>
        </span>
        <span>
          <Tag tone={priority(s, j) === 0 ? 'danger' : ''}>{display(j)}</Tag>
          <small>{due(s, j)}</small>
        </span>
      </button>
    </div>
  )
  const remindable = items.filter((j) => eligible(j) && checked.includes(j.id)),
    missing = items.filter((j) => j.source === '月度报送' && eligible(j))
  return (
    <>
      <div className="bar wrap">
        <div className="actions">
          {[List, Columns3, CalendarDays].map((Icon, i) => (
            <button key={i} className={view === i ? 'on' : ''} onClick={() => V(i)}>
              <Icon />
              {['列表', '看板', '日历'][i]}
            </button>
          ))}
        </div>
        {plan && (
          <div className="actions">
            <button disabled={!missing.length} onClick={() => remind(missing)}>
              只催未交单位 ({missing.length})
            </button>
            <button disabled={!remindable.length} onClick={() => remind(remindable)}>
              批量催办 ({remindable.length})
            </button>
            <button className="primary" onClick={() => A(!create)}>
              <Plus />
              新建待办
            </button>
          </div>
        )}
      </div>
      {plan && create && (
        <div className="panel stack">
          <div className="grid2">
            <label>
              事项名称
              <input value={title} onChange={(e) => T(e.target.value)} />
            </label>
            <Company org={org} set={O} />
            <DateField value={date} set={D} />
            <GoalsSelect value={goal} set={G} />
          </div>
          <label>
            交付要求
            <input value={note} onChange={(e) => N(e.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={cycle} onChange={(e) => Y(e.target.checked)} />
            每月重复 · 验收后生成下一期
          </label>
          <div className="actions">
            <button onClick={() => A(false)}>取消</button>
            <button
              className="primary"
              onClick={async () => {
                const x = await act(
                  'op.create',
                  { title, note, date, org, strategy: goal, cycle },
                  '待办已下发',
                )
                if (x) {
                  A(false)
                  T('')
                  N('')
                  show(x.board.jobs[0].id)
                }
              }}
            >
              确认下发
            </button>
          </div>
        </div>
      )}
      {draft.length > 0 && (
        <div className="panel stack">
          <h2>催办预览 · 模拟站内消息</h2>
          {draft.map((m) => (
            <label key={m.id}>
              {m.id}
              <textarea
                value={m.text}
                onChange={(e) => B(draft.map((n) => (n === m ? { ...n, text: e.target.value } : n)))}
              />
            </label>
          ))}
          <div className="actions">
            <button onClick={() => B([])}>取消</button>
            <button
              className="primary"
              onClick={async () => {
                if (await act('op.remind', { batch: draft }, '已发至模拟收件箱')) {
                  B([])
                  C([])
                }
              }}
            >
              确认发送
            </button>
          </div>
        </div>
      )}
      <div className="desk">
        <div className="sheet">
          <div className="cap">
            <ClipboardList />
            事项队列 <small>{items.length}</small>
            {plan && active && (
              <button disabled={!eligible(active)} onClick={() => remind([active])}>
                <Bell />
                {s.board.entries[active.id]?.mail.some((m) => m.date === s.date)
                  ? '今日已催办'
                  : '催办当前事项'}
              </button>
            )}
          </div>
          <div className="actions pad">
            <input
              className="searchbox"
              placeholder="搜索事项、公司、责任人或战略"
              value={query}
              onChange={(e) => Q(e.target.value)}
            />
            <select aria-label="状态筛选" value={filter} onChange={(e) => F(e.target.value)}>
              {filterNames.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select aria-label="来源筛选" value={source} onChange={(e) => S(e.target.value)}>
              <option value="">所有来源</option>
              {[...new Set(jobs.map((j) => j.source))].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          {!items.length && <p className="pad">没有匹配的待办</p>}
          {!view ? (
            items.map(row)
          ) : (
            <div className={view === 1 ? 'kanban' : ''}>
              {(view === 1
                ? ['处理中', '待验收', '完成']
                : [...new Set(items.map((j) => due(s, j)))].sort()
              ).map((group, i) => (
                <div key={group}>
                  <h3 className="grouphead">{group}</h3>
                  {items
                    .filter((j) =>
                      view === 1 ? (finished(j) ? 2 : pending(j) ? 1 : 0) === i : due(s, j) === group,
                    )
                    .map(row)}
                </div>
              ))}
            </div>
          )}
        </div>
        {active && <JobDetail key={active.id} j={active} show={show} />}
      </div>
    </>
  )
}
