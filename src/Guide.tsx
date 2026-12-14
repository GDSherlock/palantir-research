import { useState, useEffect } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  MousePointerClick,
  X,
} from 'lucide-react'
import { Bridge, Dialog, useApp } from './ui'
import { Evidence } from './Relations'
import { fmt, member, pct, receiptData, row, simulate, sum, template } from './domain'
import { catalog, specialists } from './agents'

const chapters = [
  [
    '今日经营',
    '找到异常',
    '从首页「经营事项」选中 A 公司，查看预测变化。V05 和 V06 是同一年度的两次预测。',
    '选中利润下调事项',
  ],
  [
    '经营洞察',
    '核查业务凭据',
    '在「信号与证据」中，点击业务单据可查金额和责任人。这里使用成员公司补交后的模拟材料。',
    '点选 L-08 加急运费',
  ],
  [
    '决策工作台',
    '判断延期影响',
    '在基准改善方案中调整采购生效月，观察全年利润的变化。试算不会改变已发布的预测。',
    '把采购生效月调到 10 月',
  ],
  [
    '会议与战略',
    '确定行动方案',
    '管理层在经营会上比较方案，记录决策理由。附条件批准要先核实条件，再由企划分派。',
    '选中基准改善方案',
  ],
  [
    '企划督办',
    '找出谁能解除阻塞',
    '成员公司反馈采购已议价，正在等物流确认排程。企划可以先催办，也可以直接协调前置任务。',
    '预览催办，再选择发起协同',
  ],
  [
    '战略推进',
    '判断是否需要复议',
    '点击「会议与战略 → 战略推进」，同时核对任务验收和结算凭据。',
    '找出反映改善目标兑现程度的指标',
  ],
  [
    'AI 助手',
    '让 Agent 分工调查',
    '从侧栏打开 AI 助手，边看数据边提问。切换页面或收起助手会保留对话。你可以自动分流，也可以指定 Agent。',
    '选择适合调查延期问题的 Agent',
  ],
]
const key = 'chengchuan.guide.v1'
function remember() {
  try {
    localStorage.setItem(key, 'seen')
  } catch {
    /* Private browsing may disable storage. */
  }
}
export function Welcome() {
  const { open, modal } = useApp()
  const [show, set] = useState(() => {
    try {
      return !localStorage.getItem(key)
    } catch {
      return true
    }
  })
  function hide() {
    set(false)
    remember()
  }
  useEffect(() => {
    if (modal === 'guide') {
      set(false)
      remember()
    }
  }, [modal])
  if (!show) return null
  return (
    <div className="welcome bar wrap">
      <div className="actions">
        <BookOpen size={17} />
        <b>第一次使用？</b>
        <span>用 2 分钟跟着 A 公司走一遍，从发现异常到战略复盘。</span>
      </div>
      <div className="actions">
        <button
          className="primary"
          onClick={() => {
            hide()
            open('guide')
          }}
        >
          开始引导
          <ArrowRight />
        </button>
        <button className="plain" onClick={hide}>
          跳过
        </button>
      </div>
    </div>
  )
}
const before = row(500000, 350000, 72000),
  after = row(510000, 365000, 75000)
