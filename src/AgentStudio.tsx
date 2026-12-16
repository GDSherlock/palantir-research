import {workflows} from './discovery'
import { requestDemo } from './demo-api'
import { lazy, Suspense, useEffect, useState } from 'react'
import {
  Bot,
  Network,
  Database,
  Wrench,
  Workflow,
  FileOutput,
  Play,
  Check,
  Save,
  ArrowRight,
  RotateCcw,
  FlaskConical,
} from 'lucide-react'
import { Scorecard, CompareAnswers } from './Scorecard'
import {
  agents,
  catalog,
  defaults,
  limits,
  type Assessment,
  type Config,
  type Published,
  type Trace,
} from './agents'
import { label } from './domain'
import { Tag, useApp } from './ui'
export function RunTrace({ trace }: { trace: Trace }) {
  return (
    <div className="trace-block">
      <b>{catalog[trace.agent].name}</b>
      <p>{trace.tools.join(' → ') || '没有执行工具'}</p>
      <small>{trace.rule}</small>
      {trace.sources.length > 0 && <small>依据 · {trace.sources.join('、')}</small>}
    </div>
  )
}
async function api<T>(path: string, body?: object): Promise<T> {
  const res = await requestDemo(
    '/api/' + path,
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {},
  )
  const data = await res.json()
  if (!res.ok) throw Error(data.error || '服务请求失败')
  return data
}
const nodes = [
  ['Input', '输入'],
  ['Tools', '工具'],
  ['Reasoning', '判断规则'],
  ['Output', '输出'],
]
const DiscoveryStudio=lazy(()=>import('./DiscoveryStudio'))
export default function Agents({ selected }: { selected?: string }) {
  const { s, c, showChat, toast, go } = useApp()
  const selectedAgent = agents.find((x) => x === selected)
  const exploring = !selectedAgent
  const runId = selected?.startsWith('discovery-') ? selected.slice('discovery-'.length) : ''
  const id = selectedAgent ?? 'insight'
  const [saved, setSaved] = useState<Published>(),
    [draft, setDraft] = useState(defaults),
    [node, N] = useState(0),
    [busy, B] = useState(false),
    [error, E] = useState(''),
    [org, O] = useState(c?.org || '集团'),
    [joint, J] = useState(false),
    [results, R] = useState<{ text: string; trace: Trace; assessment?: Assessment }[]>([])
  const spec = catalog[id],
    cfg = draft[id]
  const changed = JSON.stringify(draft) !== JSON.stringify(saved?.config)
  const valid = agents.every((x) => {
    const a = draft[x]
    return (
      (!a.enabled || a.tools.length > 0) &&
      Number.isInteger(a.threshold) &&
      a.threshold >= 0 &&
      a.threshold <= limits[x]
    )
  })
  async function load() {
    B(true)
    E('')
    try {
      const data = await api<Published>('agents')
      setSaved(data)
      setDraft(data.config)
      R([])
    } catch (e) {
      E((e as Error).message)
    } finally {
      B(false)
    }
  }
  useEffect(() => {
    void load()
  }, [])
  useEffect(() => {
    J(false)
    N(0)
    R([])
  }, [selectedAgent])
  function update(patch: Partial<Config>) {
    setDraft({ ...draft, [id]: { ...cfg, ...patch } })
    R([])
    E('')
  }
  function toggle(field: 'inputs' | 'tools', value: string, on: boolean) {
    const next = on ? [...cfg[field], value] : cfg[field].filter((x) => x !== value)
    if (field === 'inputs')
      update({
        inputs: next,
        tools: cfg.tools.filter((key) => spec.tools.some((t) => t[0] === key && next.includes(t[2]))),
      })
    else update({ tools: next })
  }
  async function run(save: boolean) {
    B(true)
    E('')
    try {
      if (save) {
        const data = await api<Published>('agents', { version: saved?.version, config: draft })
        setSaved(data)
        setDraft(data.config)
        toast('配置 V' + data.version + ' 已发布，下一条助手消息生效')
      } else {
        const result = await api<{ parts: typeof results }>('trial', {
          config: draft,
          question: joint && id !== 'evaluation' ? '综合分析' : spec.question,
          mode: joint && id !== 'evaluation' ? 'auto' : id,
          org,
          id: s.cases.find((x) => x.org === org)?.id,
        })
        R(result.parts)
      }
    } catch (e) {
      E((e as Error).message)
    } finally {
      B(false)
    }
  }
  if (!saved)
    return (
      <div className="panel">
        {error || '读取配置中…'}
        {error && <button onClick={load}>重试</button>}
      </div>
    )
  return (
    <>
      <div className="bar wrap">
        <div className="actions">
          <Network size={18} />
          <b>经营协作组</b>
          {exploring ? <small>模拟探索 · 按工作流独立发布</small> : <>
          <Tag>已发布 V{saved.version}</Tag>
          {changed && <Tag tone="warn">有未发布更改</Tag>}
          <small>本机共享 · 只读工具 · 模拟运行</small>
          </>}
        </div>
        {!exploring && <div className="actions">
          <button
            disabled={busy || !changed}
            onClick={() => {
              setDraft(saved.config)
              R([])
              E('')
            }}
          >
            放弃草稿
          </button>
          <button className="primary" disabled={busy || !changed || !valid} onClick={() => run(true)}>
            <Save />
            发布配置
          </button>
        </div>}
      </div>
      {!exploring && error && (
        <div className="warning" role="alert">
          {error} <button onClick={load}>重新载入</button>
        </div>
      )}
      {!exploring && !valid && <div className="warning">每个启用的 Agent 都需要至少一个工具。请检查阈值范围与数据源。</div>}
      <div className="agent-grid">
        <div className="sheet">
          <div className="cap">
            <Network />
            协作流程
          </div>
          <div className="pad">
            <h3>经营助手 · 问题分流</h3>
            <p>按问题调用对应 Agent。三个业务 Agent 输出后，由质量评估 Agent 核对回答。</p>
          </div>
          <button className={'pick ' + (exploring ? 'chosen' : '')} aria-pressed={exploring} onClick={()=>go(9,'discovery')}>
           <span className="bar"><b>✦　自动探索 Agent</b><Tag>{s.discovery&&workflows(s.discovery).filter(w=>!w.paused).length+' 条启用'}</Tag></span>
           <small>工作流库、工具库与输入数据权限</small>
          </button>
          {agents.map((x, i) => (
            <button
              key={x}
              className={'pick ' + (selectedAgent === x ? 'chosen' : '')}
              aria-pressed={selectedAgent === x}
              onClick={() => {
                go(9, x)
              }}
            >
              <span className="bar">
                <b>
                  0{i + 1}　{catalog[x].name}
                </b>
                <Tag>{draft[x].enabled ? '启用' : '停用'}</Tag>
              </span>
              <small>{catalog[x].mission}</small>
            </button>
          ))}
          <div className="pad">
            <small>输出交给用户复核。催办、派发与审批始终需要人工操作。</small>
          </div>
        </div>
        {/* Keep workflow drafts when switching between agents. */}
        <div className="discovery-pane" hidden={!exploring}>
          <Suspense fallback={<p>正在加载编排画布…</p>}>
            <DiscoveryStudio key={runId} runId={runId} />
          </Suspense>
        </div>
        {!exploring && <>
        <div className="sheet">
          <div className="cap">
            <Bot />
            {id === 'evaluation' ? 'Evaluation Agent' : spec.name + ' Agent'}
            <label className="check" style={{ marginLeft: 'auto' }}>
              <input
                type="checkbox"
                checked={cfg.enabled}
                onChange={(e) => update({ enabled: e.target.checked })}
              />
              启用
            </label>
          </div>
          <div className="pad stack">
            {id === 'evaluation' && (
              <div className="brief">
                <b>评估其他 Agent 的回答</b>
                <p>
                  默认关键事实 80 分、来源 20 分。仅选一项时按 100 分计算。只评估已启用的业务
                  Agent，也可在下方粘贴两份回答对比。
                </p>
              </div>
            )}
            <div className="nodebar">
              {nodes.map(([en, cn], i) => {
                const Icon = [Database, Wrench, Workflow, FileOutput][i]
                return (
                  <button className={i === node ? 'on' : ''} onClick={() => N(i)} key={en}>
                    <Icon />
                    <b>{en}</b>
                    <small>{cn}</small>
                  </button>
                )
              })}
            </div>
            <div className="config-params stack">
              {node < 2 ? (
                <>
                  <h3>{node ? '允许调用哪些工具？' : '允许读取哪些数据？'}</h3>
                  <p>
                    {node
                      ? '工具仅在数据源已勾选时可用。'
                      : '数据范围受提问者的角色限制。取消数据源时会同时关闭依赖它的工具。'}
                  </p>
                  {spec.tools.map(([key, name, source]) => (
                    <label className="config-row" key={key}>
                      <input
                        type="checkbox"
                        checked={node ? cfg.tools.includes(key) : cfg.inputs.includes(source)}
                        disabled={!!node && !cfg.inputs.includes(source)}
                        onChange={(e) =>
                          toggle(node ? 'tools' : 'inputs', node ? key : source, e.target.checked)
                        }
                      />
                      <span>
                        <b>{node ? name : source}</b>
                        <small>{node ? '依赖 ' + source + ' · ' + key : '可用于' + name}</small>
                      </span>
                      <Tag>只读</Tag>
                    </label>
                  ))}
                </>
              ) : node === 2 ? (
                <>
                  <h3>判断条件</h3>
                  <label>
                    {spec.threshold}
                    <input
                      type="number"
                      min="0"
                      max={limits[id]}
                      value={Number.isNaN(cfg.threshold) ? '' : cfg.threshold}
                      onChange={(e) => update({ threshold: e.target.valueAsNumber })}
                    />
                  </label>
                  <p>
                    {
                      [
                        '比较变动绝对值与阈值，达到阈值时建议优先核查。',
                        '优先识别受阻任务，并筛出指定天数内到期的事项。',
                        '仅当凭据齐全且净目标为正时计算覆盖率。低于阈值建议复议。',
                        '按核对项累计分数，达到通过线标为通过，低于通过线时列出未匹配项。',
                      ][agents.indexOf(id)]
                    }
                  </p>
                  {id !== 'evaluation' && !cfg.tools.includes(spec.tools[id === 'strategy' ? 1 : 0][0]) && (
                    <small>相应工具已关闭，当前阈值不参与判断。</small>
                  )}
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={cfg.advice}
                      onChange={(e) => update({ advice: e.target.checked })}
                    />
                    {id === 'evaluation' ? '显示改进建议' : '输出行动建议'}
                  </label>
                </>
              ) : (
                <>
                  <h3>生成方式</h3>
                  <label>
                    回复格式
                    <select
                      value={cfg.format}
                      onChange={(e) => update({ format: e.target.value as Config['format'] })}
                    >
                      {['经营简报', '要点清单', 'JSON'].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={cfg.cite}
                      onChange={(e) => update({ cite: e.target.checked })}
                    />
                    {id === 'evaluation' ? '在评分中列出核对依据' : '在回答中列出来源'}
                  </label>
                  <p>发布后用于 AI 助手，运行记录保留工具与证据摘要。</p>
                </>
              )}
            </div>
            <div className="bar wrap">
              <button onClick={() => update(defaults()[id])}>
                <RotateCcw />
                恢复本项默认
              </button>
              {node < 3 ? (
                <button onClick={() => N(node + 1)}>
                  {nodes[node + 1][1]}
                  <ArrowRight />
                </button>
              ) : (
                <button onClick={() => run(false)} disabled={!valid || busy}>
                  预览输出
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="sheet">
          <div className="cap">
            <FlaskConical />
            试运行
            <button className="link" onClick={showChat}>
              打开助手
            </button>
          </div>
          <div className="pad stack">
            <label>
              测试范围
              <select
                value={org}
                onChange={(e) => {
                  O(e.target.value)
                  R([])
                }}
              >
                {Object.keys(s.prior).map((x) => (
                  <option value={x} key={x}>
                    {label(x)}
                  </option>
                ))}
              </select>
            </label>
            {id !== 'evaluation' && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={joint}
                  onChange={(e) => {
                    J(e.target.checked)
                    R([])
                  }}
                />
                联合试运行
              </label>
            )}
            <div className="brief">{joint ? '综合分析经营情况、任务和会议' : spec.question}</div>
            <button className="primary" onClick={() => run(false)} disabled={busy || !valid || !cfg.enabled}>
              <Play />
              {id === 'evaluation' ? '评估业务 Agent' : '运行草稿'}
            </button>
            {!results.length && <small>基于当前演示数据，试运行不会发布配置或修改业务记录。</small>}
            {results.length > 0 && draft.evaluation.enabled && (
              <Scorecard
                reports={results.flatMap((x) => (x.assessment ? [x.assessment] : []))}
                open={id === 'evaluation'}
              />
            )}
            {results.length > 0 && id === 'evaluation' && !results.some((x) => x.assessment) && (
              <p>暂无参评结果，请启用业务 Agent。</p>
            )}
            {results.map((x) => (
              <div className="stack tight" key={x.trace.agent}>
                <RunTrace trace={x.trace} />
                <div className="answer">
                  <Check size={14} /> {x.text}
                </div>
              </div>
            ))}
          </div>
        </div>
        </>}
      </div>
      {id === 'evaluation' && <CompareAnswers key={org} org={org} settings={draft} valid={valid} />}
    </>
  )
}
