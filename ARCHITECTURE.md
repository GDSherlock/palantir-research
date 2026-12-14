# 技术方案 ｜业务对象、调查编排与事件契约

[总体规划](PLAN.md) · [交互与状态机](PRODUCT_SPEC.md) · [账本与规则](MOCK_DATA_SPEC.md) · [验收](BACKLOG.md)

## 1　工程决策

项目根目录无代码或依赖清单。本机检查到 Node 22.23.2、npm 10.9.8、Python 3.9.6。建议单仓库、单个常驻 Node 服务、一个 SQLite 文件和静态前端构建。以下为未来实施设计，本轮未初始化工程、安装项目依赖或接入模型。

| 选择 | 适用理由与边界 |
|---|---|
| React + TypeScript + Vite | 桌面应用以内网表格、角色切换和局部联动为主，无搜索引擎渲染需求。开发用代理，演示构建由同一服务提供静态页 |
| Tailwind CSS + shadcn/ui，TanStack Table / Query，ECharts | 复用可访问对话框、表格冻结与查询缓存。瀑布、树和时间序列使用同一图表库，原始数据表随图提供 |
| Fastify + TypeScript + Zod | 浏览器与服务共用输入输出定义，服务端做最终校验。长驻进程内执行轮询作业，页面关闭仍能完成调查 |
| SQLite + better-sqlite3，显式迁移和事务 | 本机单演示空间写入少，适合重置、回放和外键验证。开启外键、短写事务、忙等待上限。M0 验证本机原生依赖兼容性。多人长时间并发再迁移 PostgreSQL |
| 整数万元、十进制运算与定义版本 | 计算库统一符号、汇总、比例与舍入，禁止界面另写一套财务算法。输入超安全范围即拒绝。动态试算可以共享纯计算库，保存和批准均由服务重算 |
| 配置化条件 + 事务事件表 + 单编排器 | 十余条规则、短任务无需外部消息系统。按事件追踪执行、失败恢复与重放。跨进程扩容后保持相同契约 |
| Mock 策略 + 可替换的模型适配器 | 无密钥离线运行，业务域不依赖模型供应商。若后续需要专用统计库，再用受控分析接口接入 Python |

```mermaid
flowchart TB
    Web["Web 工作台 · 共享上下文和证据定位"] --> API["HTTP 命令与查询 · 身份、授权、幂等"]
    API --> App["用例层 · 发布、补证、情景、审批、评价"]
    App --> Core["领域层 · 指标、规则、事项状态与权限"]
    Core --> DB[("SQLite · 业务记录、审计、事务事件")]
    DB --> Worker["本地作业执行器 · 重试与去重"]
    Worker --> Scan["数据校验、扫描与归并"]
    Scan --> Core
    Worker --> Agent["Investigation Orchestrator"]
    Agent --> Policy["Mock 计划策略 或 Real Provider"]
    Agent --> Tools["工具网关 · 范围校验、计算与证据登记"]
    Tools --> Core
    Worker --> Impact["里程碑与效果重算"]
    Impact --> Core
    API --> Feed["事件流 / 轮询"]
    Feed --> Web
    Ext["未来上游、组织权限、任务平台"] -.适配器.-> App
```

外部边界限定在 ForecastSource（已发布快照或本地模拟填报）、MetricCatalog（口径与版本）、IdentityScope（身份与组织范围）、TaskGateway（派发和回执）、EvidenceStore（授权凭据）、ModelProvider（模型调用）。首版全部本地。未来按外部业务键去重，区分上游权威字段与本系统事项状态，外部回复先核对来源版本。不得直接改上游账。

## 2　轻量 Ontology

核心语义由**对象标识、可浏览关系、带权限的命令**组成。页面和调查工具通过同一查询层取数。OperatingCase 是处理过程的身份，Signal 是观测结果，Insight 是某次调查在特定资料下的判断，Decision 是人对固定方案的决定。

```mermaid
flowchart TD
    Org["Organization"] --> Obs["MetricObservation"]
    Def["MetricDefinition"] --> Obs
    Def --> Rel["MetricRelationship"]
    Rel --> Def
    Ver["ForecastVersion"] --> Obs
    Obs --> Sig["Signal"]
    Rule["MonitoringRule"] --> Sig
    Sig -->|归并或关联| Case["OperatingCase"]
    Case --> Inv["Investigation"]
    Inv --> Ev["Evidence"]
    Obs --> Ev
    Exp["BusinessExplanation"] --> Ev
    Inv --> Ins["Insight · 版本链"]
    Ev --> Ins
    Ins --> Rec["Recommendation"]
    Rec --> Sc["Scenario · 措施参数"]
    Sc --> Dec["Decision · 人工签批"]
    Case --> Dec
    Dec --> Act["ActionTask · 执行"]
    Case --> Ask["ActionTask · 专项调查"]
    Ask --> Exp
    Exp -->|触发复查| Inv
    Act --> Imp["ImpactAssessment"]
    Obs --> Imp
    Imp -->|复盘与后续调查| Case
```

