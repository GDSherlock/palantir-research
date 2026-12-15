import React, { useEffect, useRef, useState } from 'react'
import { Building2, Check, ChevronRight, ChevronDown, CircleAlert, Sparkles } from 'lucide-react'
import { label, member, pct, spread, ver, type State } from './domain'
import {
  reportCaseId,
  actualCount,
  adverse,
  comparison,
  display,
  explain,
  flatten,
  periods,
  report,
  reports,
  timeLabel,
  variance,
  type Line,
  type Scope,
} from './report'
import { Dialog, Tabs, useApp } from './ui'
import './operating.css'

export function CompanyMenu() {
  const { s, go, page, o } = useApp()
  const [position, set] = useState<{ left: number; top: number }>()
  const trigger = useRef<HTMLButtonElement>(null)
  const timer = useRef<number>(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const options = member(s.role) ? [s.role] : ['集团', 'A', 'B', 'C']
  function close() {
    clearTimeout(timer.current)
    set(undefined)
  }
  function show() {
    clearTimeout(timer.current)
    const el = trigger.current!
    set({
      left: matchMedia('(hover:hover) and (min-width: 901px)').matches ? 186 : el.parentElement!.getBoundingClientRect().right,
      top: Math.max(0, Math.min(el.getBoundingClientRect().top, innerHeight - 210)),
    })
  }
  const leave = () => {
    timer.current = window.setTimeout(close, 180)
  }
  useEffect(() => {
    if (!position) return
    const dismiss = (e: Event) => {
      if (!(e.target as Element).closest?.('.company-pop,.company-toggle')) close()
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', dismiss)
    document.addEventListener('keydown', escape)
    document.addEventListener('focusin', dismiss)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', dismiss)
      document.removeEventListener('keydown', escape)
      document.removeEventListener('focusin', dismiss)
      window.removeEventListener('resize', close)
    }
  }, [position])
  return (
    <>
      <button
        title="经营"
        className={'company-toggle ' + (page === 10 ? 'current' : '')}
        aria-expanded={!!position}
        aria-label="经营"
        ref={trigger}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') show()
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') leave()
        }}
        onClick={(e) => {
          if (position && e.detail === 0) close()
          else show()
        }}
      >
        <Building2 />
        <span>经营　›</span>
      </button>
      {position && (
        <div
          className="company-pop"
          style={position}
          onPointerEnter={() => clearTimeout(timer.current)}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') leave()
          }}
        >
          {options.map((x) => (
            <button
              key={x}
              className={page === 10 && o === x ? 'current' : ''}
              onClick={() => {
                close()
                go(10, undefined, x)
              }}
            >
              {label(x)}
              {page === 10 && o === x && <Check />}
            </button>
          ))}
        </div>
      )}
    </>
  )
}

