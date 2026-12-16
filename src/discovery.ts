import {label,metrics,keys,type Key} from './domain'

export const kinds={
 trigger:'数据触发',read:'读取经营数据',explore:'自主探索',metric:'生成与维护指标',model:'训练异常模型',compute:'计算引擎',
 condition:'条件分支',merge:'合并结果',insight:'经营分析 Agent',action:'行动协调 Agent',quality:'质量评估',push:'推送今日经营',watch:'加入观察'
}
export type Kind=keyof typeof kinds
export const formulas={adaptive:'自主选择指标',custom:'组合指标',pressure:'剩余利润兑现压力',margin:'净利率',cost:'营业成本率',fee:'期间费用率',gap:'预算缺口',drift:'版本变动'}
export type Formula=keyof typeof formulas
export const methods={threshold:'阈值检测',regression:'线性回归',isolation:'Isolation Forest'}
export type Method=keyof typeof methods
export const abilities={metric:'创建和维护探索指标',model:'训练模型',compute:'生成计算工具',insight:'调用经营分析',action:'调用行动协调',push:'推送今日经营'}
export type Ability=keyof typeof abilities
export type Step={id:string;kind:Kind;x:number;y:number;instruction:string;disabled?:boolean}
export type Wire={source:string;target:string;branch?:string}
export const sources=['预测版本','月度实际数','年度预算','调查记录','任务台账','措施方案'] as const
export type Source=typeof sources[number]
export type Plan={inputs:Source[];toolMode:'manual'|'agent';goal:string;allowed:string[];orgs:string[];denominator:Key;permissions:Ability[];steps:Step[];edges:Wire[];formula:Formula;method:Method;metric:Key;threshold:number;schedule:'manual'|'update'|'daily';auto:boolean}
export type Asset={id:string;name:string;detail:string;status:'观察中'|'持续监测'|'停用';uses:number;version:number;tool:boolean;value:string}
export type Finding={metric:Key;org:string;title:string;basis:string;impact:number;next:string;run:string}
export type Run={id:string;date:string;version:number;reason:string;steps:{id:string;name:string;input:string;output:string;skip:boolean}[];findings:Finding[];watch:string[];assets:Asset[];withdrawn:string[]}
export type Workflow={id:string;name:string;error?:string;plan:Plan;history:Plan[];version:number;paused:boolean;runs:Run[];assets:Asset[];lastDay:string;muted:string[];suggestion?:number}
// The original workflow stays at the root for existing saved demos.
export type Discovery=Workflow & {others:Workflow[]}
export const workflows=(d:Discovery)=>[d,...(d.others??[])]
export const subjects=['A','B','C']
export const starter:Plan={inputs:[...sources],toolMode:"agent",goal:'持续探索各子公司的利润下调风险，分析原因并协调跟进，验证后推送首页',permissions:Object.keys(abilities) as Ability[],allowed:subjects,orgs:subjects,denominator:'r',formula:'margin',method:'threshold',metric:'p',threshold:3000,schedule:'update',auto:false,steps:[],edges:[]}
export const instructions:Partial<Record<Kind,string>>={insight:'分析{公司}的{指标}变化，核对业务证据',action:'核查{公司}谁在跟进，列出受阻和临期的任务',quality:'检查财务勾稽和分析依据',explore:'按公司比较最新两版预测，识别不利变化'}
export function newStep(kind:Kind,x:number,y:number):Step{return {id:crypto.randomUUID(),kind,x,y,instruction:instructions[kind]??''}}
export function generate(goal:string,base=starter):Plan{
 const q={...base,goal,steps:[] as Step[],edges:[] as Wire[]}
 const mentions=subjects.filter(o=>goal.includes(label(o)))
 if(mentions.length)q.orgs=/增加|加入|同时/.test(goal)?Array.from(new Set([...base.orgs,...mentions])):mentions
 else if(/集团|全部|各子公司/.test(goal))q.orgs=subjects
 q.orgs=q.orgs.filter(o=>base.allowed.includes(o))
 if(!q.orgs.length)throw Error('目标超出授权范围，请先在设置中授权。')
 if(/每天|每日/.test(goal))q.schedule='daily'
 if(/数据更新|新版本/.test(goal))q.schedule='update'
 if(/手动/.test(goal))q.schedule='manual'
 const amount=goal.match(/(\d+(?:\.\d+)?)\s*(万|亿)/)
 if(amount)q.threshold=Math.round(+amount[1]*(amount[2]==='亿'?10000:1))
 if(/孤立森林|isolation/i.test(goal))q.method='isolation'
 else if(/回归|预测模型|机器学习|训练模型/.test(goal))q.method='regression'
 else if(/阈值检测/.test(goal))q.method='threshold'
 if(/兑现|剩余|达成压力/.test(goal)){q.formula='pressure';q.metric='p'}
 else if(/赔付|成本|减值|信用风险/.test(goal)){q.formula='cost';q.metric='c'}
 else if(/费用/.test(goal)){q.formula='fee';q.metric='e'}
 else if(/收入/.test(goal)){q.formula='drift';q.metric='r'}
 else if(/利润|预算/.test(goal)){q.metric='p';q.formula=/预算/.test(goal)?'gap':'margin'}
 if(/未知|未覆盖|未暴露|自主选择|潜在风险|自主寻找/.test(goal))q.formula='adaptive'
 const pair=goal.split(/(?:除以|÷|\/)/)
 if(pair.length===2){
 const a=keys.find(k=>pair[0].includes(metrics[k])),b=keys.find(k=>pair[1].includes(metrics[k]))
 if(a&&b&&a!==b){q.metric=a;q.denominator=b;q.formula='custom'}
 }
 if(base.toolMode==='manual'){
 q.method=base.method;q.formula=base.formula;q.metric=base.metric;q.denominator=base.denominator
 }
 const can=(x:Ability)=>q.permissions.includes(x)
 // Follow-up instructions edit the existing graph, preserving manual positions and branches.
 const edit=base.steps.length&&/增加|改为|改成|换成|改用|加入|改到|只在|只有|调整|移除|取消/.test(goal)
 if(edit&&base.steps.length){
 q.goal=(base.goal+' · '+goal).slice(-600)
 q.steps=structuredClone(base.steps);q.edges=structuredClone(base.edges)
 for(const k of ['model','action','insight','quality','push'] as const){
 if(k==='model'&&base.toolMode==='manual')continue
 if(!({model:/回归|孤立森林|isolation|模型/i,action:/协调/,insight:/经营分析/,quality:/评估|验证/,push:/推送/})[k].test(goal))continue
 const found=q.steps.find(x=>x.kind===k)
 if(found){found.disabled=/移除|取消/.test(goal);continue}
 if(/移除|取消/.test(goal)||k!=='quality'&&!can(k))continue
 const end=q.steps.find(x=>x.kind===(k==='model'?'condition':k==='quality'?'push':'quality'))??q.steps.at(-1)!
 const step=newStep(k,k==='model'?end.x+222:end.x+215,k==='model'?end.y+126:end.y+130)
 if(k==='push'){q.edges.push({source:end.id,target:step.id})}
 else{q.edges.forEach(e=>{if(e.target===end.id)e.target=step.id});q.edges.push({source:step.id,target:end.id})}
 q.steps.push(step)
 }
 return q
 }
 function add(k:Kind,from:Step[],col:number,row:number,branch?:string){
 const step=newStep(k,col*222,row*126)
 q.steps.push(step)
 for(const src of from)q.edges.push({source:src.id,target:step.id,branch})
 return step
 }
 const trigger=add('trigger',[],0,0),read=add('read',[trigger],1,0),explore=add('explore',[read],2,0)
 const calc:Step[]=[]
 if(can('metric'))calc.push(add('metric',[explore],3,0))
 if(can('model')&&q.method!=='threshold')calc.push(add('model',[calc.at(-1)??explore],3,1))
 else if(can('compute'))calc.push(add('compute',[calc.at(-1)??explore],3,1))
 const gate=add('condition',[calc.at(-1)??explore],2,1)
 const agents:Step[]=[]
 if(can('insight')&&!/不调用经营分析/.test(goal))agents.push(add('insight',[gate],1,1,'yes'))
 if(can('action')&&!/不.*协调/.test(goal))agents.push(add('action',[gate],1,2,'yes'))
 add('watch',[gate],2,2,'no')
 const quality=add('quality',agents.length?agents:[gate],0,1,agents.length?undefined:'yes')
 if(can('push')&&!/不推送|仅观察/.test(goal))add('push',[quality],0,2)
 else add('watch',[quality],0,2)
 return q
}
export function fresh():Discovery{return {id:"main",name:"利润下调风险",others:[],plan:generate(starter.goal),history:[],version:1,paused:false,runs:[],assets:[],lastDay:'',muted:[]}}

// Keep the wiring and position when switching between calculation and training.
export function configureTool(plan:Plan,mode:Plan['toolMode'],method:Method):Plan{
 const kind=method==='threshold'?'compute':'model'
 if(!plan.permissions.includes(kind))throw Error('请先在设置中授权「'+abilities[kind]+'」')
 const next=structuredClone(plan)
 next.method=method
 next.toolMode=mode
 const tools=next.steps.filter(n=>n.kind==='compute'||n.kind==='model')
 if(!tools.length){
 const gate=next.steps.find(x=>x.kind==='condition')
 if(!gate)throw Error('请先添加条件分支节点')
 const step=newStep(kind,gate.x+222,gate.y)
 for(const e of next.edges)if(e.target===gate.id)e.target=step.id
 next.edges.push({source:step.id,target:gate.id})
 next.steps.push(step)
 }else{
 const target=tools.find(n=>n.kind===kind)??tools[0]
 target.kind=kind
 target.disabled=false
 for(const n of tools)if(n.kind!==kind)n.disabled=true
 }
 return next
}