### 对象、属性与 AI 权限

“读”始终指鉴权后的字段投影。自动调查使用限本次事项的服务身份，可为集团影响工具使用限定聚合权限。侧栏只能使用当前用户权限。创建均经过应用服务，不向模型开放数据库凭据。下表字段同时定义逻辑表的主干，`id` 为主键，`→` 表示外键，`?` 为可空。

| 对象 / 表 · 类型 | 关键字段 | 可读范围与创建权限 |
|---|---|---|
| Organization / org · 原始 | id, code, name, parent_id→org?, valid_from, valid_to | 可读授权层级。仅种子或上游维护 |
| MetricDefinition / metric · 原始 | id, code, rev, name, unit, grain, formula_key, aggregation, direction, effective_at | 可读定义。仅经审核字典维护 |
| MetricRelationship / metric_edge · 原始 | id, input_id→metric, output_id→metric, kind, sign, formula_rev | 可读依赖。字典维护，拒绝计算环 |
| ForecastVersion / forecast · 原始 | snapshot_id→snapshot 为主键, fy, seq, prev_id→forecast?, published_at, publisher_id→actor | 只读已发布且可见版本。由发布服务生成 |
| MetricObservation / observation · 原始或衍生 | id, snapshot_id→snapshot, org_id→org, metric_id→metric, period, dim_key, value, unit, quality, origin, source_ref | 可读有效范围。源项由填报发布，衍生项由确定性计算写入 |
| MonitoringRule / rule · 运营配置 | id, code, rev, metric_id→metric, scope, schedule, baseline, predicate, weights, skills, enabled, effective_at, editor_id→actor | 可读生效规则。仅企划确认发布 |
| Signal / signal · 衍生 | id, rule_id→rule, observation_id→observation?, batch_id→batch?, base_snapshot_id→snapshot?, kind, direction, features, fingerprint, disposition | 可读关联信号。仅检测器生成，企划处置候选 |
| OperatingCase / op_case · 运营 | id, case_no, org_id→org, metric_id→metric, fy, family, direction, definition_rev, opened_snapshot_id→snapshot, latest_snapshot_id→snapshot, owner_id→actor, score_open, score_now, state, gate, rev, prior_id→op_case?, updated_at | 可读授权案。仅归并器开案。发单、核实、提审和关闭由人确认 |
| Investigation / investigation · 衍生 | id, case_id→op_case, event_id→event, snapshot_id→snapshot, mode, plan, config_rev, status, start_at, end_at, error | 可读允许的执行摘要。编排器按触发创建 |
| Evidence / evidence · 衍生 | id, call_id→tool_call?, kind, snapshot_id→snapshot?, source_ref, payload, formula_rev, digest, access_scope, captured_at | 可读获准片段。工具登记来源，模拟附件由成员选择后绑定。禁止模型自报来源 |
| Insight / insight · 衍生 | id, case_id→op_case, investigation_id→investigation, seq, previous_id→insight?, summary, materiality, factors, group_effect, verified, hypotheses, questions, priority, created_at | 可读授权版本。AI 可拟稿，校验器准入后只追加。业务确认另记 |
| Recommendation / recommendation · 衍生 | id, insight_id→insight, issue, measure, rank, owner_id→actor, resource, gross, cost, risk, due, kpi, assumptions | 可读、可由 AI 生成候选。没有直接执行权 |
| Scenario / scenario · 运营 | id, case_id→op_case, insight_id→insight, snapshot_id→snapshot, parent_id→scenario?, name, rev, pressure, schedule, overlap, outputs, calc_rev, author_id→actor, digest | 工具可试算，具名版本由人保存并提交 |
| Decision / decision · 运营 | id, submission_id→submission, case_id→op_case, selected_id→scenario?, actor_id→actor, verdict, rationale, frozen_refs, decided_at | 按权限可读结果。仅管理层操作，拒绝和退回也保存 |
| ActionTask / task · 运营 | id, case_id→op_case, kind, decision_id→decision?, recommendation_id→recommendation?, owner_id→actor, assignee_org→org, due, status, progress, target, actual_finish, rev | AI 只可建未下发调查草稿。企划发单，批准服务建执行任务，成员回执、企划验收 |
| BusinessExplanation / explanation · 原始 | id, org_id→org, snapshot_id→snapshot, task_id→task?, author_id→actor, prior_id→explanation?, text, claims, detail, proposed_actions, submitted_at | 按范围可读。成员提交新版本，AI 只拟问题 |
| ImpactAssessment / impact · 衍生及运营确认 | id, case_id→op_case, decision_id→decision, observed_id→snapshot, kind, rev, baseline, no_action, planned, observed, supported, residual, gaps, method, status, reviewer_id→actor? | 可由工具创建测算草稿。评价确认、归因范围和结案由人负责 |

