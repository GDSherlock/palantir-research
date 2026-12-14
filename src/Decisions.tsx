import { useState } from 'react'
import { useApp, Dialog, Tag, Link, Empty, Handoff } from './ui'
import { NumberField } from './Forecast'
import { member, fmt, pct, simulate, measures, stages, titleCase, type Case } from './domain'
import { Next } from './Cases'

export default function Decisions() {
  const { s, c, go } = useApp()
  const item = c?.verified ? c : s.cases.find((x) => x.verified)
  if (!item || member(s.role))
    return (
      <section className="panel stack">
        <Empty title="暂无已核实的可审方案" action="" detail="集团企划核实反馈后，可比较并提交改善方案。" />
        {c && (
          <div className="soft bar wrap">
            <b>
              {titleCase(c)} · {stages[c.status]}
            </b>
            <Link onClick={() => go(2, c.id)}>查看经营事项</Link>
          </div>
        )}
      </section>
    )
  return <Editor key={item.id + item.status + item.options.length} item={item} />
}
function Editor({ item: c }: { item: Case }) {
  const { s, act, go, open, modal } = useApp()
  const options = c.status === 'pending' || c.decision ? c.submitted! : c.options
  const [index, I] = useState(
    c.decision
      ? options.findIndex((q) => JSON.stringify(q) === JSON.stringify(c.decision!.option))
      : Math.min(options.length - 1, options.length > 3 ? options.length - 1 : 1),
  )
  const [q, Q] = useState(options[index]),
    [note, N] = useState(''),
    [verdict, D] = useState('approve')
  const published = c.inputs[1].p,
    g = s.versions[5].集团.p
  const editable = (c.status === 'ready' && s.role === 'plan') || (c.status === 'pending' && s.role === 'ceo')
  const changed = JSON.stringify(q) !== JSON.stringify(options[index])
  const invalid =
    !q.on.some(Boolean) || [...q.cost, ...q.gross, q.pressure, q.overlap].some((n) => isNaN(n) || n < 0)
  const sim = simulate(q, published)
  const pick = (i: number) => {
    I(i)
    Q(options[i])
  }
  const columns = [
    { name: '发布 V06', v: published },
    { name: '无措施', v: published - q.pressure },
    ...options.map((x, i) => ({ name: x.name, v: simulate(i === index ? q : x, published).value })),
  ]
  const ids = ['本年净改善', 'A 公司利润', '集团全年利润', '集团目标达成率', '集团目标缺口', 'A 目标缺口']
  function modify(k: 'gross' | 'cost' | 'start', i: number, n: number) {
    Q({ ...q, [k]: q[k].map((v, j) => (j === i ? n : v)) })
  }
  async function decide() {
    if (
      await act(
        'decide',
        { id: c.id, verdict, index, note },
        verdict === 'approve' ? '批准成功，执行任务已生成' : '决策已记录',
      )
    ) {
      open('')
      if (verdict === 'approve') go(4, c.id)
    }
  }
  return (
    <>
      <section className="panel stack">
        <div className="bar wrap">
          <div className="actions">
            <h2>{titleCase(c)}</h2>
            <Tag>{stages[c.status]}</Tag>
          </div>
          <Link onClick={() => go(2, c.id)}>查看 I{c.verified} 依据</Link>
        </div>
        <div className="scroll">
          <table className="matrix">
            <thead>
              <tr>
                <th>情景对比 · 亿元</th>
                {columns.map((x, i) => (
                  <th key={i} className={i === index + 2 ? 'emphasis' : ''}>
                    {i > 1 ? (
                      <button className="link" onClick={() => pick(i - 2)}>
                        {i === index + 2 ? '✓ ' : ''}
                        {x.name}
                      </button>
                    ) : (
                      x.name
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ids.map((name, j) => (
                <tr key={name}>
                  <td>{name}</td>
                  {columns.map(({ v }, i) => {
                    const grp = g + v - published,
                      scenario = i > 1 ? options[i - 2] : q
                    return (
                      <td key={i} className={i === index + 2 ? 'emphasis' : ''}>
                        {
                          [
                            i === 0
                              ? '—'
                              : fmt(v - published + (i === index + 2 ? q : scenario).pressure, true),
                            fmt(v),
                            fmt(grp),
                            pct(grp, s.targets.集团),
                            fmt(Math.max(0, s.targets.集团 - grp)),
                            fmt(Math.max(0, s.targets.A - v)),
                          ][j]
                        }
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          无措施情景包含额外下行假设。各改善列以各自保存的压力值为基准。所有试算仅为情景输入，未写入正式预测。
        </p>
      </section>
      <section className="panel stack">
        <div className="bar wrap">
          <h2>措施试算 · {q.name}</h2>
          <div className="actions">
            <select value={index} aria-label="选择方案" onChange={(e) => pick(+e.target.value)}>
              {options.map((v, i) => (
                <option key={i} value={i}>
                  {v.name}
                </option>
              ))}
            </select>
            {changed && <button onClick={() => pick(index)}>恢复</button>}
          </div>
        </div>
        <fieldset disabled={!editable} key={index} className="stack">
          <div className="grid2">
            <NumberField title="额外下行压力" value={q.pressure} set={(v) => Q({ ...q, pressure: v })} />
            <NumberField title="每月重叠上限" value={q.overlap} set={(v) => Q({ ...q, overlap: v })} />
          </div>
          {measures.map(([name, owner, ref, desc, risk], i) => (
            <div key={name} className="measure">
              <div>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={q.on[i]}
                    onChange={(e) => Q({ ...q, on: q.on.map((x, j) => (i === j ? e.target.checked : x)) })}
                  />
                  <b>
                    {name} · {owner}
                  </b>
                </label>
                <small>
                  {ref}　{desc}，{risk}
                </small>
              </div>
              <NumberField
                title={'M' + (i + 1) + ' 五个月毛改善'}
                value={q.gross[i]}
                set={(v) => modify('gross', i, v)}
              />
              <NumberField
                title={'M' + (i + 1) + ' 实施成本'}
                value={q.cost[i]}
                set={(v) => modify('cost', i, v)}
              />
              <label>
                生效月
                <select
                  aria-label={'M' + (i + 1) + ' 生效月'}
                  value={q.start[i]}
                  onChange={(e) => modify('start', i, +e.target.value)}
                >
                  {[8, 9, 10, 11, 12, 13].map((x) => (
                    <option key={x} value={x}>
                      {x === 13 ? '次年' : x + ' 月'}
                    </option>
                  ))}
                </select>
                {i === 1 && (
                  <input
                    aria-label="拖动采购生效月"
                    type="range"
                    min="8"
                    max="13"
                    value={q.start[i]}
                    onChange={(e) => modify('start', i, +e.target.value)}
                  />
                )}
              </label>
              <b>{fmt(sim.parts[i], true)}</b>
            </div>
          ))}
        </fieldset>
        <div className="soft bar wrap">
          <div>
            本年毛额 {fmt(sim.gross)} − 重叠 {fmt(sim.overlap)} − 成本 {fmt(sim.cost)} ={' '}
            <b>净改善 {fmt(sim.net)}</b>
          </div>
          <b>
            集团 {fmt(g + sim.value - published)} · A 达成 {pct(sim.value, s.targets.A)}
          </b>
        </div>
        {invalid && <p className="bad">请选择至少一项措施，输入非负金额。</p>}
        {c.decision ? (
          <div className="bar wrap">
            <b>
              DEC-01 已批准 · {c.decision.option.name} · {c.decision.note}
            </b>
            <Next item={c} />
          </div>
        ) : (
          <div className="actions end">
            {changed && q.start[1] !== options[index].start[1] && (
              <small>相对原方案 · 净改善变化 {sim.net - simulate(options[index], published).net} 万元</small>
            )}
            {editable && changed && (
              <button
                disabled={invalid}
                className="primary"
                onClick={() =>
                  act(
                    'save',
                    { id: c.id, option: { ...q, name: '自选 ' + (c.options.length - 2) } },
                    '新版本已保存',
                  )
                }
              >
                {s.role === 'ceo' ? '另存并退回企划' : '另存新版本'}
              </button>
            )}
            {c.status === 'pending' && (
              <button
                className="primary"
                onClick={() => go(6, s.board.topics.find((t) => t.caseId === c.id && !t.result)?.id)}
              >
                进入经营会
              </button>
            )}
            {c.status === 'ready' &&
              (s.role === 'plan' ? (
                <button
                  disabled={changed}
                  className="primary"
                  onClick={() => act('submit', { id: c.id }, '已生成经营会议题，可进入经营会')}
                >
                  提请审议
                </button>
              ) : (
                <Handoff role="plan" page={3} id={c.id} />
              ))}
            {c.status === 'pending' &&
              (s.role === 'ceo' ? (
                Object.entries({ return: '退回', reject: '拒绝', approve: '批准并生成任务' }).map(
                  ([action, text]) => (
                    <button
                      key={action}
                      className={action === 'approve' ? 'primary' : ''}
                      disabled={changed}
                      onClick={() => {
                        D(action)
                        open('decision')
                      }}
                    >
                      {text}
                    </button>
                  ),
                )
              ) : (
                <Handoff role="ceo" page={3} id={c.id} text="切换至顾衡审批" />
              ))}
            {c.status === 'rejected' &&
              (s.role === 'plan' ? (
                <button onClick={() => act('rework', { id: c.id })}>重新拟案</button>
              ) : (
                <Handoff role="plan" page={3} id={c.id} />
              ))}
          </div>
        )}
      </section>
      {modal === 'decision' && (
        <Dialog title="确认管理决策">
          <h3>
            {q.name}　·　V06 / I{c.verified}
          </h3>
          <p>
            净改善 {fmt(sim.net)} 亿元，投入 {fmt(sim.cost)} 亿元。
            {verdict === 'approve' ? '确认后将立即派发任务。' : '此次不派发任务。'}
          </p>
          {q.on.map(
            (v, i) =>
              v && (
                <p key={i}>
                  {measures[i][0]}　{measures[i][1]} · {q.start[i] - 1} 月底
                </p>
              ),
          )}
          <label>
            决策理由
            <textarea placeholder="请记录决策依据和要求" value={note} onChange={(e) => N(e.target.value)} />
          </label>
          <button className="primary" disabled={!note.trim()} onClick={decide}>
            确认{verdict === 'approve' ? '批准' : verdict === 'return' ? '退回' : '拒绝'}
          </button>
        </Dialog>
      )}
    </>
  )
}
