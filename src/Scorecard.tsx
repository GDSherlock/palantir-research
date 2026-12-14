import { useState } from 'react'
import { ListChecks, CheckCircle2, AlertCircle, Scale } from 'lucide-react'
import { type Assessment, type Settings, type Specialist, specialists, catalog } from './agents'
import { label, ver, fmt } from './domain'
import { evaluate, questions } from './evaluation'
import { useApp } from './ui'

export function Scorecard({ reports, open = false }: { reports: Assessment[]; open?: boolean }) {
  if (!reports.length) return null
  return (
    <section className="score-panel" aria-label="质量评估报告">
      <div className="bar wrap">
        <b>
          <ListChecks size={17} /> Evaluation Agent
        </b>
        <small>通过线 {reports[0].threshold} 分</small>
      </div>
      {reports.map((r, i) => (
        <details className="grade" key={i} open={open || !r.passed}>
          <summary>
            <span>{r.name}</span>
            <span className={r.passed ? 'green' : 'red'}>
              {r.score} 分 · {r.passed ? '通过' : '需复核'}
            </span>
          </summary>
          {r.format === 'JSON' ? (
            <pre>{JSON.stringify(r, null, 2)}</pre>
          ) : (
            <>
              {r.checks.map((x) => (
                <div className="grade-row" key={x.label}>
                  {x.matched ? (
                    <CheckCircle2 size={14} className="green" />
                  ) : (
                    <AlertCircle size={14} className="red" />
                  )}
                  <span>{x.label}</span>
                  <small>{x.matched ? '+' + x.points : '−' + x.points}</small>
                </div>
              ))}
              {r.source && <small>核对依据 · {r.source}</small>}
              {r.advice &&
                (r.format === '要点清单' ? (
                  <ul>
                    {r.checks
                      .filter((x) => !x.matched)
                      .map((x) => (
                        <li key={x.label}>请核对 {x.label}</li>
                      ))}
                  </ul>
                ) : (
                  <p>{r.advice}</p>
                ))}
            </>
          )}
        </details>
      ))}
      <small>规则匹配仅检查列出的要点。未匹配可能源于表述差异，分数仅供人工复核。</small>
    </section>
  )
}

export function CompareAnswers({ org, settings, valid }: { org: string; settings: Settings; valid: boolean }) {
  const { s } = useApp()
  const [id, set] = useState<Specialist>('insight'),
    [answers, A] = useState(['', '']),
    [names, N] = useState(['模型 A', '模型 B']),
    [run, R] = useState(false)
  const v = s.versions.length,
    b = v - 1
  const scope = { org, v, b, k: 'p' as const, daysAhead: settings.action.threshold }
  function sample() {
    const prev = s.versions[b - 1][org].p,
      cur = s.versions[v - 1][org].p
    set('insight')
    A([
      '净利润从 ' +
        fmt(prev) +
        ' 到 ' +
        fmt(cur) +
        ' 亿元，变化 ' +
        fmt(cur - prev, true) +
        ' 亿元。来源：' +
        ver(v) +
        ' / ' +
        ver(b),
      '净利润从 ' + fmt(prev) + ' 到 ' + fmt(cur + 1000) + ' 亿元，建议核实。',
    ])
    N(['示例 A', '示例 B'])
    R(false)
  }
  return (
    <div className="sheet compare-answers">
      <div className="cap">
        <Scale />
        同题对比 <small>粘贴两个模型的回答 · 仅在当前页面计算</small>
        <button onClick={sample}>填入对比示例</button>
      </div>
      <div className="pad stack">
        <div className="actions">
          <select
            aria-label="评估题目"
            value={id}
            onChange={(e) => {
              set(e.target.value as Specialist)
              R(false)
              A(['', ''])
            }}
          >
            {specialists.map((x) => (
              <option key={x} value={x}>
                {catalog[x].name}
              </option>
            ))}
          </select>
          <b>
            {label(org)} · {ver(v)} 对 {ver(b)}
          </b>
          <small>{questions[id]}</small>
        </div>
        <div className="grid2">
          {answers.map((x, i) => (
            <div key={i} className="stack tight">
              <input
                aria-label={'模型名称 ' + (i + 1)}
                value={names[i]}
                maxLength={40}
                onChange={(e) => {
                  N(names.map((n, j) => (i === j ? e.target.value : n)))
                  R(false)
                }}
              />
              <textarea
                aria-label={'模型回答 ' + (i + 1)}
                value={x}
                maxLength={6000}
                placeholder="粘贴模型对上述问题的回答"
                onChange={(e) => {
                  A(answers.map((n, j) => (i === j ? e.target.value : n)))
                  R(false)
                }}
              />
              {run && valid && settings.evaluation.enabled && (
                <Scorecard open reports={[evaluate(s, scope, id, x, settings.evaluation, names[i])]} />
              )}
            </div>
          ))}
        </div>
        <div className="actions">
          <button
            disabled={!valid || !settings.evaluation.enabled || [...names, ...answers].some((x) => !x.trim())}
            className="primary"
            onClick={() => R(true)}
          >
            评估两份回答
          </button>
          <small>使用当前草稿规则，不调用外部模型。示例 B 故意包含错误金额。</small>
        </div>
      </div>
    </div>
  )
}