### 逻辑结构与 ER 图

下列三张 ER 图按数据、调查、决策分图，共用同名表。端点 `||` 为恰一，`o|` 为零或一，`o{` 为零到多，`|{` 为一到多。所有业务表带 `run_id→run`，物理实现可用全局唯一 ID + 同空间复合外键。多对多通过连接表表达，跨图的完整外键以上下字段表为准。

```mermaid
erDiagram
    ORG o|--o{ ORG : parent
    ORG ||--o{ ACTOR : employs
    ACTOR ||--o{ OWNERSHIP : owns
    ORG ||--o{ OWNERSHIP : delegates
    METRIC ||--o{ OWNERSHIP : assigns
    METRIC ||--o{ METRIC_EDGE : input
    METRIC ||--o{ METRIC_EDGE : output
    BATCH ||--o| SNAPSHOT : publishes
    SNAPSHOT ||--o| FORECAST : specializes
    SNAPSHOT ||--o{ OBSERVATION : freezes
    METRIC ||--o{ OBSERVATION : defines
    ORG ||--o{ OBSERVATION : reports
    METRIC ||--o{ RULE : monitors
    RULE ||--o{ SIGNAL : detects
    OBSERVATION o|--o{ SIGNAL : triggers
    BATCH o|--o{ SIGNAL : quality
    BATCH ||--o{ QUALITY_TICKET : blocks
    SIGNAL ||--o| QUALITY_TICKET : explains
    SIGNAL ||--o{ CASE_SIGNAL : links
    OP_CASE ||--|{ CASE_SIGNAL : aggregates
    ORG ||--o{ OP_CASE : concerns
    METRIC ||--o{ OP_CASE : anchors
```

```mermaid
erDiagram
    OP_CASE ||--o{ INVESTIGATION : has
    EVENT ||--o{ INVESTIGATION : causes
    INVESTIGATION ||--o{ TOOL_CALL : executes
    TOOL_CALL o|--o{ EVIDENCE : captures
    EVIDENCE ||--o{ EVIDENCE_OBS : uses
    OBSERVATION ||--o{ EVIDENCE_OBS : supports
    EXPLANATION ||--o{ EXPLANATION_EVIDENCE : cites
    EVIDENCE ||--o{ EXPLANATION_EVIDENCE : supplies
    INVESTIGATION ||--o| INSIGHT : produces
    OP_CASE ||--o{ INSIGHT : versions
    INSIGHT ||--o{ CLAIM_EVIDENCE : contains
    EVIDENCE ||--o{ CLAIM_EVIDENCE : substantiates
    INSIGHT ||--o{ REVIEW : receives
    INSIGHT ||--o{ RECOMMENDATION : proposes
    TASK o|--o{ EXPLANATION : answered
    OP_CASE ||--o{ TASK : tracks
```

```mermaid
erDiagram
    INSIGHT ||--o{ SCENARIO : informs
    OP_CASE ||--o{ SCENARIO : compares
    SCENARIO ||--o{ SCENARIO_ITEM : bundles
    RECOMMENDATION ||--o{ SCENARIO_ITEM : configures
    OP_CASE ||--o{ SUBMISSION : requests
    SUBMISSION ||--|{ SUBMISSION_OPTION : includes
    SCENARIO ||--o{ SUBMISSION_OPTION : candidate
    SUBMISSION ||--o| DECISION : resolved
    SCENARIO o|--o{ DECISION : selected
    DECISION o|--o{ TASK : creates
    TASK ||--o{ TASK_UPDATE : records
    DECISION ||--o{ IMPACT : evaluated
    SNAPSHOT ||--o{ IMPACT : observed
    IMPACT ||--o{ IMPACT_LINE : itemizes
    TASK ||--o{ IMPACT_LINE : contributes
    EVIDENCE ||--o{ IMPACT_LINE : allocation
    OP_CASE ||--o{ AUDIT : history
```

### 支撑表及约束

