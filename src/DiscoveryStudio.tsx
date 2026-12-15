import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ReactFlow,Controls,Background,Handle,Position,MarkerType,type NodeProps,type Node,type ReactFlowInstance} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {ArrowLeft,Play,Plus,Settings2,History,Sparkles,X,Database,GitBranch,Calculator,Bot,ShieldCheck,Send,Eye,Timer,Workflow,FlaskConical,Network,Copy,Trash2,Check} from 'lucide-react'
import {useApp,Tabs,Tag} from './ui'
import {label,fmt,metrics,keys} from './domain'
import {kinds,generate,subjects,methods,formulas,abilities,newStep,type Kind,type Run,type Step,type Plan,type Ability} from './discovery'
import './discovery.css'

const icons={trigger:Timer,read:Database,explore:Sparkles,metric:Calculator,compute:Workflow,model:FlaskConical,condition:GitBranch,merge:Network,insight:Bot,action:Bot,quality:ShieldCheck,push:Send,watch:Eye}
type CanvasNode=Node<{step:Step;subtitle:string;reverse:boolean;changed:boolean;done:boolean},'step'>
function Block({data}:NodeProps<CanvasNode>){
 const {step:n,subtitle,reverse,changed,done}=data
 const Icon=icons[n.kind]
 return <div className={'flow-block '+n.kind+(n.disabled?' off':'')+(changed?' changed':'')}>
 {n.kind!=='trigger'&&<Handle type="target" position={n.kind==='push'||n.kind==='watch'||n.kind==='compute'||n.kind==='model'?Position.Top:reverse?Position.Right:Position.Left}/>}
 <div className="flow-symbol"><Icon size={19}/></div>
 <div><strong>{kinds[n.kind]}</strong><small>{n.disabled?'已停用':subtitle}</small></div>
 {done&&<Check size={14} className="green"/>}
 {n.kind==='condition'?<><Handle id="yes" type="source" position={Position.Left}/><Handle id="no" type="source" position={Position.Bottom}/></>:!['watch','push'].includes(n.kind)&&<Handle type="source" position={n.kind==='quality'||n.kind==='metric'?Position.Bottom:reverse?Position.Left:Position.Right}/>}
 </div>
}
const types={step:Block}
function Drawer({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null)
 const {message}=useApp()
 useEffect(()=>{const el=ref.current!;el.showModal();return ()=>el.close()},[])
 return <dialog ref={ref} aria-label={title} className="side discovery-drawer" onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
 <div><header className="bar"><h2>{title}</h2><button className="icon" aria-label="关闭" onClick={close}><X/></button></header>
 <div className="body stack">{message&&<small role="status">{message}</small>}{children}</div></div></dialog>
}
const schedule={update:'数据更新时',daily:'每个模拟业务日',manual:'手动触发'}
const toggle=<T,>(a:T[],v:T)=>a.includes(v)?a.filter(x=>x!==v):[...a,v]
const options=<T extends string>(values:Record<T,string>)=>Object.entries<string>(values).map(([k,v])=><option key={k} value={k}>{v}</option>)
export default function DiscoveryStudio({runId}:{runId:string}){
 const {s,go,act,busy,toast}=useApp()
 const d=s.discovery!
 const [tab,T]=useState(runId?3:0),[plan,P]=useState(d.plan),[prompt,Q]=useState(''),[panel,D]=useState(''),[selected,S]=useState(''),[preview,R]=useState<Run>(),[current,C]=useState(runId),[search,F]=useState('')
 const flow=useRef<ReactFlowInstance<CanvasNode>|null>(null)
 const dirty=JSON.stringify(plan)!==JSON.stringify(d.plan)
 const picked=plan.steps.find(x=>x.id===selected)
 const run=d.runs.find(r=>r.id===current)??d.runs[0]
 const close=()=>D('')
 const fit=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>flow.current?.fitView({padding:.12,duration:220})))
 function update(change:Partial<Plan>){P(old=>({...old,...change}));R(undefined)}
 function edit(n:Step,change:Partial<Step>){update({steps:plan.steps.map(x=>x.id===n.id?{...x,...change}:x)})}
 function remove(ids:string[]){
 update({steps:plan.steps.filter(x=>!ids.includes(x.id)),edges:plan.edges.filter(x=>!ids.includes(x.source)&&!ids.includes(x.target))});close()
 }
 function add(kind:Kind,copy?:Step){
 const last=plan.steps.at(-1)
 const step=copy?{...copy,id:crypto.randomUUID(),y:copy.y+92}:newStep(kind,(last?.x??0)+215,(last?.y??0)+85)
 update({steps:[...plan.steps,step]});S(step.id);close();fit()
 }
 async function test(stop?:string){
 const r=await act('discovery.preview',{plan,stop}) as unknown as Run|null
 if(r){R(r);D('result')}
 }
 async function commit(mode:'run'|'publish'|'pause'){
 const result=await act('discovery.'+mode,mode==='publish'?{plan}:{})
 if(!result?.discovery)return
 if(mode==='publish'){P(result.discovery.plan);R(undefined);toast('工作流已发布并运行')}
 if(mode!=='pause'){T(3);C('');close()}
 }
 function subtitle(n:Step){
 return ({trigger:schedule[plan.schedule],read:plan.orgs.map(label).join(' · '),explore:plan.formula==='adaptive'?'六项风险比较':metrics[plan.metric]+'风险',metric:formulas[plan.formula],model:methods[plan.method],compute:formulas[plan.formula],condition:'不利变动 ≥ '+fmt(plan.threshold)+' 亿',insight:'核对金额与证据',action:'查找责任人与任务',quality:'勾稽与执行检查',push:'合并同类风险',watch:'保留观察记录',merge:'汇总上游输出'})[n.kind]
 }
 const nodes:CanvasNode[]=plan.steps.map(n=>({id:n.id,type:'step',position:{x:n.x,y:n.y},data:{step:n,subtitle:subtitle(n),reverse:n.y>80,changed:!d.plan.steps.some(x=>JSON.stringify(x)===JSON.stringify(n)),done:!!preview?.steps.some(x=>x.id===n.id&&!x.skip)}}))
 const edges=plan.edges.map((e,i)=>({id:'edge'+i,source:e.source,target:e.target,sourceHandle:e.branch,label:e.branch?(e.branch==='yes'?'是':'否'):undefined,type:plan.steps.find(n=>n.id===e.source)?.kind==='action'?'default':'smoothstep',markerEnd:{type:MarkerType.ArrowClosed,color:'#8093ac'},style:{stroke:'#8093ac',strokeWidth:1.6},interactionWidth:18}))
 const parameter=(kind:Kind)=> <>
 {plan.formula==='adaptive'&&kind==='explore'&&<small>每家公司分别比较收入、成本、费用、净利润、预算缺口与剩余兑现压力。取最大不利金额，不重复加总。</small>}
 {plan.formula!=='adaptive'&&['explore','read'].includes(kind)&&<label>检测科目<select value={plan.metric} onChange={e=>update({metric:e.target.value as Plan['metric']})}>{options(metrics)}</select></label>}
 {['metric','compute','explore'].includes(kind)&&<label>探索公式<select value={plan.formula} onChange={e=>update({formula:e.target.value as Plan['formula']})}>{options(formulas)}</select></label>}
 {['metric','compute','explore'].includes(kind)&&plan.formula==='custom'&&<><label>分子<select value={plan.metric} onChange={e=>update({metric:e.target.value as Plan['metric']})}>{options(metrics)}</select></label><label>分母<select value={plan.denominator} onChange={e=>update({denominator:e.target.value as Plan['metric']})}>{keys.map(x=><option value={x} key={x}>{metrics[x]}</option>)}</select></label><small>以上版比率为基准，用最新分母折算不利偏差。收入和利润下降、成本和费用上升视为不利。</small></>}
 {kind==='model'&&<label>模型<select value={plan.method} onChange={e=>update({method:e.target.value as Plan['method']})}>{options(methods)}</select></label>}
 {['condition','push'].includes(kind)&&<label>推送门槛（亿元）<input type="number" step="0.01" min="0" value={plan.threshold/10000} onChange={e=>update({threshold:Math.round(+e.target.value*10000)})}/><small>比较相邻版本的不利金额。预算缺口和兑现压力按缺口金额判断。</small></label>}
 {kind==='trigger'&&<label>触发方式<select value={plan.schedule} onChange={e=>update({schedule:e.target.value as Plan['schedule']})}>{options(schedule)}</select></label>}
 </>
 function detail(r:Run,trial=false){
 return <div className="stack">
 <div className="bar wrap"><h3>{r.reason} · {trial?'草稿':'V'+r.version}</h3><small>{new Date(r.date).toLocaleString('zh-CN')}</small></div>
 <small>{trial?'只读预览，不写入首页和指标库。':'已记录运行结果。'} {r.findings.length} 项发现 · {r.watch.length} 家观察 · {r.withdrawn.length} 项撤回</small>
 {r.findings.map(f=><div className="soft stack tight" key={f.org}>
 <b>{label(f.org)} · {f.title}　{fmt(f.impact)} 亿</b><p>{f.basis}</p><p>{f.next}</p>
 {!trial&&r.id===d.runs[0]?.id&&<div className="actions"><button onClick={()=>go(7)}>今日经营</button><button disabled={busy||d.muted.includes(f.org)} onClick={async()=>{if(await act('discovery.ignore',{org:f.org}))C('')}}>忽略该公司至下次发布</button></div>}
 </div>)}
 {r.withdrawn.length>0&&<p>已撤回　{r.withdrawn.join('、')}</p>}
 {r.watch.length>0&&<p>持续观察　{r.watch.join('、')}</p>}
 <h3>节点输入与输出</h3>
 {r.steps.map((x,i)=><details key={i}><summary>{x.name}　<small>{x.skip?'跳过':x.output.slice(0,35)}</small></summary>
 {x.input&&<p>指令　{x.input}</p>}<p style={{whiteSpace:'pre-wrap'}}>{x.output}</p></details>)}
 </div>
 }
 return <section className="sheet discovery-studio">
 <div className="bar wrap pad"><div className="actions"><button className="plain" onClick={()=>go(9)}><ArrowLeft/>协作组</button><h2>自动探索 Agent</h2><Tag>{d.paused?'已暂停':'已启用'} · V{d.version}</Tag>{dirty&&<Tag tone="warn">未发布</Tag>}</div>
 <div className="actions"><button title="版本历史" aria-label="版本历史" onClick={()=>D('history')}><History/></button><button onClick={()=>D('settings')}><Settings2/>设置</button>
 <button disabled={busy} onClick={()=>test()}><Play/>试运行</button>
 <button className="primary" disabled={busy||!dirty} onClick={()=>commit('publish')}>发布并运行</button></div></div>
 <div className="bar wrap pad studio-tabs"><Tabs items={['工作流','指标库','工具库','运行记录']} i={tab} set={T}/>
 <small>模拟规划 · 本地计算 · {schedule[plan.schedule]}</small></div>
 {tab===0?<><form className="goal-input" onSubmit={e=>{e.preventDefault();if(!prompt.trim())return;let next;try{next=generate(prompt.trim(),plan)}catch(e){toast((e as Error).message);return}update(next);Q('');fit();toast('已按识别到的目标词生成草稿，请检查范围、节点和权限')}}>
 <Sparkles size={18}/><input aria-label="探索目标" maxLength={600} placeholder="描述目标或修改流程，例如「改用孤立森林，只在影响超过 0.5 亿元时推送」" value={prompt} onChange={e=>Q(e.target.value)}/>
 <button disabled={!prompt.trim()}>生成工作流</button></form>
 <div className="flow-wrap">
 <div className="flow-top"><button className="primary" onClick={()=>{F('');D('add')}}><Plus/>添加节点</button>
 <button disabled={!dirty} onClick={()=>{P(d.plan);R(undefined);fit()}}>还原已发布</button></div>
 <ReactFlow<CanvasNode> nodes={nodes} edges={edges} nodeTypes={types} fitView fitViewOptions={{padding:.16}} minZoom={.25} maxZoom={2}
 onInit={instance=>{flow.current=instance}}
 onNodesChange={changes=>{const moved=changes.filter(x=>x.type==='position'&&x.position)
 if(moved.length)P(prev=>({...prev,steps:prev.steps.map(n=>{const m=moved.find(x=>x.type==='position'&&x.id===n.id);return m?.type==='position'?{...n,...m.position}:n})}))}}
 onNodeClick={(_,node)=>{S(node.id);D('node')}}
 onEdgeClick={(_,e)=>{S(e.id);D('edge')}}
 onConnect={c=>{if(c.source!==c.target&&!plan.edges.some(e=>e.source===c.source&&e.target===c.target&&e.branch===(c.sourceHandle??undefined)))update({edges:[...plan.edges,{source:c.source,target:c.target,branch:c.sourceHandle??undefined}]})}}
 deleteKeyCode={null} >
 <Background gap={18} color="#c4cfde" size={1.1}/><Controls showInteractive={false}/>
 </ReactFlow></div>
 <div className="pad bar wrap"><small>目标　{plan.goal}</small><small>拖动节点 · 拖动端口连线 · 点击节点或连线编辑</small></div>
 </>:tab===3?<div className="run-grid pad"><div className="stack tight">
 <button disabled={busy||d.paused} onClick={()=>commit('run')}>运行已发布版本</button>
 {d.runs.map(r=><button key={r.id} className={r===run?'on':''} onClick={()=>C(r.id)}>V{r.version} · {r.reason} · {r.findings.length} 项</button>)}</div>
 {run?detail(run):<p>暂无运行记录</p>}</div>:<div className="scroll"><table><thead><tr><th>{tab===1?'指标':'工具'}名称</th><th>计算口径</th><th>最新结果</th><th>运行次数</th><th>状态</th><th>操作</th></tr></thead>
 <tbody>{d.assets.filter(a=>a.tool===(tab===2)).map(a=><tr key={a.id}><td>{a.name}</td><td>{a.detail}</td><td>{a.value}</td><td>{a.uses}</td><td>{a.status}</td><td><button disabled={busy} onClick={()=>act('discovery.asset',{id:a.id})}>{a.status==='停用'?'恢复':'停用'}</button></td></tr>)}</tbody></table>
 <p className="pad">发布工作流后按公司自动维护。探索资产独立于正式报表，停用从下次运行生效。</p></div>}
 {panel==='add'&&<Drawer title="添加节点" close={close}><input placeholder="搜索节点" value={search} onChange={e=>F(e.target.value)}/>
 {(Object.keys(kinds) as Kind[]).filter(k=>kinds[k].includes(search)).map(k=>{const Icon=icons[k];return <button key={k} disabled={k==='trigger'&&plan.steps.some(n=>n.kind===k)} onClick={()=>add(k)}><Icon/>{kinds[k]}</button>})}</Drawer>}
 {panel==='node'&&picked&&<Drawer title={kinds[picked.kind]} close={close}>
 <p>{subtitle(picked)}</p>{parameter(picked.kind)}
 {['insight','action'].includes(picked.kind)&&<label>下发指令<textarea value={picked.instruction} onChange={e=>edit(picked,{instruction:e.target.value})}/><small>支持占位符 {'{公司}'} 和 {'{指标}'}。模拟 Agent 按授权工具处理。</small></label>}
 {picked.kind==='condition'&&<small>左侧为是，下方为否。汇合时等待上游完成。</small>}
 <div className="actions"><button className="primary" disabled={busy} onClick={()=>test(picked.id)}>试运行至此</button>
 {!['trigger','read','condition','quality','explore'].includes(picked.kind)&&<button onClick={()=>edit(picked,{disabled:!picked.disabled})}>{picked.disabled?'启用':'停用'}</button>}
 {picked.kind!=='trigger'&&<button onClick={()=>add(picked.kind,picked)}><Copy/>复制</button>}
 <button onClick={()=>remove([picked.id])}><Trash2/>删除</button></div>
 <small>参数与同类节点共享，关闭后保留在草稿中。</small>
 </Drawer>}
 {panel==='edge'&&<Drawer title="编辑连线" close={close}><button onClick={()=>{update({edges:plan.edges.filter((_,i)=>'edge'+i!==selected)});close()}}>删除连线</button></Drawer>}
 {panel==='settings'&&<Drawer title="探索设置" close={close}>
 <div className="bar"><b>已发布版本 V{d.version}</b><button disabled={busy} onClick={()=>commit('pause')}>{d.paused?'恢复探索':'暂停探索'}</button></div>
 <h3>授权公司</h3><div className="actions">{subjects.map(o=><label key={o} className="check"><input type="checkbox" checked={plan.allowed.includes(o)} onChange={()=>{const allowed=toggle(plan.allowed,o);update({allowed,orgs:allowed})}}/>{label(o)}</label>)}</div>
 <h3>本次探索范围</h3><div className="actions">{plan.allowed.map(o=><label key={o} className="check"><input type="checkbox" checked={plan.orgs.includes(o)} onChange={()=>update({orgs:toggle(plan.orgs,o)})}/>{label(o)}</label>)}</div>
 <h3>允许的能力</h3>{(Object.keys(abilities) as Ability[]).map(k=><label key={k} className="check"><input type="checkbox" checked={plan.permissions.includes(k)} onChange={()=>{const permissions=toggle(plan.permissions,k);update({permissions,steps:plan.steps.map(n=>n.kind===k?{...n,disabled:!permissions.includes(k)}:n)})}}/>{abilities[k]}</label>)}
 {parameter('trigger')}{parameter('condition')}
 <label className="check"><input type="checkbox" checked={plan.auto} onChange={()=>update({auto:!plan.auto})}/>多条发现时自动将门槛提高至平均影响额</label>
 {d.suggestion&&<button onClick={()=>update({threshold:d.suggestion!})}>采用建议门槛 {fmt(d.suggestion)} 亿</button>}
 <small>除暂停与恢复外，设置发布后生效。按模拟业务日或数据更新触发，审批和派单仍需人工。</small></Drawer>}
 {panel==='history'&&<Drawer title="版本历史" close={close}>
 {!d.history.length&&<p>首次发布后可回滚。</p>}
 {d.history.map((old,i)=><div className="stack soft" key={i}><b>V{d.version-i-1} · {old.goal}</b><p>{old.steps.length} 个节点 · {old.orgs.map(label).join('、')} · {fmt(old.threshold)} 亿</p><small>{old.steps.map(x=>kinds[x.kind]).join(' → ')}</small>
 <button onClick={()=>{P(old);R(undefined);close();T(0);fit()}}>恢复为草稿</button></div>)}</Drawer>}
 {panel==='result'&&preview&&<Drawer title="试运行结果" close={close}>{detail(preview,true)}</Drawer>}
 </section>
}
