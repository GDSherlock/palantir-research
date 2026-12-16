import { z } from 'zod'
import { fmt,label,metrics,keys,sum,ver,member,type State } from '../src/domain'
import { abilities,formulas,methods,kinds,fresh,type Plan,type Run,type Step,type Ability,sources,workflows,type Workflow } from '../src/discovery'
import {analyze} from './agents'
import type {Settings} from '../src/agents'
import {execute,project} from './service'

const enumKeys=<T extends string>(o:Record<T,unknown>)=>z.enum(Object.keys(o) as [T,...T[]])
const id=z.string().regex(/^[a-zA-Z0-9_-]{1,70}$/)
const coord=z.number().min(-100000).max(100000)
export const planSchema=z.object({
 inputs:z.array(z.enum(sources)).min(1).max(sources.length),toolMode:z.enum(['manual','agent']),
 allowed:z.array(z.enum(['A','B','C'])).min(1).max(3),denominator:z.enum(keys),goal:z.string().trim().min(1).max(600),orgs:z.array(z.enum(['A','B','C'])).min(1).max(3),permissions:z.array(enumKeys(abilities)).max(6),
 steps:z.array(z.object({id,kind:enumKeys(kinds),x:coord,y:coord,instruction:z.string().max(250),disabled:z.boolean().optional()})).min(1).max(32),
 edges:z.array(z.object({source:id,target:id,branch:z.enum(['yes','no']).optional()})).max(64),
 formula:enumKeys(formulas),method:enumKeys(methods),metric:z.enum(keys),threshold:z.int().min(0).max(10000000),auto:z.boolean(),schedule:z.enum(['manual','update','daily'])
})
export function order(p:Plan){
 if(p.orgs.some(x=>!p.allowed.includes(x)))throw Error('探索范围超出公司授权')
 if(p.formula==='custom'&&p.denominator===p.metric)throw Error('请使用不同的分子和分母')
 const needs=new Set<Plan['inputs'][number]>(['预测版本'])
 const active=(kind:Step['kind'])=>p.steps.some(n=>!n.disabled&&n.kind===kind)
 if(active('model')||p.formula==='pressure'||p.formula==='adaptive')needs.add('月度实际数')
 if(p.formula==='gap'||p.formula==='adaptive')needs.add('年度预算')
 if(active('action')&&!p.inputs.includes('措施方案'))needs.add('任务台账')
 const missing=[...needs].filter(x=>!p.inputs.includes(x))
 if(missing.length)throw Error('缺少输入数据权限：'+missing.join('、'))
 const remaining=new Map(p.steps.map(n=>[n.id,n]))
 const steps:Step[]=[]
 const incoming=(n:Step)=>p.edges.filter(e=>e.target===n.id)
 if(remaining.size!==p.steps.length||p.steps.filter(n=>n.kind==='trigger').length!==1||new Set(p.orgs).size!==p.orgs.length)throw Error('请保留一个触发器，节点和公司不可重复')
 for(const e of p.edges)if(!remaining.has(e.target)||!remaining.has(e.source)||Boolean(e.branch)!==(remaining.get(e.source)?.kind==='condition'))throw Error('请检查连线和条件分支出口')
 while(remaining.size){
 const next=[...remaining.values()].find(n=>incoming(n).every(e=>!remaining.has(e.source)))
 if(!next)throw Error('存在循环连线。请断开回路，系统会按授权公司逐一执行。')
 if((next.kind==='trigger')!==!incoming(next).length)throw Error('请将「'+kinds[next.kind]+'」连接到触发器')
 if(next.disabled&&['trigger','read','explore','condition','quality'].includes(next.kind))throw Error('关键节点不能停用')
 if(!next.disabled&&Object.hasOwn(abilities,next.kind)&&!p.permissions.includes(next.kind as Ability))throw Error('未授权「'+kinds[next.kind]+'」，请移除节点或调整权限')
 if(next.kind==='model'&&!next.disabled&&p.method==='threshold')throw Error('请为模型节点选择训练算法')
 remaining.delete(next.id);steps.push(next)
 }
 const paths=new Map<string,Set<string>>()
 for(const n of steps){
 const parents=incoming(n).map(e=>paths.get(e.source)!)
 const prior=new Set(parents.flatMap(x=>[...x]))
 const required:Partial<Record<Step['kind'],string>>={explore:'read',metric:'explore',compute:'explore',model:'explore',condition:'explore',insight:'explore',action:'explore',quality:'explore',push:'quality'}
 const need=required[n.kind]
 if(!n.disabled&&need&&(!prior.has(need)||n.kind==='push'&&parents.some(x=>!x.has(need))))throw Error(kinds[n.kind]+' 缺少上游节点 '+kinds[need as Step['kind']])
 if(!n.disabled)prior.add(n.kind)
 paths.set(n.id,prior)
 }
 return steps
}
// Deterministic 1-D isolation forest. Fit on lagged monthly observations only.
export function fit(xs:number[],y:number,method:Plan['method']){
 const n=xs.length
 if(n<12)return {flag:false,text:'历史样本不足 12 个月，未训练'}
 const mean=sum(xs)/n,mid=(n-1)/2
 if(method==='regression'){
 const slope=sum(xs.map((x,i)=>(i-mid)*(x-mean)))/sum(xs.map((_,i)=>(i-mid)**2))
 const rmse=Math.sqrt(sum(xs.map((x,i)=>(x-mean-slope*(i-mid))**2))/n)
 const estimate=mean+slope*(n-mid)
 return {flag:Math.abs(y-estimate)>2*rmse,text:n+' 月拟合 · 预测 '+fmt(Math.round(estimate))+' 亿，实际 '+fmt(y)+' 亿，训练误差 '+fmt(Math.round(rmse))+' 亿'}
 }
 let seed=37
 const length=(m:number)=>m<2?0:m===2?1:2*(Math.log(m-1)+0.57721566)-2*(m-1)/m
 function path(a:number[],depth=0):number{
 const min=Math.min(...a),max=Math.max(...a)
 if(min===max||depth>=Math.ceil(Math.log2(n)))return depth+length(a.length)
 seed=seed*16807%2147483647
 const cut=min+(max-min)*seed/2147483647
 return path(a.filter(v=>(v<cut)===(y<cut)),depth+1)
 }
 const score=2**(-sum(Array.from({length:64},()=>path(xs)))/64/length(n))
 return {flag:score>=.6,text:n+' 月样本 · 64 棵树 · 异常分 '+score.toFixed(3)+' / 阈值 0.60'}
}
// Rank comparable monetary variances per company. Never sum overlapping candidates.
function choosePlan(s:State,o:string,base:Plan):Plan{
 if(base.formula!=='adaptive')return base
 const candidates:Plan[]=[{...base,metric:'p',formula:'margin'},{...base,metric:'r',formula:'drift'},{...base,metric:'e',formula:'fee'},{...base,metric:'c',formula:'cost'},{...base,metric:'p',formula:'pressure'},{...base,metric:'p',formula:'gap'}]
 return candidates.sort((a,b)=>signal(s,o,b).exposure-signal(s,o,a).exposure)[0]
}
function signal(s:State,o:string,p:Plan){
 const cur=s.versions.at(-1)![o],prev=s.versions.at(-2)![o],k=p.metric
 const diff=cur[k]-prev[k],bad=(k==='p'||k==='r'?-1:1)*diff
 const title=metrics[k]+(k==='p'||k==='r'?'下调':'上升')
 const ratio={margin:'p',fee:'e',cost:'c'} as const
 const basis=ver(s.versions.length-1)+' → '+ver(s.versions.length)+'，'+metrics[k]+' '+fmt(prev[k])+' → '+fmt(cur[k])+' 亿元'
 if(p.formula==='pressure'){
 const actual=s.actual[o].slice(24)
 const compare=sum(s.actual[o].slice(12+actual.length,24).map(x=>x.p))
 const remaining=cur.p-sum(actual.map(x=>x.p))
 return {basis,title:'剩余利润兑现压力',value:compare>0?(remaining/compare).toFixed(2)+' 倍':'无可比期间',exposure:compare>0?remaining-compare:0,detail:'剩余预测利润 ÷ 去年剩余期间实际利润'}}
 if(p.formula==='gap')return {basis,title:'净利润低于预算',value:fmt(s.budget[o].p-cur.p)+' 亿',exposure:s.budget[o].p-cur.p,detail:'年度预算净利润 − 最新预测净利润'}
 if(p.formula==='drift')return {basis,title,value:fmt(diff,true)+' 亿',exposure:bad,detail:metrics[k]+'最新预测 − 上版预测'}
 if(p.formula==='custom'){
 const den=p.denominator,detail=metrics[k]+' ÷ '+metrics[den]
 if(prev[den]<=0||cur[den]<=0)return {basis,title:detail,value:'分母不可用',exposure:0,detail}
 const delta=cur[k]/cur[den]-prev[k]/prev[den]
 return {basis,title:detail+'偏移',value:(delta*100).toFixed(2)+' 个百分点',exposure:Math.round((k==='c'||k==='e'?1:-1)*delta*cur[den]),detail:detail+'，按最新分母折算偏差'}
 }
 if(p.formula==='adaptive')throw Error('需先选定探索指标')
 const key=ratio[p.formula]
 const change=cur.r&&prev.r?cur[key]/cur.r-prev[key]/prev.r:0
 return {basis,title,value:(change*100).toFixed(2)+' 个百分点',exposure:bad,detail:metrics[key]+' ÷ 营业收入，展示相邻版本差'}
}
export function runPlan(s:State,base:Plan,config:Settings,reason:string,version:number,stop?:string,d:Workflow|undefined=s.discovery){
 const sorted=order(base)
 const run:Run={id:crypto.randomUUID(),date:new Date().toISOString(),version,reason,steps:[],findings:[],watch:[],assets:[],withdrawn:[]}
 if(stop&&!sorted.some(x=>x.id===stop))throw Error('未找到试运行节点')
 const needed=new Set([stop])
 if(stop)for(const x of sorted.slice().reverse())if(needed.has(x.id))base.edges.filter(e=>e.target===x.id).forEach(e=>needed.add(e.source))
 for(const org of base.orgs){
 const p=choosePlan(s,org,base)
 const info=signal(s,org,p),name=label(org)
 const rows=p.inputs.includes("月度实际数")?s.actual[org].map(r=>r[p.metric]):[],v=s.versions.length
 const modelSignals=new Map<string,{exposure:number;text:string}>()
 const active=new Map<string,Set<string>>()
 const decisions=new Map<string,boolean>()
 const failed=new Set<string>()
 let next='核对'+name+'的'+metrics[p.metric]+'明细和最新预测依据。'
 const basis=info.basis+'。'+formulas[p.formula]+' '+info.value+'。'
 function asset(key:string,title:string,detail:string,value:string,tool=false){
 const assetId=org+'-'+key,old=d?.assets.find(a=>a.id===assetId)
 if(old?.status==='停用')return false
 if(!run.assets.some(a=>a.id===assetId))run.assets.push({id:assetId,name:name+' · '+title,tool,detail,value,uses:(old?.uses??0)+1,version,status:old?.uses?'持续监测':'观察中'})
 return true
 }
 for(const n of sorted){
 if(stop&&!needed.has(n.id))continue
 const parents=p.edges.filter(e=>e.target===n.id&&active.has(e.source)&&(!e.branch||decisions.get(e.source)===(e.branch==='yes')))
 const path=new Set(parents.flatMap(e=>[...active.get(e.source)!]))
 const log={id:n.id,name:name+' · '+kinds[n.kind],input:n.instruction.replaceAll('{公司}',name).replaceAll('{指标}',metrics[p.metric]),output:'',skip:false}
 run.steps.push(log)
 if(n.kind!=='trigger'&&!parents.length){log.skip=true; log.output='未进入该分支';continue}
 active.set(n.id,path)
 if(n.disabled){log.skip=true;log.output='已停用，跳过';continue}
 const k=n.kind
 path.add(n.id)
 const anomaly=[...path].map(i=>modelSignals.get(i)).find(x=>x&&x.exposure>Math.max(0,info.exposure))
 const exposure=anomaly?.exposure??info.exposure
 const adverse=exposure>0&&exposure>=p.threshold
 switch(k){
 case 'trigger':log.output=reason;break
 case 'read':log.output=name+' · '+ver(v)+' · '+p.inputs.join('、');break
 case 'explore':log.output=(base.formula==='adaptive'?'比较六项缺口，按最大不利金额选择，不叠加。':'')+basis;break
 case 'metric':case 'compute':{
 const ok=asset(k+'-'+p.formula+'-'+p.metric+(p.formula==='custom'?p.denominator:''),(k==='compute'?'计算 · ':'')+(p.formula==='custom'?metrics[p.metric]+' / '+metrics[p.denominator]:formulas[p.formula]),info.detail,info.value,k==='compute')
 log.output=ok?info.detail+' → '+info.value:'已停用，停止该分支'
 if(!ok){failed.add(n.id);active.delete(n.id)}
 break}
 case 'model':{
 const model=fit(rows.slice(0,-1),rows.at(-1)!,p.method)
 const ok=asset('model-'+p.method+'-'+p.metric,methods[p.method]+' · '+metrics[p.metric],'以历史月度实际数拟合，检测最后一个月',model.text,true)
 if(!ok){failed.add(n.id);active.delete(n.id)}
 if(ok&&model.flag){
 const last=rows.at(-1)!,prior=rows.at(-13)!
 const exposure=(last-prior)*(p.metric==='e'||p.metric==='c'?1:-1)
 modelSignals.set(n.id,{exposure,text:methods[p.method]+' 提示最新月异常，'+metrics[p.metric]+'同比不利变动 '+fmt(exposure)+' 亿元。'})
 }
 log.output=ok?model.text+(model.flag?' · 建议复核':' · 未见显著异常'):'模型已停用'
 break}
 case 'condition':decisions.set(n.id,adverse);log.output='不利变动 '+fmt(Math.max(0,exposure))+' 亿，门槛 '+fmt(p.threshold)+' 亿 → '+(adverse?'是':'否');break
 case 'merge': log.output='合并 '+parents.length+' 条路径';break
 case 'insight':case 'action':{
 const scoped=project(s,org)
 const limited={...config,evaluation:{...config.evaluation,enabled:false},[k]:{...config[k],inputs:config[k].inputs.filter(x=>p.inputs.some(y=>y===x))}}
 if(!p.inputs.includes('调查记录'))scoped.cases.forEach(c=>{c.insights=[]})
 const metric=keys.find(key=>log.input.includes(metrics[key]))??p.metric
 let result
 try{result=analyze(scoped,limited,{mode:k,question:log.input||kinds[k],org,metric,version:v,base:v-1})[0]}
 catch{failed.add(n.id);log.output='指令超出当前公司的授权范围';break}
 log.output=result?.text||'没有可用的分析结果'
 if(!result?.trace.tools.length)failed.add(n.id)
 if(k==='action'&&result?.trace.tools.length)next=log.output.split('\n')[0]+' '+next
 break}
 case 'quality':{
 const r=s.versions.at(-1)![org]
 const good=config.evaluation.enabled&&r.r-r.c-r.e===r.p&&!s.quality&&![...path].some(i=>failed.has(i))&&Boolean(r.r)
 log.output=good?'损益勾稽通过，已核对数据版本和上游执行状态':'验证未通过，阻止推送'
 if(!good){failed.add(n.id);active.delete(n.id)}
 break}
 case 'watch':if(!run.watch.includes(name))run.watch.push(name);log.output='记录观察，不推送';break
 case 'push':{
 const pass=adverse&&sorted.some(x=>path.has(x.id)&&x.kind==='quality')&&![...path].some(i=>failed.has(i))&&!d?.muted.includes(org)
 if(pass&&!run.findings.some(x=>x.org===org))run.findings.push({org,metric:p.metric,title:anomaly?'月度'+metrics[p.metric]+'异常':info.title,basis:(anomaly?.text??'')+basis,impact:exposure,next,run:run.id})
 log.output=pass?'满足推送条件，同公司去重':'未达门槛、已忽略或证据不足'
 break}
 }
 }
 }
 return run
}
function accept(s:State,d:Workflow,r:Run){
 delete d.error
 r.withdrawn=d.runs[0]?.findings.filter(f=>!r.findings.some(x=>x.org===f.org&&x.title===f.title)).map(f=>label(f.org)+f.title)??[]
 d.runs=[r,...d.runs].slice(0,12)
 d.lastDay=s.date
 for(const a of r.assets)d.assets=[a,...d.assets.filter(x=>x.id!==a.id)]
 const impacts=r.findings.map(f=>f.impact)
 d.suggestion=impacts.length>=2?Math.max(d.plan.threshold,Math.round(sum(impacts)/impacts.length)):undefined
 if(d.plan.auto&&d.suggestion&&d.suggestion>d.plan.threshold)publish(d,{...d.plan,threshold:d.suggestion})
}
function publish(d:Workflow,plan:Plan){
 order(plan)
 d.history=[d.plan,...d.history].slice(0,10);d.version++;d.plan=plan;d.muted=[]
}
export function initial(s:State,config:Settings){
 if(!s.discovery){
 const d=s.discovery=fresh()
 const run=runPlan(s,d.plan,config,'首次探索',1)
 run.id=s.run;run.findings.forEach(f=>f.run=s.run)
 accept(s,d,run)
 }else if(!s.discovery.others){
 const d=s.discovery
 Object.assign(d,{id:'main',name:'利润下调风险',others:[]})
 for(const p of [d.plan,...d.history]){p.inputs??=[...sources];p.toolMode??='agent'}
 }
 return s
}
function select(s:State,key:unknown){
 const d=workflows(s.discovery!).find(w=>w.id===(key??'main'))
 if(!d)throw Error('工作流不存在')
 return d
}
export function previewWorkflow(s:State,data:Record<string,unknown>,config:Settings){
 const d=select(s,data.workflow)
 return runPlan(s,planSchema.parse(data.plan),config,'草稿试运行',d.version,typeof data.stop==='string'?data.stop:undefined,d)
}