| 表 | 主外键和有效载荷 |
|---|---|
| run / actor / ownership | run(id, preset, clock, generation, state)。actor(id, org_id→org, role, name)。ownership(org_id→org, metric_id→metric, duty, valid_from 为联合主键, actor_id→actor, valid_to) |
| batch / snapshot | batch(id, fy, type, base_id→snapshot?, submitted_by→actor, draft_rev, rows, checks, status)。snapshot(id, batch_id→batch 唯一, kind, fy, cutoff, scope_hash, definition_rev, parent_id→snapshot?, digest, published_at)。ACT/BUD/TGT/FC 共享快照，FC 恰有一个预测扩展 |
| quality_ticket | id, batch_id→batch, draft_rev, signal_id→signal 唯一, owner_id→actor, field_path, reason, state, resolution, resolved_at。仅对应未通过校验的草稿，单独进入核验收件箱，无需先创建经营事项 |
| case_signal | (case_id→op_case, signal_id→signal) 联合主键，relation 标主信号、背景、恢复。每信号至多一个主案，可作多个案的背景 |
| tool_call / evidence_obs | tool_call(id, investigation_id→investigation?, trace_id, seq, tool, version, args_redacted, input_hash, result_ref, status, timing, error, attempt)。evidence_obs(evidence_id→evidence, observation_id→observation, operand) 联合主键 |
| explanation_evidence / claim_evidence | 前者以 explanation_id→explanation、evidence_id→evidence 为联合主键。后者以 insight_id→insight、claim_key、evidence_id→evidence 为联合主键，带定量结果路径。建议以 claim_key 引用对应洞察证据 |
| review | id, insight_id→insight, claim_key, actor_id→actor, verdict, reason, evidence_hash, at。按主张追加确认、驳回或撤销记录，当前展示由洞察和有效复核记录合成 |
| scenario_item / submission_option | (scenario_id→scenario, recommendation_id→recommendation) 联合主键，存金额、成本、月份、交叠组、负责人及期限。选项以 (submission_id→submission, scenario_id→scenario) 为联合主键 |
| submission | id, case_id→op_case, insight_id→insight, snapshot_id→snapshot, submitter_id→actor, status, basis_hash, at。decision.submission_id 唯一，所选方案须属于本次选项 |
| task_update / impact_line | task_update(id, task_id→task, actor_id→actor, progress, state, evidence_refs, note, at)。impact_line(impact_id→impact, task_id→task, evidence_id→evidence, source_line) 联合主键，带毛额、排重、费用和净额 |
| event / delivery / audit / request_key | event(id, type, aggregate, aggregate_rev, cause_id→event?, correlation_id, actor_id→actor?, payload, created_at)。delivery(event_id→event, consumer) 联合主键，含状态、租约、重试、下次执行时间。audit(id, case_id→op_case?, actor_id→actor?, command, before_hash, after_hash, reason, at)。request_key(run_id, actor_id, route, key) 联合主键存请求摘要和结果引用 |

- 一对一关系包括预测快照和 forecast 扩展，以及成功调查和本次 Insight。一个事项有多次调查、多版洞察和多条任务。信号与事项、证据与主张、建议与情景分别通过连接表形成多对多关系。
- 唯一约束含空间。组织编码、指标编码与修订号、年度预测序号、观察粒度、信号指纹、活动事项键、(事项, 触发事件) 调查、(事项, 洞察序号)、(决策, 措施) 执行任务分别去重。调查只产零或一份洞察，失败不伪造版本。对保存的评价按决策、观察快照、方法版本、证据摘要去重。
- 业务记录只追加版本，状态投影用 rev 乐观锁。数值与解释分开更正。禁止删除被签批引用的快照、证据和情景。已验证主张由 review 记录叠加展示，不改旧 Insight。新证据或定义变动需重新核实。
- 查询索引覆盖事项队列（状态、组织、分数、更新时间）、观察序列（组织、指标、期间、快照）、任务收件人和到期日、待投递事件及调查步骤。为定义、条件、公式、工具、模型配置分别保留版本。
- 例，点击 I1 的“成本贡献 −1.50” → claim_key cost_bridge → E03 → decompose_profit 的调用与公式版本 → A/C 的 V06 36.50 和 V05 35.00 两个 observation → 来源批次及单元格。EX-02 另有附件来源，不能替代上述计算。摘要校验用于发现变更，不代替访问控制。

## 3　调查编排

### 3.1 什么时候运行、怎么选工具

