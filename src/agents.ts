export const specialists = ['insight', 'action', 'strategy'] as const
export const agents = [...specialists, 'evaluation'] as const
export type Specialist = (typeof specialists)[number]
export type Agent = (typeof agents)[number]
export type Mode = Agent | 'auto'
export const limits = { insight: 10000000, action: 365, strategy: 100, evaluation: 100 }
export const catalog = {
  insight: {
    name: '经营分析',
    mission: '拆解预测变化，核对业务凭据',
    threshold: '重大变动阈值（万元）',
    limit: 3000,
    question: '为什么会下降？',
    tools: [
      ['variance', '利润差异拆解', '预测版本'],
      ['evidence', '核查业务凭据', '调查记录'],
    ],
  },
  action: {
    name: '行动协调',
    mission: '定位任务阻塞，建议协调人',
    threshold: '提前提醒天数',
    limit: 2,
    question: '今天该催办哪些任务？',
    tools: [
      ['queue', '待办优先排序', '任务台账'],
      ['delay', '采购延期测算', '措施方案'],
    ],
  },
  strategy: {
    name: '战略复盘',
    mission: '比对会议决议和改善成效',
    threshold: '复议覆盖率下限（%）',
    limit: 80,
    question: '批准了哪个方案？',
    tools: [
      ['agenda', '追溯会议决议', '会议台账'],
      ['review', '验收与成效核对', '结算凭据'],
    ],
  },
  evaluation: {
    name: '质量评估',
    mission: '核对其他 Agent 的回答与业务依据',
    threshold: '通过分数线（0–100）',
    limit: 85,
    question: '评估三个业务 Agent 的表现',
    tools: [
      ['accuracy', '核对关键事实', '业务快照与回答'],
      ['attribution', '检查来源标注', '回答中的来源'],
    ],
  },
}
export type Config = {
  enabled: boolean
  inputs: string[]
  tools: string[]
  threshold: number
  advice: boolean
  format: '经营简报' | '要点清单' | 'JSON'
  cite: boolean
}
export type Settings = Record<Agent, Config>
export type Published = { version: number; config: Settings }
export function defaults(): Settings {
  return Object.fromEntries(
    agents.map((id) => [
      id,
      {
        enabled: true,
        inputs: catalog[id].tools.map((t) => t[2]),
        tools: catalog[id].tools.map((t) => t[0]),
        threshold: catalog[id].limit,
        advice: true,
        format: '经营简报',
        cite: true,
      },
    ]),
  ) as Settings
}
export type Trace = {
  agent: Agent
  tools: string[]
  sources: string[]
  rule: string
  next?: { page: number; id?: string; title: string; org?: string }
}
export type Assessment = {
  name: string
  score: number
  threshold: number
  passed: boolean
  source?: string
  advice?: string
  checks: { label: string; matched: boolean; points: number }[]
  format: Config['format']
}
export type StreamEvent =
  { trace: Trace; version: number } | { delta: string } | { done: true; reports?: Assessment[] }
