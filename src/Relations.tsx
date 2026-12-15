import { useState } from 'react'
import { ArrowRight, FileText, GitBranch } from 'lucide-react'
import { fmt, measures, refNames, type Case, type ResponseData } from './domain'
import { due, finished, taskId, type Assignment } from './operations'
import { useApp } from './ui'

export function Evidence({
  item,
  response,
  initialIndex = 1,
  onSelect,
}: {
  item: Pick<Case, 'inputs' | 'tasks' | 'id'>
  response: ResponseData
  initialIndex?: number
  onSelect?: (index: number) => void
}) {
  const [index, set] = useState(initialIndex),
    { go } = useApp()
  const task = [0, 1, 1, 2][index],
    m = measures[task],
    ref = refNames[index].split(' ')[0]
  return (
    <div className="sheet">
      <div className="cap">
        <GitBranch />
        关联业务对象 <small>反馈明细 · 亿元</small>
      </div>
      <div className="relation">
        <div>
          <small>损益科目</small>
          <h3>{index === 3 ? '期间费用' : '营业成本'}</h3>
          <b>{fmt(item.inputs[1][index === 3 ? 'e' : 'c'] - item.inputs[0][index === 3 ? 'e' : 'c'], true)}</b>
        </div>
        <ArrowRight />
        <div className="stack tight">
          {refNames.map((name, i) => (
            <button
              className={'bar ' + (index === i ? 'chosen' : '')}
              key={name}
              onClick={() => {
                set(i)
                onSelect?.(i)
              }}
            >
              <FileText />
              {name}
              <b>{fmt(response.parts[i], true)}</b>
            </button>
          ))}
        </div>
        <ArrowRight />
        <div>
          <small>对应责任人</small>
          <h3>{m[1]}</h3>
          <p>{m[0]}</p>
          {item.tasks.some((x) => x.i === task) && (
            <button className="link" onClick={() => go(5, taskId(item, task))}>
              跟踪措施 <ArrowRight />
            </button>
          )}
        </div>
      </div>
      <div className="pad soft">
        <b>
          {['保单明细', '医疗结算单', '理赔单', '服务合同'][index]} · {ref}　
          {response.refs.includes(ref) ? '已关联' : '缺少凭据'}
        </b>
        <p>
          {m[3]}。{m[4]}。金额取自该版业务反馈，凭据关联本身不能证明措施成效。
        </p>
      </div>
    </div>
  )
}

export function Milestones({ jobs }: { jobs: Assignment[] }) {
  const { s, go } = useApp()
  if (!jobs.length) return <p>尚未分派行动</p>
  const times = jobs.map((j) => due(s, j))
  const first = times.reduce((a, b) => (a < b ? a : b)),
    last = times.reduce((a, b) => (a > b ? a : b))
  const start = Date.parse(first.slice(0, 7) + '-01'),
    end = Date.UTC(+last.slice(0, 4), +last.slice(5, 7), 1)
  const pos = (v: string) => Math.max(0, Math.min(100, (100 * (Date.parse(v) - start)) / (end - start))) + '%'
  return (
    <div className="sheet milestones">
      <div className="timeline rowhead">
        <span>行动事项</span>
        <span>责任人</span>
        <span className="ends">
          <span>{first.slice(0, 7)}</span>
          <span>承诺日</span>
          <span>{last.slice(0, 7)}</span>
        </span>
        <span>日期</span>
        <span>状态</span>
      </div>
      {jobs.map((j) => {
        const e = s.board.entries[j.id],
          day = due(s, j),
          status = e?.blocked ? '受阻' : j.status
        return (
          <button className="timeline" key={j.id} onClick={() => go(5, j.id)}>
            <b>{j.title}</b>
            <span>{j.owner}</span>
            <span className="trackline">
              <i
                style={{
                  left: pos(day),
                  background: finished(j) ? '#238551' : e?.blocked || day < s.date ? '#cd4246' : '#2d72d2',
                }}
              />
            </span>
            <span>{day.slice(5)}</span>
            <span>{status}</span>
          </button>
        )
      })}
    </div>
  )
}