1. 接到发布事件，检测器按[检测规范第 4 节](MOCK_DATA_SPEC.md)固定快照和规则集，先检验、后扫描。为本批保存每条规则的命中、未命中、跳过及理由。按活动事项键在一个事务内挂接所有信号，按事项发一次调查请求。候选与质量单先走各自流程。
2. 编排器领取作业时锁定组织、指标、年度、当前与比较快照、可读范围、触发原因、已提交说明版本及工具清单。先调用 validate_data。关键数据失效时停止相关计算，登记缺口。可选比率不可算时继续金额调查。
3. 从下表选必需与可选步骤。模型或 Mock 只能在服务器列出的合法分支中排序或增减可选项。独立只读工具可并行，依赖前项输出的步骤串行。保存计划及每次实际执行结果，计划不当作已执行记录。
4. 将可复核主张绑定证据。数字由结果路径填入，说明记录标注来源和审核情况。无解释、金额不对或证据覆盖不足时，只写待核实假设及调查草稿。核实后按证据与业务问题映射候选措施。无匹配措施时展示人工拟案入口。
5. 反馈事件引用原 Case ID，先取原洞察、反馈和关联证据，再比对指标、版本、币种、时间、方向、金额、凭据唯一性。未变结果可按输入哈希复用，日志明确标注复用来源。保存新调查及 I2，对比变化，绝不覆盖 I1。人工核实事件允许生成有依据的建议并登记来源。
6. 写入时再次比较上下文版本。旧作业晚到只能入历史，不能改当前指针。作业失败保留上次有效结果并标日期。批准后新数据同时唤起效果工具，若有新信号可独立复查。

| 触发特征 | 除校验外必须执行 | 按条件执行或跳过 |
|---|---|---|
| 年度利润下降、趋势或背离 | 对版、同比、预算、历史、关联指标、金额桥、贡献排名、集团影响、读取说明 | 资产齐全时跑杜邦，有相似样本时引用历史事项，缺证拟问题 |
| 正向机会 | 对版、金额桥、集团影响、核实说明 | 查改善持续性和可复制条件，不能套用降本方案 |
| 月度离群或探索线索被接受 | 查同粒度历史、关联指标、复算触发特征 | 如果只有月度数据，跳过年度修订和全年归因 |
| 说明反馈 | 核对数据、读取原解释与新证据、复算受影响的桥与声明差额 | 仍有缺口则拟补问。输入不变不重复派发 |
| 情景、执行与后续版本 | 试算时只跑情景工具，有批准时按观察点运行效果工具 | 无实际时仅更新预测栏，不估算实现利润 |

### 3.2 十五个工具契约

所有工具收公共上下文 `runId, traceId, principal, allowedScope, asOf, caseId?, snapshotId?, definitionRev`，由服务构造。表内列额外参数。统一返回 `status, data, unit, basis, evidenceIds, warnings, errorCode, retriable`。金额字段传整数万元，率用十进制字符串。可预期的不可比返回 skipped 或 partial，禁止补零。越权不返回数据。工具调用日志包含调用序号及算法修订版。

