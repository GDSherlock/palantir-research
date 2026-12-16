import { z } from 'zod'
import { analyze, evaluating, questionSchema, settingsSchema, stream } from '../server/agents'
import { seed } from '../server/investigate'
import { initial, dispatch, previewWorkflow,type Job } from '../server/discovery'
import { preview, project } from '../server/service'
import { defaults, type Settings } from './agents'
import { actors, type State } from './domain'

type Demo = {
  role: string
  state: State
  original?: State
  lastKey?: string
  settings: { version: number; config: Settings }
}

const storageKey = 'palantir-research:demo:v2'
let demo: Demo
try {
  const saved = sessionStorage.getItem(storageKey)
  if (saved) demo = JSON.parse(saved)
} catch {
  // The demo can also run with storage disabled.
}
const save = (next: Demo) => {
  demo = next
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(next))
  } catch {
    // Keep progress in memory if session storage is unavailable.
  }
}
const failure = (status: number, error: string) => Response.json({ error }, { status })
const command = z.object({
  cmd: z.string(),
  data: z.record(z.string(), z.unknown()),
  rev: z.int(),
  key: z.uuid(),
})

export async function request(path: string, options?: RequestInit) {
  demo ??= { role: 'ceo', state: seed(), settings: { version: 1, config: defaults() } }
  const { state, role, settings } = demo
  if(!state.discovery?.others){initial(state,settings.config);save(demo)}
  const editor = role === 'ceo' || role === 'plan'
  if (path === '/api/state') return Response.json(project(state, role))
  if (path === '/api/agents' && options?.method !== 'POST')
    return editor ? Response.json(settings) : failure(403, '无配置权限')
  try {
    const body: unknown = JSON.parse(String(options?.body))
    if (path === '/api/agents') {
      if (!editor) return failure(403, '无配置权限')
      const { version, config } = z.object({ version: z.int(), config: settingsSchema }).parse(body)
      if (version !== settings.version) return failure(409, '配置已更新，请重新载入后再保存')
      const updated = { version: version + 1, config }
      save({ ...demo, settings: updated })
      return Response.json(updated)
    }
    if (path === '/api/chat' || path === '/api/trial') {
      const trial = path === '/api/trial'
      if (trial && !editor) return failure(403, '无试运行权限')
      const config = trial ? z.object({ config: settingsSchema }).parse(body).config : settings.config
      const question = questionSchema.parse(body)
      const parts = analyze(project(state, role), config, question)
      if (trial) return Response.json({ parts })
      const signal = options?.signal ?? new AbortController().signal
      const events = stream(parts, settings.version, signal, evaluating(question))
      const encoder = new TextEncoder()
      const output = new ReadableStream<Uint8Array>({
        async pull(controller) {
          const next = await events.next()
          if (next.done) controller.close()
          else controller.enqueue(encoder.encode(next.value))
        },
        async cancel() {
          await events.return(undefined)
        },
      })
      return new Response(output, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' } })
    }
    if (path !== '/api/command') return failure(404, '服务请求失败')
    const { cmd, data, rev, key } = command.parse(body)
    if (cmd === 'role' && typeof data.role === 'string' && Object.hasOwn(actors, data.role)) {
      save({ ...demo, role: data.role })
      return Response.json(project(state, data.role))
    }
    if(cmd==='discovery.preview'){
      if(!editor)throw Error('当前身份无配置权限')
      const run=previewWorkflow(state,data,settings.config)
      return Response.json(run)
    }
    if (cmd === 'preview' && role === 'plan') return Response.json({ results: preview(state, data.rules) })
    if (key === demo.lastKey) return Response.json(project(state, role))
    if (rev !== state.rev) return failure(409, '版本已更新，请刷新后核对')
    const updated =
      cmd === 'restore' && state.board.backup !== undefined && demo.original
        ? structuredClone(demo.original)
        : await dispatch(structuredClone(state), role, cmd, data,settings.config,runWorker)
    if(demo.state.rev!==rev)return failure(409,'版本已更新，请刷新后核对')
    updated.rev = rev + 1
    const original = updated.board.backup === undefined ? undefined : (demo.original ?? state)
    save({ ...demo, state: updated, original, lastKey: key })
    return Response.json(project(updated, role))
  } catch (error) {
    return failure(
      422,
      error instanceof z.ZodError
        ? '请填写有效内容，检查必填字段、金额和日期'
        : error instanceof Error
          ? error.message
          : '操作失败',
    )
  }
}

function runWorker(job:Job){
 return new Promise<import('./discovery').Run>((resolve,reject)=>{
 const worker=new Worker(new URL('./discovery-worker.ts',import.meta.url),{type:'module'})
 worker.onmessage=e=>{worker.terminate();resolve(e.data)}
 worker.onerror=e=>{worker.terminate();reject(Error(e.message||'工作线程运行失败'))}
 worker.postMessage(job)
 })
}