type Props = { q: Scope; change: (v: Scope) => void }
export function Operating({ q, change }: Props) {
  const { s, o, go, open, modal } = useApp()
  const data = report(s, o, q)
  const roots = data.tabs[q.tab]
  const [query, search] = useState(''),
    [only, filter] = useState(false),
    [expanded, expand] = useState<string[]>(['p', 'c', 'c0'])
  function update(p: Partial<Scope>) {
    change({ ...q, ...p })
  }
  function locate(id: string, tab = q.tab) {
    search('')
    filter(false)
    expand(
      flatten(data.tabs[tab])
        .filter((x) => flatten(x.children).some((y) => y.id === id))
        .map((x) => x.id),
    )
    update({ tab, line: id })
    requestAnimationFrame(() => document.getElementById('line-' + id)?.scrollIntoView({ block: 'center' }))
  }
  const selected = data.find(q.line) ?? roots[0]
  useEffect(() => {
    if (q.line !== 'p') locate(q.line)
  }, [o])
  const idx = q.period === 1 ? 3 : 2
  const match = (x: Line) => x.name.includes(query.trim()) && (!only || adverse(x))
  function rows(list: Line[], depth = 0): React.ReactNode {
    return list.map((l) => {
      const children = l.children.length > 0,
        forced = !!query.trim() || only
      if (forced && !flatten([l]).some(match)) return null
      const shown = forced || expanded.includes(l.id)
      const [value, budget, previous, prior] = l.values
      const details = () => {
        update({ line: l.id })
        open('report')
      }
      return (
        <React.Fragment key={l.id}>
          <tr id={'line-' + l.id} className={selected.id === l.id ? 'marked' : ''}>
            <td style={{ paddingLeft: 12 + depth * 20 }}>
              {children ? (
                <button
                  className="plain"
                  disabled={forced}
                  aria-label={(shown ? '收起' : '展开') + l.name}
                  aria-expanded={shown}
                  onClick={() => expand(shown ? expanded.filter((x) => x !== l.id) : [...expanded, l.id])}
                >
                  {shown ? <ChevronDown /> : <ChevronRight />}
                </button>
              ) : (
                <span className="indent" />
              )}
              <button className={depth ? 'plain' : 'plain root-line'} onClick={details}>
                {l.name}
              </button>
              {adverse(l) && (
                <button className="plain red" aria-label={l.name + '异常'} onClick={details}>
                  <CircleAlert />
                </button>
              )}
              {l.org && l.org !== 'D' && (
                <button className="link" onClick={() => go(10, l.id.split('-')[0], l.org)}>
                  查看详情 ›
                </button>
              )}
            </td>
            <td>{display(l, prior)}</td>
            <td>{display(l, budget)}</td>
            {q.period !== 1 && <td>{q.period === 2 && q.version === 1 ? '—' : display(l, previous)}</td>}
            <td>
              <b>{display(l, value)}</b>
            </td>
            <td className={adverse(l) ? 'red' : ''}>{variance(l, value - budget)}</td>
            <td>{q.period === 2 && q.version === 1 ? '—' : variance(l, value - l.values[idx])}</td>
            {q.period === 0 && <td>{variance(l, value - prior)}</td>}
            <td>{pct(value, budget)}</td>
          </tr>
          {children && shown && rows(l.children, depth + 1)}
        </React.Fragment>
      )
    })
  }
  return (
    <div className="stack operating">
      <div className="bar wrap">
        <Tabs items={periods} i={q.period} set={(period) => update({ period })} />
        <div className="actions">
          {q.period === 2 ? (
            <select
              aria-label="预测版本"
              value={q.version}
              onChange={(e) => update({ version: +e.target.value })}
            >
              {s.versions.map((_, i) => (
                <option key={i} value={i + 1}>
                  {ver(i + 1)} · {i + 1} 月预测
                </option>
              ))}
            </select>
          ) : (
            <select
              aria-label="经营月份"
              value={q.month}
              onChange={(e) => update({ month: +e.target.value })}
            >
              {Array.from({ length: actualCount(s, o) }, (_, i) => (
                <option key={i} value={i + 1}>
                  {timeLabel({ ...q, month: i + 1 })}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
      <div className="sheet factstrip">
        {data.cards.map((l) => (
          <button
            key={l.id}
            onClick={() =>
              locate(
                l.id,
                data.tabs.findIndex((t) => flatten(t).some((x) => x.id === l.id)),
              )
            }
          >
            <span>{l.name}</span>
            <b>
              {display(l, l.values[0])} <small>{l.unit === '亿元' ? '亿元' : ''}</small>
            </b>
            <small className={adverse(l) ? 'red' : ''}>较预算 {variance(l, l.values[0] - l.values[1])}</small>
          </button>
        ))}
      </div>
      <section className="sheet">
        <div className="bar wrap pad">
          <Tabs
            items={reports}
            i={q.tab}
            set={(tab) => {
              search('')
              filter(false)
              update({ tab, line: data.tabs[tab][0].id })
              expand(['p', 'c', 'c0'])
            }}
          />
          <div className="actions">
            <input
              aria-label="搜索指标"
              placeholder="搜索指标"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <button className={only ? 'on' : ''} aria-pressed={only} onClick={() => filter(!only)}>
              仅看异常
            </button>
            <button
              disabled={!!query || only}
              onClick={() =>
                expand(expanded.length === flatten(roots).length ? [] : flatten(roots).map((x) => x.id))
              }
            >
              {expanded.length === flatten(roots).length ? '全部收起' : '全部展开'}
            </button>
          </div>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>指标名称 · 亿元 / %</th>
                <th>{q.period === 2 ? '上年实际' : '去年同期'}</th>
                <th>{['当月', '累计', '年度'][q.period]}预算</th>
                {q.period !== 1 && <th>{q.period ? '上版预测' : '上月实际'}</th>}
                <th>{['当月实际', '累计实际', '全年预测'][q.period]}</th>
                <th>预算偏差</th>
                <th>{['环比变动', '同比变动', '预测变动'][q.period]}</th>
                {!q.period && <th>同比变动</th>}
                <th>预算比</th>
              </tr>
            </thead>
            <tbody>{rows(roots)}</tbody>
          </table>
        </div>
        {!flatten(roots).some(match) && <p className="pad">没有符合条件的指标</p>}
        <div className="pad">
          <small>
            模拟数据 ·
            红色标记表示相对预算不利。科目和维度按假设比例拆分，金额单位为亿元，比例变动用百分点表示。
            {q.tab === 2 || q.tab === 3
              ? '简化模型假设期初资产固定，利润全部留存并转为现金，无投资及筹资净流入。'
              : ''}
          </small>
        </div>
      </section>
      {modal === 'report' && <Detail q={q} l={selected} dimensions={data.dimensions} locate={locate} />}
    </div>
  )
}
function trend(s: State, o: string, q: Scope, l: Line) {
  return Array.from({ length: q.period === 2 ? q.version : q.month }, (_, i) => {
    const point = { ...q, ...(q.period === 2 ? { version: i + 1 } : { month: i + 1 }) }
    return {
      name: q.period === 2 ? ver(i + 1) : i + 1 + ' 月',
      value: report(s, o, point).find(l.id)!.values[0],
    }
  })
}
function Detail({
  q,
  l,
  dimensions,
  locate,
}: {
  q: Scope
  l: Line
  dimensions: string[][]
  locate: (id: string) => void
}) {
  const { s, o, go, showChat, act, busy } = useApp()
  const [tab, set] = useState(0),
    [dim, pick] = useState(0)
  const group = o === '集团',
    org = l.org ?? o
  const related = s.cases.filter(
    (x) => (org === '集团' || x.org === org) && s.versions.length >= 6 && (q.period !== 2 || q.version >= 6),
  )
  const analysis = explain(s, o, q)
  const points = trend(s, o, q, l)
  const columns = group
    ? l.children.map((x) => ({ name: x.name, value: x.values[0], org: x.org }))
    : dimensions[dim].map((name, i) => ({
        name,
        value:
          dim === 0 && l.children[i]?.name === name
            ? l.children[i].values[0]
            : spread(l.values[0], [42 - dim * 3, 28, 18, 12 + dim * 3])[i],
        org: undefined,
      }))
  const create = async () => {
    const res = await act('reportCase', { org, scope: { ...q, version: 6 } })
    const item = res?.cases.find((x) => x.org === org && x.id === reportCaseId(org, q))
    if (item) go(2, item.id)
  }
  return (
    <Dialog side title={label(o) + ' · ' + l.name}>
      <small>
        {reports[q.tab]} / {timeLabel(q)} · {periods[q.period]}
      </small>
      <h2>
        {display(l, l.values[0])} {l.unit === '亿元' ? '亿元' : ''}　
        <small>较预算 {variance(l, l.values[0] - l.values[1])}</small>
      </h2>
      {l.basis && <p>{l.basis}</p>}
      <Tabs items={['趋势分析', '维度拆解', '驱动归因', '证据']} i={tab} set={set} />
      {tab === 0 &&
        points.map((x) => (
          <div key={x.name} className="report-bar">
            <span>{x.name}</span>
            <meter
              min={0}
              max={Math.max(1, ...points.map((y) => Math.abs(y.value)))}
              value={Math.abs(x.value)}
            />
            <b>{display(l, x.value)}</b>
          </div>
        ))}
      {tab === 1 &&
        (l.unit === '%' || l.org ? (
          <p>该指标不可按金额分摊，请查看对应公司或基础科目。</p>
        ) : (
          <>
            {!group && (
              <select aria-label="分析维度" value={dim} onChange={(e) => pick(+e.target.value)}>
                {['产品', '区域', '渠道', '客群'].map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </select>
            )}
            {columns.map((x) => (
              <div key={x.name} className="bar">
                <span>{x.name}</span>
                <b>{display(l, x.value)}</b>
                {x.org && x.org !== 'D' && <button onClick={() => go(10, l.id, x.org)}>查看详情</button>}
              </div>
            ))}
            <small>{group ? '按集团合并范围汇总。' : '按模拟权重分摊，各维度独立，不可跨维度加总。'}</small>
          </>
        ))}
      {tab === 2 && (
        <>
          <small>
            {analysis.items.length
              ? '相对' + comparison(q) + ' · 模拟贡献，叶节点按假设权重拆分，待业务核实'
              : '首版无上版可比较。'}
          </small>
          {analysis.items.map((x) => (
            <div key={x.name} className="bar">
              {x.name}
              <b>{variance(l, x.value)}</b>
            </div>
          ))}
        </>
      )}
      {tab === 3 && (
        <>
          <p>
            {timeLabel(q)} · {label(o)} · {l.name}，预算 {display(l, l.values[1])}，上年
            {q.period === 2 ? '实际' : '同期'} {display(l, l.values[3])}。
          </p>
          <small>来源为演示账本及模拟拆分规则。关联事项中的单据需单独核实。</small>
          {related.map((c) => (
            <p key={c.id}>
              {c.id} · {c.explanation}
            </p>
          ))}
        </>
      )}
      {l.children.length > 0 && !group && (
        <div className="actions">
          {l.children.map((x) => (
            <button
              key={x.id}
              onClick={() => {
                locate(x.id)
                set(2)
              }}
            >
              {x.name} ›
            </button>
          ))}
        </div>
      )}
      <h3>关联经营事项</h3>
      {related.map((c) => (
        <button key={c.id} onClick={() => go(2, c.id)}>
          {label(c.org)} · {c.title}
        </button>
      ))}
      {!related.length && <small>暂无关联的 V06 事项</small>}
      <div className="actions">
        <button className="primary" onClick={showChat}>
          <Sparkles />
          询问 AI
        </button>
        {org !== '集团' &&
          !member(s.role) &&
          (q.period !== 2 || q.version === 6) &&
          s.versions.length === 6 && (
            <button disabled={busy} onClick={create}>
              创建经营事项
            </button>
          )}
      </div>
    </Dialog>
  )
}
