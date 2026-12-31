# ForgeFlow 接口契约与失败处理

[返回技术架构](../2026-12-31-forgeflow-design.md)　·　[工作流](workflow.md)　·　[事务设计](data.md)　·　[OpenAPI 草案](read-api.openapi.yaml)

接口名和字段是评审建议。下面的 OMS 数据为虚构样例。Web、MCP、同步任务共用服务端的权限、评审与阶段判定逻辑。任何入口都不能单凭传入的用户名、角色或 `approved=true` 放行。

## 1. 请求约定

- 时间为 UTC 的 RFC 3339 字符串。数据库 ID、GitHub ID、修订号和业务编号均用字符串。`version` 是可读版本，`baselineId` 指向不可变材料集合，`expectedRevision` 解决并发写入，三者不能替换。
- 建项以外的项目调用均带 `projectId`。工作对象通过 `businessNo` 定位并复核项目归属。操作者从认证会话取得。统一检查公司、项目、操作、角色、版本与仓库绑定。工具参数按白名单解析。查看权限仅允许查询。
- 每次写操作带稳定的 `requestKey`。涉及修改现有聚合时另带 `expectedRevision`。成员变更比较项目授权版本，其余分别比较目标项目或工作对象的修订号。变更环节、材料、审批投影或依赖条件时同步递增所属对象修订号。重试先查权再查回执，载荷一致时返回原结果及当前可见状态。旧回执不构成再次执行的许可。
- `draftKey` 标识跨重试、跨操作者的同一份草稿。首次分配即创建最小业务对象，后续登记只补字段。换请求键重复提交同一草稿也不另取号。已存在的草稿与初始类型、来源等分配信息冲突时，先显示差异再决定怎样修订。
- 插件记录相对路径、外部对象标识与版本。GitHub 证据按绑定的仓库和资源 ID 回读，不任意抓取用户提交的 URL。Drive 与 Figma 使用[按提交锁定的评审清单](workflow.md)，由负责人核对原系统固定版本。没有固定版本的引用只能供参考。

## 2. MCP 工具目录

表中省略上节的公共参数。写入结果包含目标标识、最新修订号、处理状态及追踪标识。项目管理、业务确认和公司授权相互独立。

| 业务动作 | 工具与主要输入 | 服务端约束与输出 |
| --- | --- | --- |
| 建项或接入 | `bootstrap_project(code, name, mode, repositories, pluginVersion, boardMode)` | 仅 CREATE_PROJECT 可新建。返回项目 ID、已绑定项与剩余步骤。已有项目按 ID 及 PROJECT_ADMIN 恢复。看板可 OFF、LINK 或 CREATE |
| 绑定仓库 | `bind_repository(repositoryId, purpose, authorizationRef)` | PROJECT_ADMIN 发起，另核验仓库授权。主仓库冲突返回 REPOSITORY_CONFLICT，业务仓库复用逐项目核验。建项、接入和后续配置均复用此规则 |
| 登记成员 | `register_project_members(changes)` | PROJECT_ADMIN 增量增撤 GitHub 用户角色，验证目标账号，返回角色清单与 authRevision。未传成员保持不变 |
| 维护配置 | `update_project_settings(patch)`、`finish_bootstrap(checks)` | PROJECT_ADMIN 维护仓库、版本、看板、同步覆盖项。完成时复核必需绑定、角色及初始化结果 |
| 读取工作区 | `get_project_context()`、`get_requirement_context(businessNo)`、`get_traceability(businessNo)` | 返回有效配置和来源、当前角色、环节、阻塞项、下一步及有权访问的索引。按需分页 |
| 发号与登记 | `allocate_identifier(kind, draftKey, title, source?)`、`register_object(businessNo, fields)` | 按对象归属检查业务角色。返回正式编号及主 Issue 创建或绑定状态。新需求和发布产生建单意图。已有主单优先核验绑定 |
| 关联证据 | `register_artifact(businessNo, kind, provider, scope, externalId, revisionKey, url)`、`link_objects(fromNo, relation, toNo)` | 校验操作范围、引用类型与版本。仅允许同项目对象相连。重复关联返回已有 ID |
| 发起评审 | `open_review(businessNo, stage, version, items, dependencies, riskItems)` | 该环节负责人提交。服务端按策略核对必要产物、上游和 Issue，冻结材料，产生 baselineId、roundId 和必需角色 |
| 查询与准备 | `get_my_review_roles(roundId)`、`prepare_review(roundId, roles, action, riskDigest?)` | 返回当前用户可代表的角色。生成只供核对的摘要与评论草稿。可信通道可同时签发限时、单次使用的 intentId |
| 提交与回查 | `submit_review(intentId)`、`check_review_status(roundId)` | 前者仅可消费来自可信交互通道的本人确认并以该用户身份发评论。后者回查实际评论与权限，返回逐角色结果与缺项 |
| 开始或恢复 | `advance_stage(businessNo, target, baselineIds, mode)` | mode 为 START 或 RESUME。按目标动作重新回查，原子记录本次准入与当前环节。不能任意指定最终状态 |
| 记录执行 | `report_stage_result(businessNo, stage, outcome, evidenceRefs, sourceRef?)` | 记录测试、自测、评审报告或外部事件。若提供人工结论来源则发起回查。合并、关闭 Issue 和移动卡片仅为事实 |
| 管理阻塞 | `record_finding(businessNo, stage, category, reason, owner)`、`resolve_finding(findingId, evidence)` | 技术阻塞由执行人上报，业务提议待相应负责人确认。解除逐项留痕，必要时重新校验 |
| 交互测试 | `request_test_permit(runKey, baselineId, scope)`、`check_test_permit(runKey)`、`revoke_test_permit(runKey)` | QA 本人对具体范围作出决定。插件在每段操作前和恢复时复查，无有效许可时不得使用交互工具 |
| 候选安装包 | `register_release_manifest(releaseNo, requirements, items, packageRef, checksum)` | 研发提交已验收范围、清单、完整包和校验值，返回 candidateId 与不可变候选基线 |
| 试装 | `request_install_permit(candidateId, environmentKey, runKey, scope, expiresAt)`、`check_install_permit(runKey)`、`revoke_install_permit(runKey)` | 仅当前项目 QA 本人可批准，申请不等于批准。只在实际可用的授权环境执行。检查结果经 report_stage_result 关联候选包 |
| 归档 | `request_archive(releaseNo, baselineId)` | 归档前复核最终报告、交付与风险确认。返回归档请求 ID，归档回执核验完成后才算已交付 |

