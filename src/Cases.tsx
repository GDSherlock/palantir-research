import { Evidence } from './Relations'
import { useState } from 'react'
import { ChevronRight, SlidersHorizontal, CheckCircle2, BookOpen } from 'lucide-react'
import { useApp, Empty, Tabs, Dialog, Tag, CaseTag, Bridge, History, Handoff, Link } from './ui'
import { titleCase, actors, ver, fmt, label, stages, measures, refNames, type Case } from './domain'
import { NumberField } from './Forecast'
export function Next({ item: c }: { item: Case }) {
  const { s, act, open, go } = useApp(),
    plan = s.role === 'plan'
  if (c.status === 'closed') return <Tag>已关闭</Tag>
  if (c.status === 'waiting')
    return s.role === c.org ? (
      <button onClick={() => open('feedback')} className="primary">
        提交调查反馈
      </button>
    ) : (
      <Handoff role={c.org} page={4} id={c.id} text={'切换至 ' + actors[c.org][0] + ' · 填写反馈'} />
    )
  if (c.status === 'review') {
    if (!plan) return <Handoff role="plan" page={2} id={c.id} text="切换至集团企划审核" />
    if (c.type === '线索')
      return (
        <button className="primary" onClick={() => act('acceptLead', { id: c.id }, '已接受并启动调查')}>
          接受并调查
        </button>
      )
    if (c.insights.at(-1)?.consistent)
      return (
        <button className="primary" onClick={() => act('verify', { id: c.id }, '已核实原因，生成三项建议')}>
          确认原因并生成建议
        </button>
      )
    return (
      <button onClick={() => open('issue')} className="primary">
        审核并发起调查
      </button>
    )
  }
  if (['executing', 'impact'].includes(c.status))
    return (
      <button className="primary" onClick={() => go(4, c.id)}>
        查看行动与效果
      </button>
    )
  return (
    <button className="primary" onClick={() => go(3, c.id)}>
      进入决策工作台 <ChevronRight size={16} />
    </button>
  )
}
function Detail({ item: c }: { item: Case }) {
  const { s, go, open, focus } = useApp(),
    [tab, T] = useState(0),
    [rev, R] = useState(-1)
  const i = rev < 0 ? c.insights.length - 1 : rev,
    insight = c.insights[i],
    [a, b] = c.inputs
  const details = () => {
    focus(c.org, 'p', 6, 5)
    open('analysis')
  }
  return (
    <div className="panel stack detail">
      <div className="bar wrap">
        <div>
          <div className="actions">
            <h2>{titleCase(c)}</h2>
            <CaseTag item={c} />
            <Tag tone="neutral">
              {c.type === '线索' && c.status !== 'closed' ? '待研判' : stages[c.status]}
            </Tag>
          </div>
          <small>
            {c.id}　·　FY26　·　V06 对 V05　·　{c.status === 'waiting' ? actors[c.org][0] : '林岚'}　·　{c.at}
          </small>
        </div>
        <div className="actions">
          {s.role === 'plan' && ['review', 'rejected'].includes(c.status) && (
            <button onClick={() => open('close')}>{c.type === '线索' ? '忽略' : '关闭事项'}</button>
          )}
          {i === c.insights.length - 1 ? (
            <div className="actions">
              {c.inquiry && <button onClick={() => go(5, c.id)}>核查督办</button>}
              {c.meeting && ['ceo', 'plan'].includes(s.role) && (
                <button onClick={() => go(6, c.meeting)}>会议决议</button>
              )}
              <Next item={c} />
            </div>
          ) : (
            <button onClick={() => R(-1)}>返回最新洞察</button>
          )}
        </div>
      </div>
      <div className="soft stack tight">
        <h3>{insight?.summary ?? c.signals[0]}</h3>
        {c.groupChange !== undefined && (
          <p>
            集团年度利润净变动 {fmt(c.groupChange, true)} 亿元　·　同向贡献 {c.share}　·　重要性 {c.score} 分
          </p>
        )}
        {insight && (
          <div>
            {c.verified === i + 1 ? (
              <Tag>业务原因已核实</Tag>
            ) : insight.consistent ? (
              <Tag>金额相符，待企划复核</Tag>
            ) : (
              <Tag tone="warn">待核实</Tag>
            )}
            　{insight.response?.note ?? c.explanation}
          </div>
        )}
        {insight?.question && <p>{insight.question}</p>}
        {insight?.response && <p>{insight.logs.at(insight.consistent ? -1 : -2)?.result}</p>}
      </div>
      {insight && (
        <div className="bar wrap">
          <Tabs items={['调查分析', '信号与证据', '工具日志', '建议与任务', '处理历史']} i={tab} set={T} />
          <select aria-label="洞察版本" value={i} onChange={(e) => R(+e.target.value)}>
            {c.insights.map((_, j) => (
              <option key={j} value={j}>
                洞察 I{j + 1}
                {j === c.insights.length - 1 ? ' · 最新' : ''}
              </option>
            ))}
          </select>
        </div>
      )}
      {!insight ? (
        <p>{c.id.startsWith('REPORT-') ? c.explanation : '组合变化仅为探索线索，接受后才生成调查记录。'}</p>
      ) : tab === 0 ? (
        <>
          <div className="bar">
            <h3>
              利润变化瀑布图 <small>亿元</small>
            </h3>
            <Link onClick={details}>利润与杜邦分析</Link>
          </div>
          <Bridge a={a} b={b} />
          <div className="breakdown">
            {s.versions.slice(0, 6).map((v, j) => (
              <span key={j}>
                {ver(j + 1)} <b>{fmt(v[c.org].p)}</b>
              </span>
            ))}
          </div>
          <History o={c.org} k="p" />
        </>
      ) : tab === 1 ? (
        <>
          <h3>触发依据 · {c.signals.length} 项</h3>
          <div className="rows">
            {c.signals.map((x) => (
              <p key={x}>{x}</p>
            ))}
          </div>
          <div className="bar">
            <h3>E03 · 金额桥</h3>
            <Link onClick={details}>查看源单元格</Link>
          </div>
          <div className="soft">
            {label(c.org)} / V05 → V06 / 成本　{fmt(a.c)} → {fmt(b.c)}　·　利润贡献 {fmt(a.c - b.c, true)}
          </div>
          <h3>业务说明与凭据</h3>
          <p>{c.explanation}</p>
          {insight.response && (
            <>
              <p>
                {insight.response.note}　{insight.response.proposal}　
                {insight.response.supplement && '替代凭据（成员模拟） · ' + insight.response.supplement}
              </p>
              <Evidence key={i} item={c} response={insight.response} />
            </>
          )}
          <p>
            假设　
            {c.org === 'C'
              ? '贷款定价与信用减值如何影响利润？'
              : c.type === '机会'
                ? '保单增加是否可持续？'
                : '控费或理赔的价量变化是否构成主要影响？'}{' '}
            仅根据匹配凭据确认，数值相关不代表因果。
          </p>
        </>
      ) : tab === 2 ? (
        <>
          <p>Mock 调查 · 校验 → 对比 → 归因 → 证据核对。以下为实际执行的工具记录。</p>
          {insight.logs.map((l, k) => (
            <details key={k} open={k === 2}>
              <summary>
                <CheckCircle2 size={16} /> {l.tool}　<small>{l.ms} ms</small>
              </summary>
              <small>{l.input} · 口径 v1</small>
              <p>{l.result}</p>
            </details>
          ))}
        </>
      ) : tab === 3 ? (
        <>
          <h3>专项核实</h3>
          <p>
            {c.inquiry
              ? c.inquiry.text + ' · 截止 ' + (s.board.entries[c.id]?.due || c.inquiry.due)
              : '尚未下发'}
          </p>
          {c.verified === i + 1 ? (
            measures.map((m, k) => (
              <div className="soft" key={k}>
                <b>
                  {k + 1} · {m[0]}　{m[1]}
                </b>
                <p>
                  {m[2]}　{m[3]}，{m[4]}。
                </p>
              </div>
            ))
          ) : (
            <p>尚需核实问题和凭据，暂无可批措施。</p>
          )}
          {c.tasks.length > 0 && <Link onClick={() => go(4, c.id)}>查看执行任务</Link>}
        </>
      ) : (
        <div className="rows">
          {c.history
            .slice()
            .reverse()
            .map((x, i) => (
              <p key={i}>{x}</p>
            ))}
        </div>
      )}
    </div>
  )
}
export function Cases() {
  const { s, c, go, open } = useApp()
  const [filter, F] = useState(['', '', '', ''])
  const queue = s.cases.filter((x) =>
    [x.org, x.type, stages[x.status], x.score >= (x.majorThreshold ?? s.rules.major) ? '重大' : '其他'].every(
      (v, i) => !filter[i] || filter[i] === v,
    ),
  )
  const item = queue.find((x) => x.id === c?.id)
  return (
    <div className="case-layout">
      <aside className="panel stack">
        <div className="bar">
          <h2>事项队列</h2>
          {s.role === 'plan' && (
            <button onClick={() => open('rules')}>
              <SlidersHorizontal size={16} />
              监测设置
            </button>
          )}
        </div>
        <div className="grid2">
          {[
            Object.keys(s.prior).filter((x) => x !== '集团'),
            ['风险', '机会', '线索', '统计'],
            Object.values(stages),
            ['重大', '其他'],
          ].map((a, i) => (
            <select
              key={i}
              value={filter[i]}
              aria-label={['组织', '类型', '状态', '级别'][i]}
              onChange={(e) => {
                const next = [...filter]
                next[i] = e.target.value
                F(next)
                const first = s.cases.find((x) =>
                  [
                    x.org,
                    x.type,
                    stages[x.status],
                    x.score >= (x.majorThreshold ?? s.rules.major) ? '重大' : '其他',
                  ].every((v, j) => !next[j] || next[j] === v),
                )
                if (first) go(2, first.id)
              }}
            >
              <option value="">全部{['组织', '类型', '状态', '级别'][i]}</option>
              {a.map((x) => (
                <option key={x} value={x}>
                  {i === 0 ? label(x) : x}
                </option>
              ))}
            </select>
          ))}
        </div>
        {s.quality && (
          <button className="warning" onClick={() => open('update')}>
            {s.quality}
          </button>
        )}
        {queue.map((x) => (
          <button
            key={x.id}
            className={'queue ' + (x.id === item?.id ? 'selected' : '')}
            onClick={() => go(2, x.id)}
          >
            <div className="bar">
              <CaseTag item={x} />
              <small>{x.score} 分</small>
            </div>
            <h3>{titleCase(x)}</h3>
            <small>
              {stages[x.status]}　·　{x.signals.length} 条信号
            </small>
          </button>
        ))}
        <small>{s.scan}</small>
        {filter.some(Boolean) && <button onClick={() => F(['', '', '', ''])}>清除筛选</button>}
      </aside>
      {item ? (
        <Detail key={item.id} item={item} />
      ) : (
        <section className="panel">
          <Empty
            title={queue.length ? '请从队列选择事项' : '无匹配事项'}
            detail={s.quality || s.scan}
            action=""
          />
        </section>
      )}
    </div>
  )
}
export function Inquiry({ item: c }: { item: Case }) {
  const { act, open, s, modal } = useApp(),
    [q, Q] = useState(c.insights.at(-1)?.question ?? ''),
    [due, D] = useState('2026-07-03'),
    [note, N] = useState(''),
    [proposal, P] = useState(''),
    [supplement, U] = useState('')
  const [parts, S] = useState([0, 0, 0, 0]),
    [refs, F] = useState<string[]>([])
  function fill() {
    const partial = s.preset === 7 && c.insights.length === 1
    S([8000, partial ? 0 : 5000, 2000, 3000])
    F(partial ? ['O-17', 'L-08', 'S-11'] : ['O-17', 'Q-21', 'L-08', 'S-11'])
    N(
      partial
        ? '已核实保单规模及出险频率，案均赔款待补。'
        : 'EX-02 · 原成本持平声明有误，已核对保单规模、案均赔款、出险频率影响及服务合同。',
    )
    P('优化承保结构，复核赔案，调整服务合同。')
  }
  const refsForOrg =
    c.org === 'C' ? ['O-17 存款利息', 'Q-21 信用减值', 'L-08 其他资金成本', 'S-11 管理费用'] : refNames
  const issue = modal === 'issue'
  return (
    <Dialog title={issue ? '审核并发起专项调查' : '补充经营原因与凭据'} wide>
      <h3>
        {titleCase(c)} · {actors[c.org][0]}
      </h3>
      {issue ? (
        <>
          <label>
            待核实问题
            <textarea value={q} onChange={(e) => Q(e.target.value)} />
          </label>
          <label>
            反馈截止日
            <input type="date" value={due} onChange={(e) => D(e.target.value)} />
          </label>
        </>
      ) : (
        <>
          <div className="soft">{c.inquiry?.text}</div>
          {c.org === 'A' && s.preset <= 10 && (
            <button onClick={fill}>
              <BookOpen size={17} />
              载入 EX-02 模拟说明和凭据
            </button>
          )}
          <label>
            业务原因
            <textarea value={note} onChange={(e) => N(e.target.value)} />
          </label>
          <small>
            填报增量（亿元），勾选以关联模拟凭据。
            {c.org === 'A' && s.preset <= 10
              ? 'O-17 同时核对收入增加 1.00。'
              : '由企划核实业务依据并记录结论。'}
          </small>
          <div className="grid2">
            {refsForOrg.map((t, i) => {
              const id = t.split(' ')[0]
              return (
                <div key={t}>
                  <NumberField
                    title={t}
                    value={parts[i]}
                    min={-1000}
                    set={(v) => S(parts.map((n, j) => (i === j ? v : n)))}
                  />
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={refs.includes(id)}
                      onChange={(e) => F(e.target.checked ? [...refs, id] : refs.filter((x) => x !== id))}
                    />
                    关联 {id}
                  </label>
                </div>
              )
            })}
          </div>
          {c.org === 'A' && s.custom && (
            <label>
              自定义数据可补充模拟凭据（替代原单据）
              <input
                value={supplement}
                onChange={(e) => U(e.target.value)}
                placeholder="请填写新凭据编号及收入、成本和费用依据"
              />
            </label>
          )}
          <label>
            改善提议
            <input value={proposal} onChange={(e) => P(e.target.value)} />
          </label>
        </>
      )}
      <button
        className="primary"
        onClick={async () => {
          if (
            await act(
              issue ? 'issue' : 'respond',
              { id: c.id, text: q, due, feedback: { note, proposal, parts, refs, supplement } },
              issue ? '调查任务已送达' : '已提交反馈，自动复查完成',
            )
          )
            open('')
        }}
      >
        {issue ? '确认下发' : '提交反馈并复查'}
      </button>
    </Dialog>
  )
}