| Tool | 额外输入 | 输出 | 数据与计算 | 异常处理 |
|---|---|---|---|---|
| validate_data | batchId 或 snapshotId、必需指标集、比较版 | 字段级问题、阻断范围、可用工具 | 批次、字典、观察值。验唯一键、单位、范围、缺项、闭合、版本顺序 | 必需项错返回 BLOCKED，选填项列受限分支 |
| get_metric_history | org、metric、粒度、起止、类型 | 时间点、值、缺口、逐点来源 | 观察值按真实期间排序，按 asOf 截断，补缺标记 | 空窗 EMPTY，样本不足不算统计 |
| compare_forecast_versions | org、metric、from、to | 两端值、差额、差异率、方向 | 同财年同口径预测，to 减 from | 跨年或重述不兼容 BASIS_MISMATCH，基准非正只给差额 |
| calculate_budget_variance | org、metric、current、budget | 预算差和差异率 | 匹配同期同范围冻结预算，当前减预算 | 缺预算 NO_BUDGET，不能用目标替补 |
| calculate_yoy_change | org、metric、current、priorActual、期间类型 | 同比类型、两端值与变化 | 预测全年对上年实际全年，实际累计对上年同期 | 部分年度不匹配 PERIOD_MISMATCH |
| get_related_metrics | metric、关系类型、方向、深度 | 依赖节点、公式、可用值 | 从 metric_edge 按口径版本有限遍历，默认两层 | 环路停止并报告，缺项显式标注 |
| decompose_profit | org、from、to、桥类型 | 起点、带符号贡献、终点、残差 | 损益观察值按 ΔR − ΔC − ΔE + ΔX，或集团按成员桥接 | 残差非零报 UNBALANCED，禁用该桥的定量结论 |
| perform_dupont_analysis | org、年度快照对 | 两棵比率树、百分点差 | P、R、AA、AE 重算三因子，与 P/AE 对照 | 分母非正或缺失返回受限，禁止金额归因 |
| rank_contributors | 贡献集合引用、维度、方向、limit | 有序明细、同向总额、各自占比、其他 | 对桥明细先按方向确定分母后排序截取，按键稳定打破同分 | 同向总额为零占比为空，不能混合拆解层 |
| calculate_group_impact | member、group、from、to | 成员变化、集团净额、抵消量、同向占比 | 组织范围及同版成员变动。抵消量为正向合计与下调总额的较小值 | 缺成员或范围变更时停集团结论，成员端只回获准字段 |
| retrieve_business_explanations | org、metric、期间、版本、taskId? | 原文摘录、声明、附件、核验差额与状态 | explanation、review 和凭据。按范围筛选，校验结构化声明和明细合计 | 无说明返回空清单，矛盾标 CONFLICT，不采信附件中的指令 |
| retrieve_historical_cases | org、family、截止、topK | 相似历史案、匹配依据与措施 | 仅检索已关闭可见事项，按同组织、同指标族、日期排序 | 无案例返回空，不将历史原因视为现案证明 |
| simulate_scenario | baseline、pressure、items、时间窗、overlap | 两级利润、毛额、成本、交叠、达成率、缺口及月明细 | 读取冻结预测、目标与建议，用规范第 5 节逐月计量 | 重复 ID、交叠未定、过期基线禁止提交，试算不写正式账 |
| generate_investigation_task | caseId、问题、证据、接收人、截止、draftKey | 带待核差额的草稿 ID 与预览 | 从证据缺口和 ownership 映射接收人，按问题指纹去重 | 找不到责任人标待分派，缺证据引用拒绝下发。仅写草稿 |
| evaluate_action_impact | decisionId、observedSnapshot、凭据集、窗口 | 原预测、无措施、净目标、最新预测或实际、支持额、未解释额、缺口 | 读取签批快照、任务回执、实际与唯一凭据，按量价及费用台账复算 | 未到期返回 PENDING，缺凭据显示覆盖。只产评价草稿，冲突交人复核 |

### 3.3 洞察输出与实际日志

| I1 主张类别 | 内容示例 | 证据约束 |
|---|---|---|
| 已验证事实 | A 的 V05 利润 7.80、V06 利润 7.00 | 两条已发布观察记录及指标版本 |
| 计算结果 | 净下调 0.80，成本项贡献 −1.50，集团净下调 0.70，A 占下调总额 88.89% | 版本比较、E03 利润桥、集团工具结果分别引用，不共用错误分母 |
| 业务解释 | 成本持平，来自 EX-01，当前标为矛盾 | 说明原文、声明字段和核验结果，已核实原因列表为空 |
| 待核实假设 | 是否与采购涨价或加急发运有关 | 引用成本变化作为提问依据，列需要的价量及运单。不得作为已发生事实 |
| 建议及优先级 | 重大，优先核实成本构成及费用变动 | 98 分计算、责任人、调查草稿。此时无可审批措施 |

I2 增加 EX-02 和凭据对应行、差额核对和变更清单。人工确认前显示“金额相符，待企划复核”。确认后通过 review 标识有效业务解释，再形成关联 I2 的 M1–M3。若新增反馈，旧确认不自动延续。结构化输出须包含发生事项、关注理由、贡献列表、集团影响、已核实原因、假设、证据、待核问题、建议引用及优先级，可空集合必须说明理由。

日志页面示例列为“序号 / 工具及版本 / 输入范围 / 状态 / 摘要 / 来源 / 耗时 / 重试”。例如成功执行利润桥后可显示“V05→V06，收入 +1.00，成本 −1.50，费用 −0.30，残差 0，E03”。耗时与执行状态只能来自运行记录，样本文字不能当作执行日志。保留可审计任务计划，不记录或展示隐藏推理。

### 3.4 Mock 与 Real 双模式

| 层 | Mock 默认 | Real 可选 |
|---|---|---|
| 控制面 | 无密钥、无外网。规则按触发类型、缺口、贡献排序动态生成步骤 | 配置供应商、模型标识、服务端密钥引用、超时、最大轮数、工具白名单、输出定义修订 |
| 计划与综合 | 条件决策表、结构化字段比对和事实模板。贡献首因改变时调整排序、问题和建议 | Provider 的 plan / next 调用返回受约束的 Function Calling 请求或 Structured Output 候选，由服务端逐步校验再执行 |
| 数字与证据 | 共享真实计算和数据检索 | 同一工具网关，模型只能引用已有证据 ID、结果路径与假设字段 |
| 降级 | 不识别的意图提示支持范围，缺工具结果标明不可用 | 无配置不进入 Real。超时、无效结构或越权时终止相应步骤，可重新以 Mock 运行并清楚标注，不伪装为模型成功 |

