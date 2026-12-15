import { report, timeLabel, reports, type Scope as ReportScope } from './report'
import { requestDemo } from './demo-api'
import { useEffect, useRef, useState } from 'react'
import { Sparkles, Send, Square, RefreshCw, Settings2, PanelRightClose } from 'lucide-react'
import { label, member, metrics, ver, type Key } from './domain'
import { Scorecard } from './Scorecard'
import { agents, catalog, type Assessment, type Mode, type Trace, type StreamEvent } from './agents'
import { useApp, Link } from './ui'
import { RunTrace } from './AgentStudio'
type Scope = {
  reportScope?: ReportScope
  context?: string
  org: string
  metric: Key
  version: number
  base: number
  id?: string
}
type Turn = {
  scope: Scope
  question: string
  answer: string
  traces: Trace[]
  reports?: Assessment[]
  mode: Mode
  version?: number
  status: '生成中' | '已停止' | '完成' | '失败'
  error?: string
}
export function Chat({
  visible,
  collapse,
  reportScope,
}: {
  reportScope?: ReportScope
  visible: boolean
  collapse: () => void
}) {
  const { s, c, page, o, metric, version, base, go } = useApp()
  const line = reportScope ? report(s, o, reportScope).find(reportScope.line) : undefined
  const item = c && [2, 3, 4, 7, 9].includes(page) ? c : undefined,
    org = item?.org || o,
    k = item ? 'p' : (line?.key ?? metric),
    v = item ? 6 : version,
    b = item ? 5 : base,
    scope: Scope = {
      reportScope,
      context: reportScope
        ? timeLabel(reportScope) + ' · ' + reports[reportScope.tab] + ' · ' + line?.name
        : undefined,
      org,
      metric: k,
      version: v,
      base: b,
      id: item?.id,
    }
  const [mode, M] = useState<Mode>('auto'),
    [q, Q] = useState(''),
    [history, H] = useState<Turn[]>([])
  const active = useRef<AbortController | null>(null),
    log = useRef<HTMLDivElement>(null),
    scroll = useRef(true)
  const running = history.at(-1)?.status === '生成中'
  useEffect(
    () => () => {
      active.current?.abort()
      active.current = null
    },
    [],
  )
  useEffect(() => {
    if (visible && scroll.current && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [history, visible])
  async function ask(value: string, selected = mode, source = scope) {
    const question = value.trim()
    if (!question || active.current) return
    const controller = new AbortController()
    active.current = controller
    Q('')
    scroll.current = true
    let turn: Turn = { question, scope: source, answer: '', traces: [], mode: selected, status: '生成中' }
    const initial = turn
    H((prev) => [...prev, initial])
    function update(change: Partial<Turn>) {
      if (active.current !== controller) return
      const next = { ...turn, ...change }
      turn = next
      H((prev) => [...prev.slice(0, -1), next])
    }
    try {
      const response = await requestDemo('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, mode: selected, ...source }),
        signal: controller.signal,
      })
      if (!response.ok) throw Error((await response.json()).error)
      if (!response.body) throw Error('没有收到响应流')
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let buffer = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        const lines = (buffer + value).split('\n')
        buffer = lines.pop()!
        for (const line of lines) {
          if (!line.trim()) continue
          const event: StreamEvent = JSON.parse(line)
          if ('trace' in event) update({ traces: [...turn.traces, event.trace], version: event.version })
          else if ('delta' in event) update({ answer: turn.answer + event.delta })
          else update({ status: '完成', reports: event.reports })
        }
      }
      if (turn.status !== '完成') throw Error('连接中断，请重试')
    } catch (error) {
      update(
        controller.signal.aborted
          ? { status: '已停止' }
          : { status: '失败', error: (error as Error).message },
      )
    } finally {
      if (active.current === controller) active.current = null
    }
  }
  return (
    <aside
      id="assistant"
      aria-labelledby="assistant-title"
      className="chat-pane"
      hidden={!visible}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.nativeEvent.isComposing) collapse()
      }}
    >
      <header className="bar">
        <h2 id="assistant-title">
          <Sparkles size={17} /> AI 助手
        </h2>
        <div className="actions">
          {!member(s.role) && (
            <button className="link" onClick={() => go(9)}>
              <Settings2 />
              Agent 配置
            </button>
          )}
          <button className="icon" aria-label="收起助手" title="收起助手" onClick={collapse}>
            <PanelRightClose />
          </button>
        </div>
      </header>
      <div className="chat-context">
        <b>
          {label(org)} / {line?.name ?? metrics[k]}
        </b>
        <small>
          {scope.context ?? ver(v) + ' 对 ' + ver(b)} {item && ' · ' + item.id}
        </small>
      </div>
      <div
        ref={log}
        className="chat-log"
        role="log"
        onScroll={(e) => {
          const el = e.currentTarget
          scroll.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 50
        }}
      >
        {!history.length && (
          <div className="stack tight">
            <h2>想了解哪件事？</h2>
            <p>
              可以追查利润变化、查找受阻的任务，或核对会议决议。综合分析会调用三个业务 Agent，质量评估 Agent
              会核对回答。
            </p>
          </div>
        )}
        {history.map((h, i) => (
          <div className="exchange stack tight" key={i}>
            <b className="ask">{h.question}</b>
            {(h.scope.context !== scope.context ||
              h.scope.org !== org ||
              h.scope.metric !== k ||
              h.scope.version !== v ||
              h.scope.base !== b ||
              h.scope.id !== item?.id) && (
              <small className="past-context">
                提问时 · {label(h.scope.org)} /{' '}
                {h.scope.context ??
                  metrics[h.scope.metric] + ' ' + ver(h.scope.version) + ' 对 ' + ver(h.scope.base)}{' '}
                {h.scope.id}
              </small>
            )}
            <small>
              {h.traces.map((t) => catalog[t.agent].name).join(' → ') || '经营助手'}{' '}
              {h.version ? '· V' + h.version : ''} · {h.status}
            </small>
            <div className={'answer ' + (h.status === '生成中' ? 'writing' : '')}>{h.answer}</div>
            {h.reports?.length && h.status === '完成' ? (
              <Scorecard reports={h.reports} open={h.mode === 'evaluation'} />
            ) : null}
            {h.error && <p className="red">{h.error}</p>}
            {h.status !== '生成中' && h.traces.length > 0 && (
              <details>
                <summary>工具与判断依据</summary>
                {h.traces.map((t) => (
                  <RunTrace key={t.agent} trace={t} />
                ))}
              </details>
            )}
            <div className="actions">
              {h.status === '完成' &&
                h.traces.map(
                  (t) =>
                    t.next && (
                      <Link
                        key={t.agent}
                        onClick={() => go(t.next!.page, t.next!.id, t.next!.org ?? h.scope.org)}
                      >
                        {t.next.title}
                      </Link>
                    ),
                )}
              {h.status !== '生成中' && !running && (
                <button className="link" onClick={() => ask(h.question, h.mode, h.scope)}>
                  <RefreshCw />
                  重新生成
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="actions chat-prompts">
        {(mode === 'auto'
          ? ['为什么会下降？', '有哪些证据？', '谁在跟进？', '批准了哪个方案？', '综合分析', '评估模型表现']
          : [catalog[mode].question]
        ).map((x) => (
          <button key={x} disabled={running} onClick={() => ask(x)}>
            {x}
          </button>
        ))}
      </div>
      <form
        className="stack tight"
        onSubmit={(e) => {
          e.preventDefault()
          void ask(q)
        }}
      >
        <div className="bar">
          <select
            aria-label="选择 Agent"
            disabled={running}
            value={mode}
            onChange={(e) => M(e.target.value as Mode)}
          >
            <option value="auto">自动分流</option>
            {agents.map((x) => (
              <option key={x} value={x}>
                {x === 'evaluation' ? 'Evaluation Agent · 质量评估' : catalog[x].name + ' Agent'}
              </option>
            ))}
          </select>
          <small>模拟 Agent</small>
        </div>
        <div className="bar">
          <input
            maxLength={600}
            value={q}
            placeholder="基于当前页面追问"
            onChange={(e) => Q(e.target.value)}
          />
          {running ? (
            <button type="button" onClick={() => active.current?.abort()}>
              <Square />
              停止生成
            </button>
          ) : (
            <button className="primary" aria-label="发送" type="submit" disabled={!q.trim()}>
              <Send />
            </button>
          )}
        </div>
      </form>
    </aside>
  )
}