**建议的操作分工**　PRODUCT 组织需求和业务变更，DEV 负责设计、任务、实现、审查与发布，QA 负责用例、缺陷和验收。文档、报告跟随所属环节。项目管理员负责项目配置与迭代。关联操作需有起点写权限和终点查看权限。各类协助者可以准备草稿，正式登记与确认分别按当前业务角色和[环节要求](workflow.md)核验。公司授权、额外只读授权和默认策略首版建议由公司管理员通过受控运维入口管理并审计，不开放 Web 编辑。

## 3. 人工评审如何在两个入口汇合

假设 `OMS-REQ-0001` 在 `v1.2` 进入第 2 轮需求评审。用户在项目中兼任产品与研发。Server 生成以下独立评论草稿，用户可逐项核对，并在绑定的主 Issue 亲自发表。

```text
/forgeflow review
object=OMS-REQ-0001
stage=REQ
round=802
baseline=601
version=v1.2
roles=PRODUCT,DEV
action=APPROVE
risk=NONE
```

只接收完整的独立指令。忽略普通对话、引用块、代码块和机器人摘要。拒绝未知字段、重复字段、混入越权角色、版本不符和无效来源。评论由服务端通过 Issue 绑定定位项目，检查原始作者、创建时间、版本和授权历史。确认动作还可为 `REJECT`、`HOLD`、`RETURN`，建议附理由。驳回或退回令本轮停止，修订后重开。暂停阻止放行，需同一有权角色用新评论解除。三方确认按角色计数，上例仍需 QA。

**Codex 提交**　本人确认须绑定用户、项目、轮次、基线、角色、动作、风险摘要和一次性意图。由独立可信通道返回确认事实，普通工具入参无法构造。建议 5 分钟内有效。提交时重新核对角色、同一用户的 GitHub 授权与意图，成功消费只产生一次评论意图。回读实际作者不符则整次无效。直接评论无须 Codex 会话。若宿主无法提供可信动作，停在草稿，用户到 Issue 完成。平台不提供审批按钮。

**剩余风险**　交付时有未验证项，服务端返回逐条风险及对应的摘要值。`risk=NONE` 不能表达接受，必须使用 `risk=ACCEPT:<本轮风险摘要>`。可对同一版本补交本人风险决定。更换制品、变更未验证项或改动报告后，重新冻结并发起交付评审。存在 FAILED 时不允许以风险接受替代修复。

**测试许可**　按相同可信原则记录 QA 的授权、拒绝或撤销。建议备选方式为主 Issue 独立指令 `/forgeflow test-permit`，绑定 runKey、baselineId、范围摘要、到期时间和 ALLOW、DENY 或 REVOKE。范围先由 QA 查阅。许可仅在本次执行内有效，建议最长 30 分钟。不可回查时中止交互并记录最后一步。工具自身的运行权限独立检查。