export type Job={state:State;config:Settings;reason:string;workflow:string}
export function evaluateJob({state,config,reason,workflow}:Job){
 const d=select(state,workflow)
 return runPlan(state,d.plan,config,reason,d.version,undefined,d)
}
type Runner=(job:Job)=>Promise<Run>
export async function dispatch(s:State,role:string,cmd:string,data:Record<string,unknown>,config:Settings,runner:Runner){
 const jobs:Job[]=[]
 const updated=operateDiscovery(s,role,cmd,data,config,job=>jobs.push(job))
 // Workers read the same snapshot. Merge only after all computations settle.
 let cursor=0
 const results=new Map<string,Run|Error>()
 await Promise.all(Array.from({length:Math.min(4,jobs.length)},async()=>{
 while(cursor<jobs.length){
 const job=jobs[cursor++]
 try{results.set(job.workflow,await runner(job))}
 catch(e){results.set(job.workflow,new Error(e instanceof Error?e.message:'运行失败'))}
 }
 }))
 for(const [key,result] of results){
 const w=select(updated,key)
 if(result instanceof Error)w.error=result.message
 else accept(updated,w,result)
 }
 return updated
}
export function operateDiscovery(s:State,role:string,cmd:string,data:Record<string,unknown>,config:Settings,queue?:(job:Job)=>void){
 initial(s,config)
 const library=s.discovery!
 function batch(state:State,list:Workflow[],reason:string){
 for(const w of list){
 const job={state,config,reason,workflow:w.id}
 if(queue&&list.length>1)queue(job)
 else accept(state,w,evaluateJob(job))
 }
 }
 if(!cmd.startsWith('discovery.')){
 const updated=execute(s,role,cmd,data)
 if(updated!==s){
 updated.discovery=structuredClone(library)
 for(const w of workflows(updated.discovery)){
 w.runs=[];w.muted=[];w.lastDay='';delete w.error;delete w.suggestion
 w.assets.forEach(x=>x.value='等待本轮计算')
 }
 }
 const due=workflows(updated.discovery!).filter(w=>!w.paused&&(
 (w.plan.schedule==='update'&&['publish','advance','load','scene'].includes(cmd))||
 (w.plan.schedule==='daily'&&w.lastDay!==updated.date)))
 batch(updated,due,'经营数据更新')
 return updated
 }
 if(member(role)||!['plan','ceo'].includes(role))throw Error('当前身份无配置权限')
 const d=select(s,data.workflow)
 const name=()=>{
 const value=z.string().trim().min(1).max(40).parse(data.name)
 if(workflows(library).some(x=>x.name===value))throw Error('工作流名称已存在')
 return value
 }
 switch(cmd){
 case 'discovery.create':{
 const plan=planSchema.parse(data.plan)
 order(plan)
 library.others.push({id:crypto.randomUUID(),name:name(),plan,version:1,paused:true,runs:[],history:[],lastDay:'',assets:[],muted:[]})
 break}
 case 'discovery.rename':d.name=name();break
 case 'discovery.runAll':batch(s,workflows(library).filter(w=>!w.paused),'并行运行');break
 case 'discovery.publish':publish(d,planSchema.parse(data.plan));d.paused=false;batch(s,[d],'发布并运行');break
 case 'discovery.run':if(d.paused)throw Error('请先恢复探索');batch(s,[d],'手动运行');break
 case 'discovery.pause':d.paused=!d.paused;break
 case 'discovery.asset':{
 const asset=d.assets.find(a=>a.id===data.id)
 if(!asset)throw Error('指标或工具不存在')
 asset.status=asset.status==='停用'?'观察中':'停用'
 break}
 case 'discovery.ignore':{
 const org=z.enum(['A','B','C']).parse(data.org)
 if(!d.muted.includes(org))d.muted.push(org)
 if(!d.paused)batch(s,[d],'人工反馈')
 break}
 default:throw Error('未知探索操作')
 }
 return s
}
