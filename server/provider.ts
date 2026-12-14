import { z } from 'zod'
import type { Call, Case } from '../src/domain'

// Provider adapters receive opaque, read-only evidence handles for one case.
// They can choose which tool records to inspect, never issue workflow commands.
export interface ModelProvider {
  readonly model: string
  next(input: { caseId: string; catalog: string[]; evidence: Call[]; signal: AbortSignal }): Promise<unknown>
}
const output = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('read'), tool: z.string() }).strict(),
  z.object({ kind: z.literal('cite'), tools: z.array(z.string()).min(1).max(6) }).strict(),
])
export async function selectEvidence(c: Case, provider: ModelProvider) {
  const logs = c.insights.at(-1)?.logs ?? []
  const available = logs.filter(
    (l) =>
      !['generate_investigation_task', 'retrieve_business_explanations', 'read_supplement'].includes(l.tool),
  )
  const seen = new Map<string, Call>()
  const signal = AbortSignal.timeout(15000)
  for (let turn = 0; turn < 8; turn++) {
    const result = output.parse(
      await Promise.race([
        provider.next({
          caseId: c.id,
          catalog: available.map((l) => l.tool),
          evidence: structuredClone([...seen.values()]),
          signal,
        }),
        new Promise<never>((_, reject) =>
          signal.addEventListener('abort', () => reject(Error('模型选择超时')), { once: true }),
        ),
      ]),
    )
    if (result.kind === 'cite') {
      if (!result.tools.every((t) => seen.has(t))) throw Error('引用了未读取的证据')
      return { model: provider.model, tools: [...new Set(result.tools)] }
    }
    const record = available.find((l) => l.tool === result.tool)
    if (!record || seen.has(record.tool)) throw Error('工具未授权或重复请求')
    seen.set(record.tool, record)
  }
  throw Error('模型调用次数超限')
}