const response = {
  note: '经营反馈',
  proposal: '分月实施',
  parts: [8000, 5000, 2000, 3000],
  refs: ['O-17', 'Q-21', 'L-08', 'S-11'],
}
export function Guide() {
  const { open, s, go, showChat } = useApp()
  useEffect(() => {
    remember()
  }, [])
  const [i, I] = useState(0),
    [picked, P] = useState(false),
    [ref, R] = useState(1),
    [month, D] = useState(9),
    [choice, C] = useState(-1),
    [mail, M] = useState(false),
    [help, H] = useState(false),
    [ratio, A] = useState(-1),
    [agent, B] = useState('')
  const q = template(),
    group = 292000,
    base = simulate(q, group)
  q.start[1] = month
  const sim = simulate(q, group),
    supported = sum(receiptData.map((r) => r.gross - r.duplicate - r.paid))
  const done = [picked, ref === 2, month === 10, choice === 1, mail && help, ratio === 2, agent === 'action']
  const [page, title, desc, prompt] = chapters[i]
  const answers = [
    '收入增加 1 亿元，成本和费用合计增加 1.8 亿元，利润下调 0.8 亿元。',
    '物流单对应 2,000 万元加急费，由方敏跟进采购与运输排程。',
    '少改善 200 万元。采购节省少了 300 万元，同时与销售措施重叠的金额少了 100 万元。',
    '相对无措施情景净改善 3,000 万元。企划分派报价、采购和合同三项行动。',
    '物流确认排程后，企划验收协同任务，采购负责人再确认恢复。仍受阻时可升级上会。',
    '三项任务已全部验收，凭据支持估计仅覆盖 53.33%，可提请复议并核对差额。',
    '行动协调 Agent 能查任务台账和延期风险。选择「综合分析」可串联三方结果，并由质量评估 Agent 核对回答。',
  ]
  const tried = [false, false, false, choice !== -1, false, ratio !== -1, !!agent][i]
  const hints = [
    '',
    '',
    '',
    '基准方案分月实施，预计集团利润为 29.45 亿元。',
    '',
    '请用凭据支持估计除以净改善目标。',
    '请找能读取任务台账的 Agent。',
  ]
  return (
    <Dialog title="演示教程" wide>
      <div className="guide">
        <div className="chapters">
          {chapters.map(([p, t], n) => (
            <button
              aria-label={p + ' · ' + t}
              aria-current={i === n ? 'step' : undefined}
              className={i === n ? 'on' : ''}
              key={p}
              onClick={() => I(n)}
            >
              {done[n] ? <CheckCircle2 /> : <span>{n + 1}</span>}
              {p}
              <ChevronRight />
            </button>
          ))}
        </div>
        <div className="lesson stack" key={i}>
          <div>
            <small>
              第 {i + 1} / {chapters.length} 步　·　{page}　·　独立练习，不写入业务数据
            </small>
            <h2>{title}</h2>
            <p>{desc}</p>
          </div>
          <div className="lesson-prompt">
            <MousePointerClick size={16} />
            {prompt}
          </div>
          {i === 0 && (
            <>
              <button className={'bar wrap exercise ' + (picked ? 'chosen' : '')} onClick={() => P(true)}>
                <b>A 公司利润预测下调</b>
                <span>7.80 → 7.00 亿元</span>
                <b className="red">−8,000 万</b>
              </button>
              {picked && <Bridge a={before} b={after} />}
            </>
          )}
          {i === 1 && (
            <Evidence
              item={{ id: 'tutorial', inputs: [before, after], tasks: [] }}
              response={response}
              initialIndex={ref}
              onSelect={R}
            />
          )}
          {i === 2 && (
            <div className="sheet pad stack">
              <label>
                采购生效月 · {month} 月
                <input
                  type="range"
                  min="9"
                  max="11"
                  value={month}
                  onChange={(e) => D(e.target.valueAsNumber)}
                />
              </label>
              <div className="actions">
                {[9, 10, 11].map((x) => (
                  <button key={x} className={month === x ? 'on' : ''} onClick={() => D(x)}>
                    {x} 月
                  </button>
                ))}
              </div>
              <h2>集团情景利润 {fmt(sim.value)} 亿</h2>
              <p>比 9 月生效少改善 {base.net - sim.net} 万元</p>
            </div>
          )}
          {i === 3 && (
            <div className="compare">
              {[0, 1, 2].map((n) => {
                const x = template(n),
                  v = simulate(x, group)
                return (
                  <button key={n} className={choice === n ? 'chosen' : ''} onClick={() => C(n)}>
                    {x.name}
                    <strong>{fmt(v.value)} 亿</strong>
                    <small>净改善 {v.net} 万元</small>
                  </button>
                )
              })}
            </div>
          )}
          {i === 4 && (
            <>
              <div className="warning">方敏 · 采购议价与合并运单　/　等待物流排程</div>
              <div className="actions">
                <button onClick={() => M(true)}>催办预览</button>
                <button disabled={!mail} onClick={() => H(true)}>
                  发起协同
                </button>
              </div>
              {mail && (
                <div className="soft">
                  方敏，请在 8 月 31 日前反馈排程进展。若推迟一个月，预计少改善 200 万元。
                  {help && <p>协同人 · 物流协调岗　交付物 · 合并运输排程</p>}
                </div>
              )}
            </>
          )}
          {i === 5 && (
            <div className="compare">
              {[
                ['行动验收', '3 / 3'],
                ['目标金额', base.net + ' 万'],
                ['目标覆盖', pct(supported, base.net)],
              ].map(([name, value], n) => (
                <button key={name} className={ratio === n ? 'chosen' : ''} onClick={() => A(n)}>
                  {name}
                  <strong>{value}</strong>
                </button>
              ))}
              <p>凭据支持估计 {supported} 万元</p>
            </div>
          )}
          {i === 6 && (
            <>
              <div className="stack tight">
                {specialists.map((x) => (
                  <button
                    key={x}
                    className={'bar wrap ' + (agent === x ? 'chosen' : '')}
                    onClick={() => B(x)}
                  >
                    {catalog[x].name}
                    <small>{catalog[x].mission}</small>
                  </button>
                ))}
              </div>
              <div className="actions">
                <button onClick={showChat}>打开 AI 助手</button>
                {!member(s.role) && <button onClick={() => go(9)}>进入 Agent 配置</button>}
              </div>
            </>
          )}
          <div aria-live="polite">
            {done[i] ? (
              <div className="guide-ok">
                <CheckCircle2 size={16} /> {answers[i]}
              </div>
            ) : tried ? (
              <p>{hints[i]}</p>
            ) : null}
          </div>
        </div>
        <div className="bar guide-foot">
          <button className="plain" onClick={() => open('')}>
            <X />
            退出教程
          </button>
          <div className="actions">
            <button disabled={i === 0} onClick={() => I(i - 1)}>
              <ArrowLeft />
              上一步
            </button>
            <button className="primary" onClick={() => (i === chapters.length - 1 ? open('') : I(i + 1))}>
              {i === chapters.length - 1 ? '完成教程' : '下一步'}
              <ArrowRight />
            </button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
