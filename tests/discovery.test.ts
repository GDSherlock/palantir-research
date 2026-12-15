import {test} from 'node:test'
import assert from 'node:assert/strict'
import {seed} from '../server/investigate'
import {project} from '../server/service'
import {initial,operateDiscovery,order,runPlan,fit,planSchema} from '../server/discovery'
import {defaults} from '../src/agents'
import {generate,starter} from '../src/discovery'
import {row} from '../src/domain'

test('生成、修改、权限边界、循环和推送前验证',()=>{
 const p=generate('寿险，营业成本除以营业收入，影响超过0.5亿元推送')
 assert.equal(p.formula,'custom')
 assert.deepEqual(p.orgs,['A'])
 assert.equal(p.threshold,5000)
 const changed=generate('改用 Isolation Forest',p)
 assert.equal(changed.method,'isolation')
 assert.ok(order(planSchema.parse(changed)).some(x=>x.kind==='model'))
 assert.throws(()=>generate('银行利润',{...p,allowed:['A']}))
 assert.throws(()=>order({...p,allowed:['B']}))
 assert.throws(()=>order({...p,permissions:[]}))
 const bad=structuredClone(p)
 bad.edges.push({source:bad.steps[2].id,target:bad.steps[1].id})
 assert.throws(()=>order(bad),/循环/)
 const unsafe=structuredClone(p)
 unsafe.edges.find(x=>x.target===unsafe.steps.at(-1)!.id)!.source=unsafe.steps[1].id
 assert.throws(()=>order(unsafe),/质量评估/)
})
test('只读预览、真实 Agent 输出、更新去重、回撤、停用和角色隔离',()=>{
 const cfg=defaults(),s=initial(seed(),cfg)
 const d=s.discovery!
 const command=(cmd:string,args={})=>operateDiscovery(s,'plan','discovery.'+cmd,args,cfg)
 assert.deepEqual(d.runs[0].findings.map(x=>x.org),['A'])
 const before=structuredClone(s)
 const trial=runPlan(s,generate('寿险利润，分析并协调跟进'),cfg,'试运行',1)
 assert.ok(trial.steps.some(x=>x.name.includes('行动协调')&&x.output.includes('待跟进')))
 assert.deepEqual(before,s)
 assert.equal(project(s,'A').discovery,undefined)
 assert.throws(()=>operateDiscovery(s,'A','discovery.run',{},cfg))
 command('run')
 assert.equal(d.runs[0].findings.length,1)
 assert.ok(d.assets.every(a=>a.uses===2))
 command('asset',{id:d.assets[0].id})
 command('ignore',{org:'A'})
 assert.equal(d.runs[0].findings.length,0)
 assert.equal(d.runs[0].withdrawn.length,1)
 command('publish',{plan:generate('银行收入')})
 assert.equal(d.version,2)
 assert.equal(d.history.length,1)
 assert.ok(d.assets.some(a=>a.status==='停用'))
 command('pause')
 assert.throws(()=>command('run'))
})
test('机器学习使用留出的最新月份，异常信号沿连线流向条件节点',()=>{
 const xs=Array.from({length:29},(_,i)=>1000+i)
 for(const method of ['regression','isolation'] as const)assert.equal(fit(xs,5000,method).flag,true)
 const s=seed(9),cfg=defaults()
 s.actual.B[29]=row(63000,95000,8100)
 const p=generate('产险成本异常，使用线性回归')
 const run=runPlan(s,p,cfg,'试运行',1)
 assert.equal(run.findings[0].title,'月度营业成本异常')
 assert.equal(runPlan(s,generate('产险成本异常'),cfg,'试运行',1).findings.length,0)
 cfg.evaluation.enabled=false
 assert.equal(runPlan(s,p,cfg,'试运行',1).findings.length,0)
})
test('发布配置在模拟轮次更新后保留，停用 Agent 不产生虚假协作结果',()=>{
 const cfg=defaults(),s=initial(seed(),cfg)
 cfg.insight.enabled=false
 const updated=operateDiscovery(s,'ceo','load',{preset:1,pre:false},cfg)
 assert.equal(updated.discovery?.runs[0].reason,'经营数据更新')
 assert.equal(updated.discovery?.runs[0].findings.length,0)
 assert.equal(updated.discovery?.plan.goal,starter.goal)
})