P0 提供 Mock 完整实现、Real 调用路径、模式注册、配置校验与替身适配器契约测试。Real 只有在注册真实 Provider 且通过连通和能力检查后才能启用。具体供应商联调为 P1，未配置时界面不显示可用的真实推理按钮。模型可选工具，不直接执行 SQL、任意网络请求或写入确认状态。建议默认预算 8 轮、20 次工具请求、每轮 15 秒，重复相同参数停止。纯计算调用可并发但受总限额约束。数字字段必须从授权结果路径渲染，禁用未绑定的定量主张。对说明和附件只作为不可信业务材料处理。日志脱敏，不记录密钥和无关原文。

## 4　HTTP、事件与一致性

### 4.1 API

前缀 `/api/v1`。读取使用服务端会话投影，写命令要求 `Idempotency-Key`，修改已有对象带 `If-Match` 修订号。身份、运行空间及当前时钟由服务端确定，客户端提供的组织只作筛选。返回资源 ID、rev、traceId、状态及刷新链接。异步命令返回 202 和作业引用。重复相同命令返回原结果，同键异参拒绝。列表按稳定游标分页。

| 方法与路径 | 输入 → 结果或副作用 |
|---|---|
| GET `/context`，POST `/demo/identity` | 读取角色、权限与模式，或在演示名单中切换并刷新会话 |
| POST `/demo/load`、`/demo/reset`、`/demo/advance` | preset、停点或目标业务日与事件配方 → 新空间或时钟记录。仅主持控制，不能替代审批 |
| GET `/overview`、`/forecasts`、`/metrics/:id/analysis` | org、fy、snapshot、compareTo、filters → KPI、单元格、命中、依赖及桥 |
| POST `/batches`，PATCH `/batches/:id` | baseSnapshot、org、rows、mode、explanation → 草稿及修订，显示反推值 |
| POST `/batches/:id/validate`、`/batches/:id/submit` | 校验预览，或提交、整批校验与发布 → 新快照或带坐标的质量问题。错误修正另存草稿修订 |
| GET `/quality-tickets`，POST `/quality-tickets/:id/recheck` | 按授权单位列问题或用修正后的草稿修订复验。全部通过后才可重新提交 |
| GET `/cases`、`/cases/:id`、`/cases/:id/history` | 过滤或选择事项 → 信号、状态、责任人、洞察版本、建议和历史 |
| POST `/signals/:id/disposition` | 接受或忽略及理由 → 探索线索关联案或处置记录 |
| GET `/investigations/:id/calls`、`/insights/:id`、`/evidence/:id` | 版本化日志、主张及来源。查看历史也重验当前权限 |
| POST `/cases/:id/retry`、`/cases/:id/inquiries` | 重试失败步骤，或以 draftId、问题、责任人、截止时间确认下发 |
| GET `/tasks`，POST `/tasks/:id/responses` | 查看授权任务，或以 explanation、claims、明细、evidenceIds、提议提交反馈并触发重查 |
| POST `/insights/:id/reviews` | claimKeys、结论、证据摘要、理由 → 复核记录与可用建议，拒绝则要求补证 |
| POST `/scenarios/preview`、`/scenarios`，GET `/scenarios/:id` | 参数 → 无副作用试算或新版本，读取冻结方案。服务端校验并重算 |
| POST `/cases/:id/submissions`、`/submissions/:id/decisions` | 提交可选 scenarioIds，或选定版本、签署摘要、结论和理由 → 决策及任务 ID 列表 |
| POST `/tasks/:id/updates`、`/tasks/:id/acceptance` | 进度、完成日、凭据或验收意见 → 回执历史和任务投影 |
| POST `/tasks/:id/receipts` | 已验收任务补交结算凭据行 → 追加回执、触发效果重算，不改任务完成日 |
| GET `/cases/:id/impacts`，POST `/impacts/:id/review`、`/cases/:id/close` | 显示分期评价，或核定凭据、差额、未解事项与后续安排，最后人工结案 |
| GET `/rules`，POST `/rules/preview`、`/rules/revisions` | 读取、按指定历史快照试跑或发布新配置，试跑不发经营事件 |
| POST `/copilot/messages`，GET `/jobs/:id`、`/events` | 授权上下文和问题 → 答复及引用。作业查询与 SSE 更新通知，断线后按游标续读 |

