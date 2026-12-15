import { CompanyMenu, Operating } from './Operating'
import { initialScope, flatten, report, actualCount, timeLabel } from './report'
import { requestDemo } from './demo-api'
import { useState, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Layers,
  BookOpen,
  Network,
  Settings as Gear,
  ChevronDown,
  Building2,
  Sparkles,
  RefreshCw,
  Menu,
  X,
  Home as House,
  Search,
  ClipboardList,
  CalendarDays,
  PanelLeft,
  ChartColumn,
  Workflow,
  Table2,
  ListChecks,
} from 'lucide-react'
import { actors, member, names, ver, label, type State, type Key } from './domain'
import { Context, Analysis, type Modal } from './ui'
import { Guide, Welcome } from './Guide'
import Agents from './AgentStudio'
import { Chat } from './Chat'
import { Identity, Settings, Rules } from './Controls'
import Overview from './Overview'
import { Forecast, Update } from './Forecast'
import { Cases, Inquiry } from './Cases'
import Decisions from './Decisions'
import Work, { Resolve } from './Work'
import Home from './Home'
import Meetings from './Meetings'
import Supervision from './Supervision'
import './style.css'
import './workshop.css'
import './assistant.css'
const routes = [
  'overview',
  'forecast',
  'cases',
  'decisions',
  'work',
  'follow',
  'meetings',
  'today',
  'strategy',
  'agents',
  'operating',
]
function route() {
  const parts = location.hash.slice(1).split('/')
  return {
    page: routes.includes(parts[0]) ? routes.indexOf(parts[0]) : 7,
    id: parts[1] as string | undefined,
    org: parts[2] || '集团',
  }
}
function App() {
  const [hover, setHover]=useState(false)
  const leaveTimer=useRef<number>(0)
  useEffect(()=>()=>clearTimeout(leaveTimer.current),[])
  const [scope, change] = useState(initialScope)
  const [state, S] = useState<State>(),
    ref = useRef<State | null>(null),
    [busy, B] = useState(false),
    lock = useRef(false)
  const [loc, L] = useState(route),
    [modal, open] = useState<Modal>(''),
    [chatOpen, setChatOpen] = useState(false),
    [menu, M] = useState(false)
  const [sel, F] = useState<{ org: string; metric: Key; version: number; base: number }>(),
    [msg, T] = useState(''),
    timeout = useRef<number>(0)
  function toast(t: string) {
    T(t)
    clearTimeout(timeout.current)
    timeout.current = window.setTimeout(() => T(''), 3800)
  }
  function set(s: State) {
    ref.current = s
    S(s)
  }
  function showChat() {
    M(false)
    open('')
    setChatOpen(true)
    requestAnimationFrame(() => {
      const pane = document.getElementById('assistant')
      if (pane && matchMedia('(width < 1024px)').matches) pane.scrollIntoView({ block: 'nearest' })
      if (matchMedia('(pointer: fine)').matches) pane?.querySelector('input')?.focus({ preventScroll: true })
    })
  }
  function go(page: number, id?: string, org?: string) {
    const o = org ?? ref.current?.cases.find((x) => x.id === id)?.org ?? '集团'
    if (page === 10) change((prev) => ({ ...prev, line: id ?? prev.line }))
    const hash = '#' + routes[page] + '/' + (id || '') + '/' + o
    if (decodeURI(location.hash) !== hash) history.pushState(null, '', hash)
    L({ page, id, org: o })
    open('')
    M(false)
    F(undefined)
    if (chatOpen && matchMedia('(width < 1024px)').matches) setChatOpen(false)
    window.scrollTo(0, 0)
  }
  useEffect(() => {
    const pop = () => {
      L(route())
      open('')
      F(undefined)
    }
    window.addEventListener('popstate', pop)
    requestDemo('/api/state')
      .then((r) => r.json())
      .then((s) => {
        set(s)
        change({
          ...initialScope,
          version: s.versions.length,
          month: actualCount(s, member(s.role) ? s.role : '集团'),
        })
      })
      .catch(() => T('服务暂不可用，请刷新重试'))
    return () => window.removeEventListener('popstate', pop)
  }, [])
  async function act(cmd: string, data: object = {}, success?: string): Promise<State | null> {
    if (lock.current) return null
    lock.current = true
    B(true)
    try {
      const r = await requestDemo('/api/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cmd, data, rev: ref.current?.rev, key: crypto.randomUUID() }),
      })
      const result = await r.json()
      if (!r.ok) {
        toast(result.error)
        if (r.status === 409) {
          open('')
          set(await (await requestDemo('/api/state')).json())
        }
        return null
      }
      if (['scene', 'restore', 'load', 'role', 'publish', 'advance'].includes(cmd))
        change({
          ...initialScope,
          version: result.versions.length,
          month: actualCount(result, result.role === 'plan' || result.role === 'ceo' ? '集团' : result.role),
        })
      if (cmd !== 'preview' && cmd!=='discovery.preview') set(result)
      if (['scene', 'restore', 'role'].includes(cmd)) T('')
      if (success) toast(success)
      return result
    } catch {
      toast('操作未确认，请检查连接并刷新')
      return null
    } finally {
      B(false)
      lock.current = false
    }
  }
  async function switchTo(role: string, p?: number, id?: string) {
    const res = await act('role', { role })
    if (res) go(p ?? (role === 'ceo' ? 7 : member(role) ? 4 : 2), id, member(role) ? role : undefined)
  }
  const role = state?.role ?? 'ceo',
    restricted = member(role),
    page = restricted && [0, 3, 6, 8, 9].includes(loc.page) ? 7 : loc.page
  useEffect(() => {
    document.title = '平安知策 · ' + names[page]
  }, [page])
  if (!state) return <main>{msg || '正在加载经营数据…'}</main>
  const s = state,
    n = s.versions.length
  const selected = s.cases.find((x) => x.id === loc.id)
  const c =
    (page === 4
      ? s.cases.find((x) => x.decision)
      : page === 3
        ? s.cases.find((x) => x.verified)
        : undefined) ??
    selected ??
    s.cases[0]
  const org = loc.org === encodeURI('集团') ? '集团' : loc.org,
    o = restricted ? role : (sel?.org ?? (Object.hasOwn(s.prior, org) ? org : '集团'))
  const version = sel?.version ?? n,
    base = sel?.base ?? version - 1,
    metric = sel?.metric ?? 'p'
  function focus(org: string, metric: Key, v = version, b = base) {
    F({ org, metric, version: v, base: b })
  }
  const q = { ...scope, version: Math.min(n, scope.version), month: Math.min(actualCount(s, o), scope.month) }
  if (page === 10) {
    const data = report(s, o, q)
    if (!flatten(data.tabs[q.tab]).some((x) => x.id === q.line)) q.line = data.tabs[q.tab][0].id
  }
  const titles = [
    '集团经营驾驶舱',
    '经营预测表',
    '经营洞察中心',
    'What-if 决策工作台',
    restricted ? '我的任务与填报' : '任务与效果追踪',
    '企划督办',
    '会议与战略',
    '今日经营',
    '会议与战略',
    'Agent 配置',
    '经营 / ' + label(o),
  ]
  return (
    <Context.Provider
      value={{
        s,
        c,
        page,
        o,
        metric,
        version,
        base,
        modal,
        showChat,
        busy,
        message: msg,
        go,
        focus,
        open,
        toast,
        act,
        switchTo,
      }}
    >
      <div className={'rail ' + (menu||hover ? 'expanded' : '')}
        onPointerEnter={e=>{if(e.pointerType==='mouse'&&matchMedia('(hover:hover) and (min-width: 901px)').matches){clearTimeout(leaveTimer.current);setHover(true)}}}
        onPointerLeave={()=>{leaveTimer.current=window.setTimeout(()=>setHover(false),200)}}
        onKeyDown={e=>{if(e.key==='Escape'){M(false);setHover(false)}}}>
        <button title="展开导航" onClick={() => M(!menu)}>
          <PanelLeft />
          <span>收起导航</span>
        </button>
        {[7, 10, 2, 5, 6, 0, 1, 3, 4]
          .filter((i) => !restricted || ![0, 3, 6].includes(i))
          .map((i) => {
            if (i === 10) return <CompanyMenu key={i} />
            const Icon = [
              ChartColumn,
              Table2,
              Search,
              Workflow,
              ListChecks,
              ClipboardList,
              CalendarDays,
              House,
            ][i]
            return (
              <button
                key={i}
                title={names[i]}
                aria-label={names[i]}
                className={
                  (i === page || (i === 6 && page === 8) ? 'current ' : '') + (i === 0 ? 'split' : '')
                }
                onClick={() => go(i)}
              >
                <Icon />
                <span>{names[i]}</span>
              </button>
            )
          })}
        <div style={{ flex: 1 }} />
        {!restricted && (
          <button
            title="Agent 配置"
            aria-label="Agent 配置"
            className={page === 9 ? 'current' : ''}
            onClick={() => go(9)}
          >
            <Network />
            <span>Agent 配置</span>
          </button>
        )}
        <button
          title="AI 助手"
          className={chatOpen ? 'current' : ''}
          aria-controls="assistant"
          aria-expanded={chatOpen}
          onClick={() => {
            if (chatOpen) {
              setChatOpen(false)
              M(false)
            } else showChat()
          }}
          aria-label="AI 助手"
        >
          <Sparkles />
          <span>AI 助手</span>
        </button>
        <button title="演示控制" onClick={() => open('settings')} aria-label="演示控制">
          <Gear />
          <span>演示控制</span>
        </button>
      </div>
      {menu && <div className="veil" onClick={() => M(false)} />}
      <header className="mast">
        <button className="icon hamburger" aria-label="菜单" onClick={() => M(!menu)}>
          <Menu />
        </button>
        <button className="product" onClick={() => go(7)}>
          <Layers />
          <b>平安知策</b>
        </button>
        <div className="primarynav">
          {[7, 2, 5, ...(restricted ? [4] : [6])].map((i) => (
            <button
              key={i}
              className={page === i || (i === 6 && page === 8) ? 'current' : ''}
              onClick={() => go(i)}
            >
              {restricted && i === 4 ? '我的任务' : names[i]}
            </button>
          ))}
        </div>
        <div className="actions">
          {!restricted && (
            <button className="plain studio-entry" onClick={() => go(9)}>
              <Network />
              Agent 配置
            </button>
          )}
          <button className="plain start-guide" aria-label="演示教程" onClick={() => open('guide')}>
            <BookOpen />
            <span>演示教程</span>
          </button>
          <button className="plain clock" onClick={() => open('settings')}>
            <CalendarDays />
            {s.date} · 模拟
          </button>
          <button
            className="profile"
            onClick={() => open('role')}
            aria-label="切换身份"
            title={actors[role][1]}
          >
            <strong className="avatar">{actors[role][0][0]}</strong>
            <span>
              {actors[role][0]} · {actors[role][1]}
            </span>
            <ChevronDown size={16} />
          </button>
        </div>
      </header>
      <div className={chatOpen ? 'with-assistant' : undefined}>
        <main key={s.run + role}>
          {page === 7 && <Welcome />}
          {s.board.scene && (
            <div className="bar wrap sample">
              历史模拟 · {s.board.scene}{' '}
              <button
                onClick={async () => {
                  if (await act('restore')) await switchTo('ceo', 7)
                }}
              >
                返回原演示
              </button>
            </div>
          )}
          {page !== 7 && (
            <div className="page-head">
              <div>
                <h1>{titles[page]}</h1>
                <div className="subtitle">
                  <Building2 size={19} />
                  {label(page === 1 || page === 10 || restricted ? o : '集团')} <span>/</span> 2026 年度{' '}
                  <span>/</span>{' '}
                  {page === 10 ? (
                    timeLabel(q) + ' · 模拟数据'
                  ) : page < 5 ? (
                    <>
                      {ver(version)} · {version}月预测 <span>/</span> 单位：亿元
                    </>
                  ) : page === 9 ? (
                    '模拟 Agent · 输入、工具、判断规则与输出'
                  ) : page === 5 ? (
                    '责任事项与协同'
                  ) : (
                    '议题、决议与行动'
                  )}
                  {page > 0 && (
                    <>
                      {' '}
                      <span>/</span> {actors[role][1]} · {s.date}
                    </>
                  )}
                </div>
              </div>
              <div className="actions tools">
                <button
                  aria-controls="assistant"
                  aria-expanded={chatOpen}
                  className={chatOpen ? 'on' : ''}
                  onClick={() => (chatOpen ? setChatOpen(false) : showChat())}
                >
                  <Sparkles size={19} />
                  AI 助手
                </button>
                {(page === 0 || page === 1) && (
                  <button className="primary" onClick={() => open('update')}>
                    <RefreshCw size={18} />
                    模拟数据更新
                  </button>
                )}
              </div>
            </div>
          )}
          {page === 10 ? (
            <Operating key={o} q={q} change={change} />
          ) : page === 9 ? (
            <Agents selected={loc.id} />
          ) : page === 7 ? (
            <Home />
          ) : page === 5 ? (
            <Supervision id={loc.id} />
          ) : page === 6 || page === 8 ? (
            <Meetings key={page} strategy={page === 8} id={loc.id} />
          ) : page === 0 ? (
            <Overview />
          ) : page === 1 ? (
            <Forecast />
          ) : page === 2 ? (
            <Cases />
          ) : page === 3 ? (
            <Decisions />
          ) : (
            <Work />
          )}
        </main>
        <Chat
          reportScope={page === 10 ? q : undefined}
          key={'chat-' + s.run + role}
          visible={chatOpen}
          collapse={() => setChatOpen(false)}
        />
      </div>
      {modal === 'guide' ? (
        <Guide />
      ) : modal === 'role' ? (
        <Identity />
      ) : modal === 'settings' ? (
        <Settings />
      ) : modal === 'rules' ? (
        <Rules />
      ) : modal === 'analysis' ? (
        <Analysis />
      ) : modal === 'update' || modal === 'advance' ? (
        <Update key={role + s.run} />
      ) : c && ['issue', 'feedback'].includes(modal) ? (
        <Inquiry item={c} />
      ) : c && ['period', 'close', 'eval'].includes(modal) ? (
        <Resolve item={c} />
      ) : null}
      {!modal && msg && (
        <div className="toast" role="status">
          {msg}
          <button aria-label="关闭通知" className="icon" onClick={() => T('')}>
            <X size={17} />
          </button>
        </div>
      )}
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
