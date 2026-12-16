import {Worker} from 'node:worker_threads'
import { Readable } from 'node:stream'
import { defaults } from '../src/agents'
import { analyze, evaluating, readPublished, questionSchema, settingsSchema, stream } from './agents'
import { initialBoard } from '../src/operations'
import Fastify from 'fastify'
import files from '@fastify/static'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { z } from 'zod'
import { actors, type State } from '../src/domain'
import { seed } from './investigate'
import { initial, dispatch, previewWorkflow,type Job } from './discovery'
import { preview, project } from './service'
const api = Fastify({ bodyLimit: 64000 })
mkdirSync('runtime', { recursive: true })
const db = new DatabaseSync(process.env.DEMO_DB || 'runtime/operating.sqlite')
db.exec(
  'PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS actions (rev INTEGER PRIMARY KEY, key TEXT UNIQUE, actor TEXT, command TEXT, snapshot TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP)',
)
const read = () => {
  const r = db.prepare('SELECT snapshot FROM actions ORDER BY rev DESC LIMIT 1').get()
  return r ? (JSON.parse(String(r.snapshot)) as State) : null
}
const save = db.prepare('INSERT INTO actions(rev,key,actor,command,snapshot) VALUES(?,?,?,?,?)')
if (!read()) save.run(0, randomUUID(), 'ceo', 'initial', JSON.stringify(initial(seed(),defaults())))
db.exec('CREATE TABLE IF NOT EXISTS agent_config (version INTEGER PRIMARY KEY, config TEXT NOT NULL)')
const settings = () => {
  const row = db.prepare('SELECT version,config FROM agent_config ORDER BY version DESC LIMIT 1').get()
  return row
    ? { version: Number(row.version), config: readPublished(String(row.config)) }
    : { version: 1, config: defaults() }
}
const sessions = new Map<string, string>()
api.addHook('onRequest', async (req, reply) => {
  if (!req.url.startsWith('/api/')) return
  reply.header('Cache-Control', 'no-store')
  if (
    req.method === 'POST' &&
    (!req.headers['content-type']?.includes('application/json') ||
      (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host))
  )
    return reply.code(403).send({ error: '仅允许同源操作' })
})
api.all('/api/:route', async (req, reply) => {
  let sid = req.headers.cookie?.match(/(?:^|; )demo=([a-f0-9-]+)/)?.[1]
  if (!sid || !sessions.has(sid)) {
    sid = randomUUID()
    sessions.set(sid, 'ceo')
    reply.header('Set-Cookie', 'demo=' + sid + '; Path=/; HttpOnly; SameSite=Strict')
  }
  const role = sessions.get(sid)!
  const state = initial(read()!,settings().config)
  state.board ??= initialBoard()
  if (req.url === '/api/state') return project(state, role)
  const editor = role === 'ceo' || role === 'plan'
  if (req.url === '/api/agents' && req.method === 'GET')
    return editor ? settings() : reply.code(403).send({ error: '无配置权限' })
  if (req.method !== 'POST') return reply.code(405).send()
  try {
    if (req.url === '/api/agents') {
      if (!editor) return reply.code(403).send({ error: '无配置权限' })
      const { version, config } = z.object({ version: z.int(), config: settingsSchema }).parse(req.body)
      if (version !== settings().version)
        return reply.code(409).send({ error: '配置已更新，请重新载入后再保存' })
      db.prepare('INSERT INTO agent_config(version,config) VALUES(?,?)').run(
        version + 1,
        JSON.stringify(config),
      )
      return { version: version + 1, config }
    }
    if (req.url === '/api/chat' || req.url === '/api/trial') {
      const trial = req.url === '/api/trial'
      if (trial && !editor) return reply.code(403).send({ error: '无试运行权限' })
      const current = settings()
      const config = trial ? z.object({ config: settingsSchema }).parse(req.body).config : current.config
      const question = questionSchema.parse(req.body)
      const parts = analyze(project(state, role), config, question)
      if (trial) return { parts }
      const controller = new AbortController()
      reply.raw.once('close', () => controller.abort())
      return reply
        .type('application/x-ndjson; charset=utf-8')
        .send(
          Readable.from(stream(parts, current.version, controller.signal, evaluating(question)), {
            objectMode: false,
          }),
        )
    }

    const { cmd, data, rev, key } = z
      .object({ cmd: z.string(), data: z.record(z.string(), z.unknown()), rev: z.int(), key: z.uuid() })
      .parse(req.body)
    if (cmd === 'role' && typeof data.role === 'string' && Object.hasOwn(actors, data.role)) {
      sessions.set(sid, data.role)
      return project(state, data.role)
    }
    if(cmd==='discovery.preview'){
      if(!editor)throw Error('当前身份无配置权限')
      const run=previewWorkflow(state,data,settings().config)
      return run
    }
    if (cmd === 'preview' && role === 'plan') return { results: preview(state, data.rules) }
    if (db.prepare('SELECT 1 FROM actions WHERE key=?').get(key)) return project(state, role)
    if (rev !== state.rev) return reply.code(409).send({ error: '版本已更新，请刷新后核对' })
    let updated: State
    if (cmd === 'restore' && state.board.backup !== undefined) {
      const prior = db.prepare('SELECT snapshot FROM actions WHERE rev=?').get(state.board.backup)
      updated = JSON.parse(String(prior!.snapshot))
      updated.board ??= initialBoard()
      initial(updated,settings().config)
    } else updated = await dispatch(state, role, cmd, data,settings().config,runWorker)
    if (db.prepare('SELECT MAX(rev) AS rev FROM actions').get()?.rev !== rev)
      return reply.code(409).send({error:'版本已更新，请刷新后核对'})
    updated.rev = rev + 1
    save.run(updated.rev, key, role, cmd, JSON.stringify(updated))
    return project(updated, role)
  } catch (e) {
    return reply.code(422).send({
      error:
        e instanceof z.ZodError
          ? '请填写有效内容，检查必填字段、金额和日期'
          : e instanceof Error
            ? e.message
            : '操作失败',
    })
  }
})
await api.register(files, { root: resolve('dist') })
console.log(await api.listen({ host: '127.0.0.1', port: Number(process.env.PORT || 5173) }))

function runWorker(job:Job){
 return new Promise<import('../src/discovery').Run>((resolve,reject)=>{
 const worker=new Worker(new URL('./discovery-worker.mjs',import.meta.url),{workerData:job})
 worker.once('message',resolve)
 worker.once('error',reject)
 worker.once('exit',()=>reject(Error('工作线程已退出')))
 })
}