**两次冻结**　先冻结候选包及清单。静态检查通过后，针对候选 ID、校验值、环境、操作范围、时间窗和本次执行号申请试装许可。建议由项目测试负责人经可信确认通道或发布 Issue 独立指令 `/forgeflow install-permit` 明确选择 ALLOW、DENY 或 REVOKE，绑定上述字段。许可须可回查，换包、换环境、超时或撤销均停止执行。试装和电脑控制分别授权。收齐验证结果后，用 `open_review(stage=DELIVERY)` 冻结引用候选包、报告与风险清单的最终交付基线。最终评审不反向授权先前试装。

## 4. 编码准入的输入与拒绝结果

```json
{
  "projectId": "101",
  "businessNo": "OMS-REQ-0001",
  "expectedRevision": "17",
  "requestKey": "oms-cancel-build-17",
  "target": "BUILD",
  "mode": "START",
  "baselineIds": {"REQ": "601", "DESIGN": "602", "CASES": "603", "TASKS": "604"}
}
```

```json
{
  "code": "REVIEW_INCOMPLETE",
  "message": "设计评审 1/2，等待测试用例评审",
  "data": {
    "currentRevision": "17",
    "phase": "DESIGN",
    "missing": [{"stage": "CASES", "roundId": "805", "roles": ["QA"]}],
    "canStart": false
  },
  "traceId": "ff-example-01"
}
```

本例中测试用例还缺测试负责人一票。未启动编码，不写入本地确认。补齐后重新读取当前上下文，以新修订号和新的操作键发起新的启动动作。若在此期间需求版本改变，旧请求不能重放成功。只重试同一笔网络结果未知的请求时沿用原键。

| 业务错误 | 调用方处理 |
| --- | --- |
| `ROLE_DENIED`、`HUMAN_ACTION_REQUIRED` | 展示可用角色或引导本人核对。不得自动替换签署人或补签 |
| `PROJECT_CODE_TAKEN`、`IDEMPOTENCY_CONFLICT` | 检查代号或原始请求差异，不尝试接管同名项目 |
| `STALE_REVISION`、`BASELINE_CHANGED` | 刷新上下文与材料，明确受影响项 |
| `REVIEW_INCOMPLETE`、`TASKS_NOT_READY`、`PERMIT_MISSING` | 返回缺失动作与责任角色，当前动作停止 |
| `VERIFY_UNAVAILABLE`、`RECONCILE_REQUIRED` | 等待来源恢复或核对已产生的外部记录，禁止盲发 |
| `VERIFICATION_FAILED`、`RISK_ACCEPTANCE_MISSING`、`ARCHIVE_FAILED` | 分别修复失败、补齐风险确认或按原归档键恢复 |

MCP 业务失败以工具错误返回，上例为结构化内容。协议错误与未通过身份认证按协议处理。授权失败只返回当前用户可见的信息。外部超时若已提交写入，回执返回待核对状态，禁止据此假定操作成功。

## 5. 平台只读查询

三个查询定义在 [OpenAPI 草案](read-api.openapi.yaml)。Web 登录使用服务端会话。响应只反映最近已核验记录，附上次同步时间及状态，不触发外部写入、补发号、授权或阶段变更。

| 页面 | 查询 | 展示与空状态 |
| --- | --- | --- |
| 公司项目总览 | `GET /api/v1/projects` | 按权限过滤。每项目当前迭代展示验收、阶段分布与三类风险。无需求时验收率为 null |
| 项目需求清单 | `GET /api/v1/projects/{projectId}/requirements` | 按迭代、主阶段和风险筛选。一条需求只出现一次。多个风险取并集 |
| 需求详情 | `GET /api/v1/projects/{projectId}/requirements/{businessNo}` | 逐环节显示基线、负责人、缺失角色、证据、任务进度、提交与交付。多个版本分别展示。断链或未授权时不暴露受限标题、内容或临时下载地址 |

默认每页 20 条，上限 100。建议以不可变 ID 升序做游标，绑定查询条件与用户，每页重新核权。跨项目汇总按授权范围重新计算。未登录返回 401，有查看权但无操作权限返回 403，不可见项目与不存在资源均返回 404。外部链接仍需原系统许可。只有登记为项目内可共享的普通链接才能随项目权限展示，点击后仍由原系统判权。敏感引用需要额外授权，无法核实时只展示资料类别和受限提示。

以下为需求清单响应示例，与上面的编码请求对应。

```json
{
  "code": "0",
  "message": "SUCCESS",
  "data": {
    "items": [{
      "businessNo": "OMS-REQ-0001",
      "title": "用户取消订单",
      "version": "v1.2",
      "revision": "17",
      "phase": "DESIGN",
      "approvedDesigns": 1,
      "risks": ["PENDING_REVIEW"],
      "nextAction": "等待测试负责人确认用例"
    }],
    "nextCursor": null,
    "sync": {"status": "CURRENT", "checkedAt": "2026-12-31T12:00:00Z"}
  }
}
```
