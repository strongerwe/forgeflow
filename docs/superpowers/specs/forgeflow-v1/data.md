# ForgeFlow 数据模型与事务设计

[返回技术架构](../2026-12-31-forgeflow-design.md)　·　[工作流](workflow.md)　·　[接口](contracts.md)

**数据库已选 MySQL 8，数据访问已选 MyBatis-Plus。** 以下物理设计供评审，尚未执行迁移。沿用 Stronger BOM 的版本管理。落地前用目标 MySQL 8 的实际小版本验证字符排序、约束、事务和执行计划。

## 1. 建模约定

- 建议单公司部署起步，保留 `company_id`。身份由 GitHub 站点和经核验的用户 ID 联合定位。所有业务查询同时校验公司和项目。项目代号按大写规范化，业务类型用显式枚举。查询凭据与成员资格均不从客户端传入的公司字段推断。
- InnoDB，字符集 `utf8mb4`。业务代号、幂等键和外部标识采用区分大小写的精确比较。建议业务表继承 Stronger `BaseEntity`，映射 `id BIGINT`、`create_time DATETIME(6)`、`update_time DATETIME(6)`、`is_delete TINYINT DEFAULT 0`，时刻统一 UTC。该类使用 `IdType.INPUT`，建议应用插入前显式填入全局唯一 Long 并验证并发唯一性。跨接口的 ID 用字符串表示。
- 可变记录含 `revision BIGINT NOT NULL DEFAULT 1`，更新带项目条件、原 revision 和状态条件，影响行数应为 1。追加式审计和证据表使用独立 PO，仅含主键与记录时间，无逻辑删除过滤。撤销或作废记录原因，编号、历史版本及原审批事件不回收。
- 下表省略 `ff_` 前缀和上述公共字段。`*_id` 默认为 BIGINT，GitHub 外部 ID 用规范化字符串，版本及枚举用 VARCHAR，计数用 BIGINT，布尔值用 TINYINT。除特别列出的未结束时间、可选引用和截止时间外，关键列非空。JSON 仅存有限配置、结构化范围及摘要。大文档、源码、OpenSpec 文件、令牌、原始 webhook 正文均不入业务表。
- `U(...)` 为唯一键，`I(...)` 为查询索引。下表 `P` 代表 `project_id`，`O` 代表 `object_id`。同一项目内部的引用使用 `(P,id)` 复合唯一键并以复合外键或同事务的归属校验阻止串项目。公司级关系按 `company_id` 校验。首版的可变业务表均有主键 `id`，聚合只有一个写入模块。

## 2. 关系概览

```mermaid
flowchart LR
  U["user_account"] --> A["project_grant"]
  P["project"] --> A
  P --> R["repository"]
  P --> O["work_object"]
  O --> B["baseline"]
  B --> W["review_round"]
  W --> E["decision_event"]
  E --> V["role_verdict"]
  U --> E
  O --> X["resource_link"]
  R --> X
  O --> L["release_item"]
  R --> L
  B --> T["test_permit"]
```

### 项目与授权

| 表 | 关键列 | 唯一性与用途 |
| --- | --- | --- |
| `company` | code、default_sync_json、policy_revision | U(code)。公司默认频率与版本 |
| `user_account` | github_host、github_user_id、login、status | U(github_host,github_user_id)。登录名可变，仅展示 |
| `company_grant` | company_id、user_id、capability、active | U(company_id,user_id,capability)。分别授予 COMPANY_ADMIN、CREATE_PROJECT |
| `project` | company_id、code、name、state、plugin_version、auth_revision、sync_override_json、board_ref 可空 | U(company_id,code)。首次建项及重入的唯一身份 |
| `project_grant` | P、user_id、capability、active、granted_by、granted_at、revoked_at 可空 | U(P,user_id,capability)，I(user_id,active,P)。PROJECT_ADMIN、PRODUCT、DEV、QA、VIEW 各自一行 |
| `grant_history` | P、user_id、capability、auth_revision、action、actor_id、effective_at | U(P,user_id,capability,auth_revision)。按生效时间还原评论时点的授权。撤销后重授不能恢复原结论 |
| `repository_identity` | company_id、github_host、repo_external_id、full_name、binding_mode | U(company_id,github_host,repo_external_id)。真实仓库的稳定身份与绑定互斥点，重命名不生成新仓库 |
| `repository` | P、identity_id、purpose、authorization_ref、active | U(P,identity_id)。记录 SINGLE、MANAGEMENT 或 BUSINESS 用途。授权证明关联真实仓库、项目和操作范围 |
| `project_home` | P、repository_id、identity_id | U(P)，U(identity_id)。复合引用同项目同身份的绑定。唯一 SINGLE 或 MANAGEMENT 仓库，初始化完成时必须存在 |

公司初始管理员由部署方在首次装机时指定并留痕，空库不能让首个登录者自动成为管理员。管理权限与业务确认分开。建议公司管理员管理额外跨项目 VIEW 权限，项目管理员仅管理自己项目成员。授权变更与 `project.auth_revision` 递增、审计事件同事务。查询先取权限并集再分页，撤销一项授权不删除其他有效权限。确认流程同时检查公司、用户、项目及当前有效授权。