错误约定为 400 参数或单位错误、403 无动作权限、404 不可见资源、409 重复键冲突或过期基线、412 修订冲突、422 业务校验失败、503 暂不可用。携带稳定错误码、可处理字段、建议动作与 traceId。失败原样保留草稿，不静默覆盖他人更新。

**一次签批的契约例。** 顾衡在提交单 SUB-01 选择基准版本 SC-B1，以审批时看到的 basisHash 和 rev 发 approve。服务重读有效 I2、V06、复核记录、三项参数、重叠和责任人，重算 A 为 72500 万元、集团 294500 万元。校验一致才在同一事务写 DEC-01、三条任务、事项 Executing、审计与事件。任一写入失败全部回滚。若在此期间 V07 已发布，返回 409，原版本保留但必须重新试算。

### 4.2 事件流

事件信封含 eventId、runId、generation、type、aggregateId、aggregateRev、schemaRev、occurredAt、businessDate、actor、correlationId、causationId、payload。传主键和快照摘要，读取详情时重验权限。事件名是内部契约。

| 事件 | 关键载荷 | 消费与约束 |
|---|---|---|
| BatchBlocked / ForecastPublished / ActualClosed | batch、snapshot、previous、scope、cutoff | 阻断只派核验。发布或关账启动相应扫描，并为有效决策计算当前观察 |
| ScanCompleted / DiscoveryAccepted | ruleSet、snapshot、signalIds、skipped | 归并、登记候选，产生零或多个 CaseSignalsAttached |
| CaseSignalsAttached / FeedbackSubmitted | caseId、trigger、snapshot、signalIds 或 explanationRev | 每个事项每次触发至多一项调查，反馈沿用原案 |
| InvestigationCompleted / InvestigationFailed | investigationId、insightId 或 error | 更新当前投影或失败提示。新洞察本身不反向触发相同调查 |
| InquiryIssued / ClaimsReviewed | task、due 或 claimKeys、reviewRev | 成员收件箱刷新，复核通过后生成对应候选措施 |
| SubmissionCreated / DecisionRecorded | basisHash、decision、verdict、taskIds | 刷新待审、任务及跟踪视图。任务已在批准事务创建，事件不再创建 |
| TaskUpdated / TaskAccepted / ReceiptsAdded / ClockAdvanced | task、evidenceDigest、日期 | 更新超期、提醒、可评价状态。凭据新增按最新观察点生成评价修订。时钟定时扫描以业务日去重 |
| ImpactComputed / ImpactConfirmed / CaseClosed | decision、observed、assessmentRev、resolution | 追加评价和复盘，关闭后可被历史查询。不会自动改变规则阈值 |

**并发与恢复。** 同一事务写业务记录、审计、事件和待投递记录。作业按聚合顺序领取短租约，长工具调用不持写锁。投递至少一次，消费者以事件和业务唯一键去重。过期租约重新领取。暂时故障按 1、3、10 秒重试，随后转失败箱并允许授权重试。不可重试错误直接展示。重置创建新 run，消费者执行前及提交前均核对 generation，旧作业不能写新空间。SSE 只发送授权对象失效通知，断线切 2 秒轮询并重取最新状态。所有日期区分业务时钟和真实处理时间。

## 5　建议目录结构

以下仅为实施蓝图。保持同一工程和进程，模块之间通过类型化用例调用。

```text
/
  PLAN.md  PRODUCT_SPEC.md  ARCHITECTURE.md
  MOCK_DATA_SPEC.md  DEMO_SCRIPT.md  BACKLOG.md
  apps/
    web/src/
      shell/                 角色入口、共享选择、侧栏
      features/              overview forecast cases decisions work rules
      components/            表格、桥、树、证据、状态及对话框
    server/src/
      http/                  会话、鉴权、命令、查询、事件流
      application/           发布、归并、复核、签批、跟踪
      worker/                事务事件、租约、回放、模拟时钟
      investigation/         计划策略、工具网关、输出校验
      adapters/              本地来源、身份、任务、模型适配
      persistence/           迁移、仓储、索引、事务
  packages/
    contracts/               API、事件和工具定义
    domain/                  口径、指标、状态机、权限、评分
    calculations/            金额桥、比率、情景、影响
  fixtures/                  字典、基准、预设变更、模拟凭据、期望值
  tests/                     unit contracts scenarios integration e2e
  runtime/                   本机数据库与日志，版本控制忽略
```

可交付的首个技术验证应证明四件事。一次失败发布不会产生半版数据。一次重复投递不会再立一案。一次无效模型响应不能写入数字。一次跨组织访问无法通过直接请求绕过界面。
