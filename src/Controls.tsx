import { useState } from 'react'
import { Check, ChevronRight, RotateCcw } from 'lucide-react'
import { Dialog, useApp, Link, Tag } from './ui'
import { actors, orgs, presets, label } from './domain'
import { NumberField } from './Forecast'
export function Identity() {
  const { s, switchTo, c } = useApp()
  return (
    <Dialog title="切换演示身份">
      <small>切换后按角色重新加载可见数据和操作权限。</small>
      {Object.entries(actors).map(([role, [name, duty]]) => (
        <button
          className="identity"
          key={role}
          onClick={() => switchTo(role, role === 'ceo' ? 7 : role === 'plan' ? 2 : 5, c?.id)}
        >
          <strong className="avatar">{name[0]}</strong>
          {name}
          <small>{duty}</small>
          {s.role === role ? <Check /> : <ChevronRight />}
        </button>
      ))}
    </Dialog>
  )
}
export function Settings() {
  const { s, act, open, switchTo } = useApp()
  const [p, P] = useState(s.preset),
    [day, D] = useState(s.date)
  const load = async (pre: boolean) => {
    if (await act('load', { preset: pre ? 1 : p, pre }, pre ? '已重置到 V05' : '已载入模拟场景'))
      await switchTo('ceo', 0)
  }
  return (
    <Dialog title="演示控制" side>
      <div className="bar">
        <Tag>Mock 模式 · 纯模拟数据</Tag>
        <small>业务日 {s.date}</small>
      </div>
      <h3>会议与督办 · 独立历史样例</h3>
      <small>临时进入样例，返回原演示可恢复切换前的进度。</small>
      <div className="actions">
        {['会前审议', '采购受阻', '年结复盘'].map((scene, i) => (
          <button
            key={scene}
            onClick={async () => {
              if (await act('scene', { scene }))
                await switchTo(i === 1 ? 'plan' : 'ceo', [6, 5, 8][i], i === 1 ? 'CASE-A-26-01-M2' : undefined)
            }}
          >
            {scene}
          </button>
        ))}
      </div>
      {['plan', 'ceo'].includes(s.role) && !s.closed && (
        <div className="actions">
          <input type="date" aria-label="模拟日期" value={day} onChange={(e) => D(e.target.value)} />
          <button
            onClick={async () => {
              if (await act('op.clock', { date: day }, '业务日期已更新')) open('')
            }}
          >
            推进业务日
          </button>
        </div>
      )}
      <h3>预设场景</h3>
      <div className="presets">
        {presets.map((x, i) => (
          <button key={i} className={p === i + 1 ? 'selected' : ''} onClick={() => P(i + 1)}>
            <small>S{String(i + 1).padStart(2, '0')}</small> {x}
            {p === i + 1 && <Check size={16} />}
          </button>
        ))}
      </div>
      <small>载入或重置将开启新一轮演示，清空本轮工作进度，保留监测设置。</small>
      <button className="primary" onClick={() => load(false)}>
        载入所选场景
      </button>
      <button onClick={() => load(true)}>
        <RotateCcw size={17} />
        重置到 V05 · 提交前
      </button>
      {s.role === 'plan' ? (
        <button onClick={() => open('rules')}>监测规则与试跑</button>
      ) : (
        <Link onClick={() => switchTo('plan', 2)}>切换集团企划 · 管理规则</Link>
      )}
    </Dialog>
  )
}
export function Rules() {
  const { s, open, act } = useApp(),
    [r, R] = useState(s.rules),
    [result, L] = useState('')
  async function preview() {
    const res = (await act('preview', { rules: r })) as unknown as { results: string[] }
    if (res) L(res.results.join(' ｜ ') || '未发现问题')
  }
  return (
    <Dialog title="监测设置 · 利润" side>
      <p>每次预测发布触发 · V06 对相邻版本、上年实际及预算。数据质量校验常开。</p>
      <div className="actions">
        {orgs.map((o) => (
          <label key={o} className="check">
            <input
              type="checkbox"
              checked={r.orgs.includes(o)}
              onChange={(e) =>
                R({ ...r, orgs: e.target.checked ? [...r.orgs, o] : r.orgs.filter((x) => x !== o) })
              }
            />
            {label(o)}
          </label>
        ))}
      </div>
      <div className="grid2">
        {(['drop', 'trend', 'opportunity'] as const).map((k, i) => (
          <NumberField
            key={k}
            title={['版本下降金额', '三连降累计金额', '机会上调金额'][i]}
            value={r[k]}
            set={(v) => R({ ...r, [k]: v })}
          />
        ))}
        {(['percent', 'budget', 'yoy', 'major'] as const).map((k, i) => (
          <label key={k}>
            {['版本降幅 %', '预算偏差 %', '同比偏差 %', '重大分数线'][i]}
            <input type="number" value={r[k]} onChange={(e) => R({ ...r, [k]: +e.target.value })} />
          </label>
        ))}
      </div>
      <label className="check">
        <input type="checkbox" checked={r.dupont} onChange={(e) => R({ ...r, dupont: e.target.checked })} />
        调查时附加杜邦分析
      </label>
      {result && <div className="soft">试跑结果　{result}</div>}
      <button onClick={preview}>在 V06 上试跑</button>
      <button
        className="primary"
        onClick={async () => {
          if (await act('rules', { rules: r }, '设置已保存，下轮场景生效')) open('')
        }}
      >
        保存设置 · 下轮生效
      </button>
    </Dialog>
  )
}