### 编号、需求与证据

| 表 | 关键列 | 唯一性与用途 |
| --- | --- | --- |
| `number_counter` | P、kind、last_value | U(P,kind)，初始 0，不受年度或仓库影响 |
| `work_object` | P、kind、seq_no、business_no、draft_key、draft_digest、title、state、parent_id 可空、iteration_id 可空、due_at 可空 | U(P,kind,seq_no)，U(P,business_no)，U(P,kind,draft_key)。I(P,iteration_id,kind,state,id) |
| `object_edge` | P、source_id、relation、target_id | U(P,source_id,relation,target_id)，I(P,target_id,relation)。实现、验证、影响和交付等多对多关系 |
| `external_identity` | P、source、source_scope、source_key、O | U(P,source,source_scope,source_key)。历史系统或同一仓库中的单个外部对象 |
| `main_issue` | P、O、repository_id、issue_id、issue_number、url | U(P,O)，U(P,repository_id,issue_id)。需求和发布分别绑定各自主 Issue |
| `resource_link` | P、O、kind、provider、scope_key、external_id、revision_key、url、visibility、status | U(P,O,kind,provider,scope_key,external_id,revision_key)。提交包含仓库 ID 与完整 SHA，文档使用文件 ID 和版本。允许同一 PR 支撑多条需求 |
| `baseline` | P、O、stage、version_no、digest、policy_version、change_id、source_ref | U(P,O,stage,version_no)。source_ref 指向可还原的外部快照 |
| `baseline_item` | P、baseline_id、ref_kind、ref_id、revision_key、ac_key | U(P,baseline_id,ref_kind,ref_id,revision_key,ac_key)。按 LINK 或 BASELINE 保存版本依赖。无单一场景时 ac_key 使用 ALL |
| `lane` | P、O、stage、current_baseline_id 可空、active_round_id 可空、status、owner_id 可空、started_at 可空、ended_at 可空 | U(P,O,stage)。仅指向当前有效轮次。历史记录独立保存 |

建议类型沿用规划中的 EPIC、REQ、CHG、TASK、DES、TP、TC、BUG、DOC、REV、RPT、REL、ITER 等。只有需要独立追踪的对象领号。外部服务主键、需求业务编号、变更内 AC 编号和版本号各有独立用途。索引列长度要显式限制，例如来源、类别各 24 字符、作用域和外部 ID 各 128 字符、修订键 96 字符。避免把 URL 或 JSON 作为唯一键。

### 评审、测试和发布

| 表 | 关键列 | 唯一性与用途 |
| --- | --- | --- |
| `review_round` | P、O、stage、round_no、baseline_id、main_issue_id、required_roles、risk_set_digest 可空、state、opened_at | U(P,O,stage,round_no)。角色集合和风险清单随轮次冻结 |
| `confirmation_intent` | P、user_id、subject_ref、payload_digest、expires_at、state、proof_ref 可空、consumed_at 可空 | 主键即意图 ID。本人确认依据由可信通道补充，条件更新只允许消费一次。保留关联标识供外部写入对账 |
| `decision_event` | P、round_id、comment_id、comment_version、author_id、origin、action、role_set、reason 可空、risk_set_digest 可空、evidence_url、observed_at | U(P,round_id,comment_id,comment_version)。保留提交、编辑、删除、失效及原因，修订键包括事件类型和内容摘要 |
| `role_verdict` | P、round_id、role_code、decision_event_id、user_id、result、risk_accepted、auth_revision | U(P,round_id,role_code)。有效投影，可由事件与当前权限重新核验，兼任共享来源事件 |
| `test_permit` | P、baseline_id、run_key、qa_user_id、source_ref、scope_digest、scope_json、status、expires_at、revoked_at 可空 | U(P,run_key)。工具、应用、用例与数据范围共同限定本轮授权 |
| `finding` | P、O、stage、category、status、owner_id、reason、opened_at、resolved_at 可空、resolution 可空 | I(P,O,resolved_at)。技术和业务阻塞逐条关闭，逾期按计划时间计算 |
| `release_candidate` | P、release_id、baseline_id、manifest_ref、package_link_id、package_digest | U(P,release_id,baseline_id)。将制品组合与实际生成的包绑定，候选基线早于试装与最终报告 |
| `release_item` | P、release_id、baseline_id、repository_id、component_key、version、commit_sha、artifact_link_id、checksum、reused | U(P,baseline_id,repository_id,component_key)。同一仓库可有多份制品 |
| `install_permit` | P、candidate_id、environment_key、run_key、authorizer_id、scope_digest、source_ref、status、expires_at、revoked_at 可空 | U(P,run_key)。一次候选包试装的授权依据。只记环境标识和授权引用，不收集环境凭据 |
| `verification_item` | P、baseline_id、check_key、outcome、reason、evidence_id 可空 | U(P,baseline_id,check_key)。区分 PASSED、FAILED、UNVERIFIED |
| `archive_record` | P、release_id、baseline_id、state、archive_ref 可空、last_error 可空 | U(P,release_id,baseline_id)。重试相同版本不得重复归档 |

