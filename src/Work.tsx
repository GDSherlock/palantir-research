import { taskId } from './operations'
import { useState } from 'react'
import { useApp, Dialog, Tag, Empty, Link, Handoff } from './ui'
import { type Task, type Case, stages, titleCase, measures, fmt, impact, receiptData, actors } from './domain'
import { Next } from './Cases'
function TaskLine({ t, c }: { t: Task; c: Case }) {
  const { s, act, go } = useApp()
  const entry = s.board.entries[taskId(c, t.i)],
    deadline = entry?.due || t.due,
    paused = !!(entry?.blocked || entry?.extension)
  const [edit, E] = useState(false),
    [note, N] = useState(''),
    [p, P] = useState(100),
    [date, D] = useState(s.date < deadline ? s.date : deadline)
  const mine = c.org === s.role,
    plan = s.role === 'plan',
    done = t.status === '已验收'
  async function action(mode: string) {
    if (await act('task', { mode, id: c.id, i: t.i, note, progress: p, finish: date }, '任务已更新')) E(false)
  }
  const r = t.receipt,
    canPay = !s.custom && c.decision!.option.start[t.i] === [8, 9, 10][t.i]
  return (
    <div className="task stack">
      <div className="bar wrap">
        <div className="stack tight">
          <div className="actions">
            <h3>{measures[t.i][0]}</h3>
            <Tag>{t.status}</Tag>
            {s.date > deadline && !done && <Tag tone="danger">超期</Tag>}
          </div>
          <small>
            {t.owner}　·　截止 {deadline}　·　进度 {t.progress}%　·　净目标 {fmt(impact(s, c).calc.parts[t.i])}{' '}
            {t.finish && '　·　完成 ' + t.finish}
          </small>
          {t.note && <p>{t.note}</p>}
        </div>
        <button onClick={() => go(5, taskId(c, t.i))}>{paused ? '查看阻塞与延期' : '督办记录'}</button>
        {mine && !paused && !done && t.status !== '待验收' && (
          <button onClick={() => E(!edit)}>更新进度</button>
        )}
        {plan && t.status === '待验收' && (
          <div className="actions">
            <button onClick={() => E(!edit)}>退回</button>
            <button className="primary" onClick={() => action('accept')}>
              确认验收
            </button>
          </div>
        )}
        {done &&
          mine &&
          s.closed &&
          !r &&
          !c.evaluation &&
          (canPay ? (
            <button onClick={() => action('receipt')}>补交结算凭据 {receiptData[t.i].ref}</button>
          ) : (
            <small>本方案无匹配的模拟凭据</small>
          ))}
      </div>
      {edit && (
        <div className="actions">
          {mine && (
            <>
              <label>
                进度 %<input type="number" min={0} max={100} value={p} onChange={(e) => P(+e.target.value)} />
              </label>
              {p === 100 && (
                <label>
                  实际完成日
                  <input type="date" value={date} onChange={(e) => D(e.target.value)} />
                </label>
              )}
            </>
          )}
          <label>
            {plan ? '退回意见' : '执行反馈'}
            <input value={note} onChange={(e) => N(e.target.value)} />
          </label>
          <button disabled={!note.trim()} className="primary" onClick={() => action(plan ? 'back' : 'report')}>
            {plan ? '确认退回' : p === 100 ? '提交验收' : '保存进度'}
          </button>
        </div>
      )}
      {r && (
        <div className="soft">
          {r.ref}　{r.basis}　·　毛额 {fmt(r.gross)} − 重复 {fmt(r.duplicate)} − 成本 {fmt(r.paid)} = 支持净额{' '}
          {fmt(r.gross - r.duplicate - r.paid)}
        </div>
      )}
    </div>
  )
}
function Track({ c }: { c: Case }) {
  const { s, open, go } = useApp(),
    mine = s.role === c.org,
    plan = s.role === 'plan'
  const { base, ref, obs, calc, latest, amount, complete } = impact(s, c)
  const all = c.status === 'impact',
    end = c.status === 'closed',
    accept = c.tasks.some((t) => t.status === '待验收')
  const same = s.versions.length === 6
  return (
    <>
      <section className="panel stack">
        <div className="bar wrap">
          <div>
            <h2>
              DEC-01 · {c.decision!.option.name} <Tag>{stages[c.status]}</Tag>
            </h2>
            <small>
              批准人 顾衡　·　{c.decision!.at}　·　{c.decision!.note}
            </small>
          </div>
          <div className="actions">
            <Link onClick={() => go(2, c.id)}>原始事项</Link>
            {!end && !s.closed && (
              <>
                {!same && <button onClick={() => open('period')}>推进模拟日期</button>}
                {(same || all) &&
                  (mine ? (
                    <button className="primary" onClick={() => open('advance')}>
                      {same ? '发布 V07 预测' : '模拟年结实际'}
                    </button>
                  ) : (
                    <Handoff
                      role={c.org}
                      page={4}
                      id={c.id}
                      text={same ? '切换至成员 · 发布 V07' : '切换至成员 · 模拟年结'}
                    />
                  ))}
              </>
            )}
          </div>
        </div>
        <div className="breakdown summary">
          {['原预测 V06', '无措施假设', '净改善目标', '批准方案', '最新预测', '全年实际'].map((t, i) => (
            <span key={t}>
              {t}
              <b>
                {i === 5 && obs == null ? '待观察' : fmt([base, ref, calc.net, calc.value, latest, obs!][i])}
              </b>
            </span>
          ))}
        </div>
        <p>
          较原预测 {fmt((obs ?? latest) - base, true)}　·　距批准方案{' '}
          {fmt(Math.max(0, calc.value - (obs ?? latest)))}　·　距 A 年度目标{' '}
          {fmt(Math.max(0, s.targets.A - (obs ?? latest)))}
        </p>
        {obs == null ? (
          <div className="soft">全年实际和凭据支持净额待观察。预测回升不能直接认定为措施收益。</div>
        ) : (
          <div className="soft stack tight">
            <h3>
              相对无措施 {fmt(obs - ref, true)}　·　{complete ? '凭据支持净额' : '部分凭据支持净额'}{' '}
              {c.tasks.some((t) => t.receipt) ? fmt(amount) : '待补证'}
            </h3>
            {complete ? (
              <p>
                未解释差额 {fmt(obs - ref - amount)}　·　支持净额距净目标 {fmt(Math.max(0, calc.net - amount))}
                。同量估计已去重扣费，无法证明因果。
              </p>
            ) : (
              <p>
                凭据覆盖 {c.tasks.filter((t) => t.receipt).length} / {c.tasks.length}
                。缺少证据的部分无法归因。
              </p>
            )}
            {s.closed?.集团 && (
              <p>
                集团实际 {fmt(s.closed.集团.p)} · 距集团目标{' '}
                {fmt(Math.max(0, s.targets.集团 - s.closed.集团.p))}
              </p>
            )}
          </div>
        )}
      </section>
      <section className="panel stack">
        <div className="bar wrap">
          <h2>执行任务 · {c.tasks.length} 项</h2>
          <div className="actions">
            {!end && (
              <>
                {!mine && !complete && !c.evaluation && (
                  <Handoff
                    role={c.org}
                    page={4}
                    id={c.id}
                    text={s.closed ? '切换至成员补证' : '切换至成员填报'}
                  />
                )}
                {!plan && (accept || s.closed) && (
                  <Handoff role="plan" page={4} id={c.id} text="切换至企划复核" />
                )}
                {all && plan && s.closed && (
                  <button onClick={() => open(c.evaluation ? 'close' : 'eval')} className="primary">
                    {c.evaluation ? '结案' : '确认评价'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
        {c.tasks.map((t) => (
          <TaskLine t={t} c={c} key={t.i + t.status + s.date} />
        ))}
        {c.evaluation && <p>企划评价　{c.evaluation}</p>}
        {c.followup && <p>后续跟踪　{c.followup}</p>}
      </section>
    </>
  )
}
export default function Work() {
  const { s, go } = useApp(),
    tracked = s.cases.find((x) => x.decision)
  return (
    <>
      {tracked?.hold ? (
        <div className="panel bar wrap">
          决议待核实条件或分派，行动尚未启动。
          {['ceo', 'plan'].includes(s.role) && <button onClick={() => go(6, tracked.meeting)}>回到会议</button>}
        </div>
      ) : (
        tracked && <Track c={tracked} />
      )}
      <section className="panel stack">
        <h2>专项调查与反馈</h2>
        {s.cases
          .filter((x) => x.inquiry)
          .map((c) => (
            <div className="soft stack" key={c.id}>
              <div className="bar wrap">
                <b>
                  {titleCase(c)} · {stages[c.status]}
                </b>
                <Link onClick={() => go(2, c.id)}>查看共享依据</Link>
              </div>
              <p>{c.inquiry!.text}</p>
              <div className="bar wrap">
                <small>
                  负责人 {actors[c.org][0]} · 截止 {s.board.entries[c.id]?.due || c.inquiry!.due}
                </small>
                {c.status === 'waiting' ? (
                  s.role === c.org ? (
                    <Link onClick={() => go(2, c.id)}>打开调查并反馈</Link>
                  ) : (
                    <Next item={c} />
                  )
                ) : (
                  c.status === 'review' && <Next item={c} />
                )}
              </div>
            </div>
          ))}
        {!s.cases.some((c) => c.inquiry) && (
          <Empty title="尚未下发调查任务" detail="企划审核并派发后，任务会出现在这里。" />
        )}
      </section>
    </>
  )
}
export function Resolve({ item: c }: { item: Case }) {
  const { modal, act, open } = useApp(),
    [note, N] = useState(''),
    [date, D] = useState('2026-09-30')
  const clock = modal === 'period',
    evaluate = modal === 'eval'
  const title = clock ? '推进模拟日期' : evaluate ? '确认评价' : '结案并记录原因'
  return (
    <Dialog title={title}>
      {clock ? (
        <>
          <p>仅更新模拟业务日和超期状态，不改变执行进度。</p>
          <input type="date" value={date} onChange={(e) => D(e.target.value)} />
        </>
      ) : (
        <label>
          {evaluate ? '请说明凭据支持范围和未解释差额' : '请填写处理理由、后续责任人和复看安排'}
          <textarea value={note} onChange={(e) => N(e.target.value)} />
        </label>
      )}
      <button
        className="primary"
        disabled={!clock && !note.trim()}
        onClick={async () => {
          if (
            await act(clock ? 'advance' : evaluate ? 'evaluate' : 'close', { id: c.id, date, note }, '已记录')
          )
            open('')
        }}
      >
        {title}
      </button>
    </Dialog>
  )
}
