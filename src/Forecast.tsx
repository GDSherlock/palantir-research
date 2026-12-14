import { useState } from 'react'
import { ChartNetwork, TriangleAlert } from 'lucide-react'
import { useApp, Dialog, Tabs, Delta, Link, Org, Empty } from './ui'
import {
  label,
  orgs,
  fmt,
  pct,
  money,
  row,
  member,
  metrics,
  keys,
  ver,
  type Row,
  type Key,
  titleCase,
} from './domain'
export function Forecast() {
  const { s, o, go, focus, open, version, base } = useApp()
  const [filter, setF] = useState(''),
    [warn, setWarn] = useState(0),
    [ratio, setRatio] = useState(false)
  const v = Math.min(s.versions.length, version),
    b = Math.min(v - 1, base),
    a = s.versions[b - 1][o],
    cur = s.versions[v - 1][o],
    py = s.prior[o],
    bd = s.budget[o]
  const issues = s.cases.filter((c) => (c.org === o || o === '集团') && v >= 6)
  const list = keys.filter(
    (k) => metrics[k].includes(filter.trim()) && (!warn || (issues.length > 0 && k === 'p')),
  )
  const update = (vo: number, bo: number) => focus(o, 'p', vo, Math.min(bo, vo - 1))
  return (
    <>
      <section className="panel stack">
        <div className="bar wrap">
          <Tabs items={['预测表', '预警视图']} i={warn} set={setWarn} />
          <div className="actions">
            <select aria-label="组织" value={o} onChange={(e) => go(1, undefined, e.target.value)}>
              {Object.keys(s.prior).map((x) => (
                <option key={x} value={x}>
                  {label(x)}
                </option>
              ))}
            </select>
            <select aria-label="预测版本" value={v} onChange={(e) => update(+e.target.value, b)}>
              {s.versions.map(
                (_, i) =>
                  i > 0 && (
                    <option key={i} value={i + 1}>
                      {ver(i + 1)} · {i + 1}月预测
                    </option>
                  ),
              )}
            </select>
            <select aria-label="比较基准" value={b} onChange={(e) => update(v, +e.target.value)}>
              {s.versions.slice(0, v - 1).map((_, i) => (
                <option key={i} value={i + 1}>
                  对比 {ver(i + 1)}
                </option>
              ))}
            </select>
            <input placeholder="筛选指标" value={filter} onChange={(e) => setF(e.target.value)} />
            <Tabs items={['金额', '比率']} i={+ratio} set={(i) => setRatio(!!i)} />
          </div>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  '经营指标',
                  '上年实际',
                  '年度预算',
                  ver(b) + ' 预测',
                  ver(v) + ' 预测',
                  '预测同比',
                  '较预算',
                  '较' + ver(b),
                  '拆解',
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((k) => (
                <tr key={k}>
                  <td>{metrics[k]}</td>
                  {[py, bd, a, cur].map((x, i) => (
                    <td key={i} className={i === 3 ? 'emphasis' : ''}>
                      {i === 3 && k === 'p' && issues.length > 0 ? (
                        <button className="link" onClick={() => go(2, issues[0].id)}>
                          <TriangleAlert size={15} />
                          {fmt(x[k])}
                        </button>
                      ) : (
                        fmt(x[k])
                      )}
                    </td>
                  ))}
                  {[py, bd, a].map((x, i) => (
                    <td key={i}>
                      {ratio ? (
                        pct(cur[k] - x[k], x[k])
                      ) : (
                        <Delta reverse={k === 'c' || k === 'e'} n={cur[k] - x[k]} />
                      )}
                    </td>
                  ))}
                  <td>
                    <button
                      className="link"
                      onClick={() => {
                        focus(o, k, v, b)
                        open('analysis')
                      }}
                    >
                      <ChartNetwork size={16} />
                      分析
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!list.length && <Empty title="没有匹配的指标" action="" />}
        <small>年度口径 · 点“分析”查看利润桥、杜邦比率和实际趋势。预测同比基准为 2025 全年实际。</small>
      </section>
      {!member(s.role) && (
        <section className="panel stack">
          <h2>
            成员贡献 · {ver(v)} 对 {ver(b)}
          </h2>
          <div className="breakdown">
            {orgs.map((x) => (
              <button key={x} onClick={() => go(1, undefined, x)}>
                <Org o={x} />
                <Delta n={s.versions[v - 1][x].p - s.versions[b - 1][x].p} />
              </button>
            ))}
          </div>
        </section>
      )}
      <section className="panel stack">
        <h2>关联事项</h2>
        {s.quality && (
          <button className="warning" onClick={() => open('update')}>
            {s.quality}
          </button>
        )}
        {issues.map((c) => (
          <div className="bar wrap" key={c.id}>
            <b>{titleCase(c)}</b>
            <p>触发于 V06 对 V05　{c.signals.length} 条信号</p>
            <Link onClick={() => go(2, c.id)}>查看调查</Link>
          </div>
        ))}
        {!issues.length && <small>此版本暂无关联经营事项</small>}
      </section>
    </>
  )
}
export function NumberField({
  title,
  value,
  set,
  min = 0,
}: {
  title: string
  value: number
  set: (x: number) => void
  min?: number
}) {
  const [text, T] = useState<string | null>(null)
  return (
    <label>
      {title}
      <input
        aria-label={title}
        type="number"
        step="0.0001"
        min={min}
        value={text ?? (isNaN(value) ? '' : value / 10000)}
        onChange={(e) => {
          T(e.target.value)
          set(e.target.value === '' ? NaN : money(+e.target.value))
        }}
        onBlur={() => T(null)}
      />
    </label>
  )
}
export function Update() {
  const { s, c, act, open, switchTo, go, modal } = useApp()
  const after = modal === 'advance',
    close = after && s.versions.length === 7
  const org = after ? c!.org : s.quality ? 'D' : 'A'
  const restart = !after && s.versions.length >= 6
  const [mode, M] = useState(0),
    [claim, C] = useState(s.claim)
  const [vals, V] = useState<Row>(() =>
    after
      ? s.custom
        ? s.versions.at(-1)![org]
        : close
          ? row(511500, 364400, 74700)
          : row(511400, 364500, 74700)
      : (s.draft[org] ?? row(0, 0, 0)),
  )
  const [missing, fill] = useState(Boolean(!after && s.quality))
  const isMember = org === s.role
  function edit(k: Key, n: number) {
    const f = { ...vals, [k]: n }
    if (k === 'c') fill(false)
    V(row(f.r, k === 'p' ? f.r - f.e - n : f.c, f.e))
  }
  async function submit() {
    const res = await act(
      after ? 'advance' : 'publish',
      { id: c?.id, values: vals, claim, step: close ? 'close' : 'next' },
      close ? '年结实际已发布' : after ? 'V07 已发布，效果跟踪已更新' : 'V06 已发布，自动扫描完成',
    )
    if (res) go(after ? 4 : 2, after ? c?.id : res.cases[0]?.id)
  }
  return (
    <Dialog
      title={
        restart ? '模拟数据更新' : close ? '提交模拟年结实际' : after ? '模拟下一期预测' : '提交 V06 预测'
      }
    >
      {restart ? (
        <>
          <p>
            从 V05 的 29.90 亿元开始，亲自修改 A
            公司预测，观察系统如何自动调查。开始新一轮将重置当前演示进度。
          </p>
          {c?.decision && !s.closed && (
            <button className="primary" onClick={() => go(4, c.id)}>
              继续当前轮 · 跟踪获批措施
            </button>
          )}
          <button
            className={c?.decision ? '' : 'primary'}
            onClick={async () => {
              if (await act('load', { preset: 1, pre: true })) {
                await switchTo('A', 1)
                open('update')
              }
            }}
          >
            从 V05 重新演示 · 切换至许宁
          </button>
        </>
      ) : !isMember ? (
        <>
          <p>发布数据由{label(org)}企划财务人员操作。请切换到对应身份填写并核实本单位数据。</p>
          <button
            className="primary"
            onClick={async () => {
              await switchTo(org, after ? 4 : 1, c?.id)
              open(after ? 'advance' : 'update')
            }}
          >
            切换至{label(org)}填报
          </button>
        </>
      ) : (
        <>
          <div className="bar">
            <h3>{label(org)} · 2026 全年</h3>
            <small>单位　亿元</small>
          </div>
          {!s.quality && <Tabs items={['明细输入', '修改利润并反推成本']} i={mode} set={M} />}
          {missing && (
            <div className="warning">
              缺少营业成本，无法发布<button onClick={() => fill(false)}>补入 22.00</button>
            </div>
          )}
          <div className="grid2">
            {(mode ? (['p'] as Key[]) : keys.slice(0, 3)).map((k) => (
              <NumberField
                key={k}
                title={metrics[k]}
                min={k === 'p' ? -10000 : 0}
                value={k === 'c' && missing ? NaN : vals[k]}
                set={(n) => edit(k, n)}
              />
            ))}
          </div>
          <div className="soft">
            <p>营业成本　{missing ? '待补' : fmt(vals.c)}</p>
            <h3>净利润　{missing || isNaN(vals.p) ? '—' : fmt(vals.p)} 亿元</h3>
          </div>
          {!after && org === 'A' && (
            <label className="check">
              <input type="checkbox" checked={claim} onChange={(e) => C(e.target.checked)} />
              附原财务声明「成本与上版持平」
            </label>
          )}
          <small>预览仅供核对。确认后将冻结此版并自动执行校验与分析。</small>
          <button className="primary" disabled={missing || Object.values(vals).some(isNaN)} onClick={submit}>
            {close ? '发布年结实际' : after ? '发布 V07' : '提交本单位预测'}
          </button>
        </>
      )}
    </Dialog>
  )
}