### 幂等、同步和审计

| 表 | 关键列 | 约束与处理 |
| --- | --- | --- |
| `command_receipt` | company_id、actor_id、scope_key、operation、request_key、request_digest、result_ref、state | U(company_id,actor_id,scope_key,operation,request_key)。建项前作用域为公司，其余为项目。相同键不同载荷返回冲突 |
| `outbox` | P、event_key、kind、target_id、state、attempts、next_at、lease_until 可空、last_error 可空 | U(P,event_key)，I(state,next_at,id)。提交事务后异步处理外部写入 |
| `inbox` | provider、installation_key、delivery_key、target_ref、state、received_at | U(provider,installation_key,delivery_key)。仅保留经过校验的事件定位与摘要 |
| `sync_cursor` | P、repository_id、feed、watermark、last_success_at 可空、last_error 可空 | U(P,repository_id,feed)。完整批次成功后推进游标 |
| `audit_event` | company_id、P 可空、actor_id、operation、subject_ref、correlation_id、before_ref、after_ref、observed_at | I(company_id,P,observed_at,id)。追加式记录授权、基线、放行、失败、风险接受和归档 |

## 3. 会影响实现的事务

**T1 建项**　校验授权与幂等键，创建项目、创建者 PROJECT_ADMIN、初始化状态和审计同事务提交。外部资源在提交后按步骤建立或绑定，部分成功时仍为 `INITIALIZING`。重复调用重返缺项。未完成角色、主仓库与版本登记不得标记 READY。禁止按同名代号自动接管。

**T1a 仓库绑定**　核验仓库授权后，按稳定 ID 升序锁定涉及的真实仓库行，复查所有有效绑定。首次绑定由 FREE 转为 HOME 或 BUSINESS。HOME 排斥其他项目及其他用途。BUSINESS 允许逐项目授权复用，不能并存 HOME。撤销最后一条有效绑定后才可恢复 FREE。用途、主仓库指针、仓库授权依据与审计同事务更新。唯一键兜底防止两个不同项目代号并发抢占同一主仓库。重复接入相同绑定时复核权限，禁止静默恢复已撤销的授权。

**T2 发号**　核权后先查草稿及外部来源映射，再锁定 `(P,kind)` 的计数行。行不存在则依唯一键竞争初始化。持锁后用 `SELECT … FOR UPDATE` 读取最新映射。已存在则对比摘要并返回原对象。无映射时原子增加计数、生成至少四位流水号，写入对象、来源映射、请求回执与适用的 Issue 待办事件，同事务提交。事务冲突有限重试，未知提交结果按原键查询，不能重新取号。作废保留原号。测试目标为同一需求草稿并发 20 次只有一条对象、一个发号结果、一个主单创建意图。

**T3 审批与状态转换**　网络回查在事务外完成。事务内按项目、对象、环节的固定顺序锁定相关行，核对 `auth_revision`、`revision`、基线、有效轮次及角色集合。将评论事件与逐角色投影一并提交。两个并行评审都必须指向本轮需求基线。启动编码在同一校验路径中检查任务版本并更新状态，禁止先查后无条件写。受影响的旧投影标记失效，审计和历史不清除。

**T4 外部副作用**　投递采用至少一次处理。主 Issue 或 GitHub 评论写入前生成与业务对象或确认意图绑定的外部标识。请求超时且不确定写入结果时进入 `RECONCILE`，先读取外部记录按关联标识和作者核对。能唯一定位则登记结果，有歧义则交人确认，不盲目再发。通知只作为回查信号，授权、有效轮次和材料版本仍须校验。

**T5 试装和最终交付**　候选基线固定包及校验值，试装许可关联候选包、环境、项目 QA 的确认依据和有效期。执行前复查未撤销、未到期、当前角色有效、环境匹配及实际包校验值。验证报告引用该候选基线。最终交付基线汇集该报告、候选基线和剩余风险。所有需求均已验收、制品齐备、无未处理失败，三个有效角色结论齐全，且未验证项对应的风险清单被三方明确接受，才可创建归档请求。外部归档成功后核验结果引用与当前基线，以条件更新写入 DELIVERED。失败记录原因并保留原确认。材料改变则新基线重审。

## 4. 查询、迁移与回退

- 总览先限定有权查看的项目，再按迭代汇总 `REQ`。先以需求去重聚合评审、阻塞与逾期，禁止直接联接多条证据后计数。详情按业务号定位，批量查环节、证据、关系及发布记录。以规模化样本核对查询计划与分页稳定性，暂未实测。
- 建议迁移分为 `V001 身份与项目`、`V002 编号与关联`、`V003 评审与同步`、`V004 验证和交付`。每次先在隔离的 MySQL 8 空库和上一版样本上验证。首版不在开发者现有业务库中执行试验。
- 升级先加兼容列和索引、分批回填并对账，再切读写。旧客户端仍在线时不删除字段。回退先停止新任务和外部投递，再切回兼容版本，保留已发编号、审批事件、角色历史和交付记录。回退后核对同步游标以及未知结果的外部写入。
