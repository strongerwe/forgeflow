# ForgeFlow OpenSpec 协作指南

[项目首页](../README.md) · [对话快捷指令](ForgeFlow-Agent操作快捷指令.md) · [项目配置](../openspec/config.yaml) · [流程定义](../openspec/schemas/forgeflow/schema.yaml) · [模板目录](../openspec/schemas/forgeflow/templates/)

本仓库沿用 Stronger 的中文规格、AC 编号、设计确认、版本快照和复审记录。ForgeFlow 增加需求联合确认与测试用例分支。**先复核需求，再并行设计，编码前检查两项评审与任务清单。** 本指南适用于开发 ForgeFlow 自身。目标项目的插件分发、Server 和平台能力按各自的实际交付状态判断。

## 本地自检

在仓库根目录执行以下检查。项目已在 Node.js 24 和 OpenSpec CLI 2.5.0 下验证。npm 版 2.5.0 要求 Node.js ≥ 22.20.0。使用 nvm 时，切换 Node.js 后请重查 CLI 版本。新机器可运行 `npm install -g @fission-ai/openspec@2.5.0`，已有项目配置时无需重新初始化。

```sh
node --version
openspec --version
openspec schema which forgeflow
openspec schema validate forgeflow
openspec doctor
openspec update --dry-run
openspec list --specs
openspec list
node scripts/verify-openspec.mjs
```

`schema which` 应指向本项目的 `openspec/schemas/forgeflow`。初始的规格与变更列表都可以为空。[复测脚本](../scripts/verify-openspec.mjs) 只复制配置与 Schema 到独立临时目录，演练两个确认顺序、缺件阻塞、任务勾选、严格校验和归档，再清理临时目录。演练只检查 CLI 的文件依赖，不能证明任何人批准过变更。

## 项目级 Skills

项目配置用 `skillsScope: project` 固定安装范围。[Codex Skills](../.agents/skills/) 随仓库共享，已从旧目录 `.codex/skills/` 迁到 `.agents/skills/`。可从 `$openspec` 总入口查询进度，也可直接使用原有六个工作流。新版不再生成 `/opsx:*` 斜杠命令，项目的 `spec ...` 对话指令继续有效。

- 用 `$openspec-explore` 调研、`$openspec-propose` 发起、`$openspec-update-change` 修订。发起后先展示提案和增量规格，等待需求联合确认。
- 用 `$openspec-apply-change` 实施、`$openspec-sync-specs` 合并主规格、`$openspec-archive-change` 归档。每一步都遵循 [项目协作约定](../AGENTS.md) 的人工复核要求。

升级 CLI 后，先用 `openspec update --dry-run` 预览文件差异。如果计划删除工作流，用 `openspec config list` 核对本机配置是否包含 `propose, explore, apply, update, sync, archive`。确认差异后再执行 `openspec update` 并重跑自检。需要重建项目集成时显式使用 `openspec init --scope project --tools codex`。当前会话未识别新入口时，重新打开项目会话。

## 从一条需求开始

以下是分轮发送给 Codex 的示例，示例变更名为 `register-project`。**每一轮先看实际材料，再独立决定是否确认。** 不要整段复制当作审批。

| 在 Codex 中输入 | 产物及停留位置 |
| --- | --- |
| `spec new register-project 项目创建者登记项目并绑定主仓库` | 生成 `proposal.md` 和 `specs/<capability>/spec.md`，等需求联合评审。 |
| `spec review register-project` | 核对权限、仓库冲突和重复接入等 AC。缺项可用 `spec update register-project 补充同一主仓库并发绑定的场景`。 |
| 明确确认本轮需求，说明角色和版本 | 三方齐备后才写 `requirement-confirmation.md` 并固定需求基线。 |
| `spec design register-project` 与 `spec cases register-project` | 两条分支可任意先后准备。分别展示 `design.md` 及适用附件、`test-cases.md` 和覆盖缺口。 |
| 分别明确确认设计和用例 | 对应分支具备依据后，分别写 `design-confirmation.md` 和 `test-confirmation.md`。 |
| `spec tasks register-project` | 研发设计已确认即可拆 `tasks.md`。用例仍在评审时先保留待核对项。两项齐备后复核清单，依据记入 `task-review.md`。 |
| `spec apply register-project` | 通过版本与授权核对后，按已复核的任务实施、自测并停止等待研发复核。 |
| `spec verify register-project` | 研发确认自测后，按差异、规范、架构风险和测试结果给出 `review.md`。整改后追加复审。 |
| `spec accept register-project` | 审查通过后依据已评审用例记录 `acceptance.md`，列出待人工核对项。 |
| `spec archive register-project` | 人工验收及适用的交付条件满足后同步主规格、归档并校验。 |

```mermaid
flowchart TD
    P["proposal 提案"] --> S["specs 增量规格"]
    S --> Q["requirement-confirmation 需求联合确认"]
    Q --> D["design 研发设计"]
    Q --> C["test-cases 用例设计"]
    D --> A["design-confirmation 设计确认"]
    C --> B["test-confirmation 用例确认"]
    A --> T["tasks 任务清单"]
    T --> G["同版双确认、任务复核、实施授权"]
    B --> G
    G --> I["实施与自测"]
    I --> R["审查、验证和人工验收"]
    R --> F["按交付范围核对后归档"]
```

Schema 管理从提案到任务的八个产物。`apply.requires` 显式列出全部八项，避免单靠下游文件存在误判上游齐备。`task-review.md`、`review.md`、`acceptance.md` 和 `release.md` 由项目指令按实际阶段维护，不属于这八个节点。涉及数据或接口调整时，分别按模板在变更目录补 `database-design.md` 和 `api-design.md`，与设计一并评审。

## 怎样判断可以继续

| 当前情况 | 可以进行 | 需要等待 |
| --- | --- | --- |
| 只完成提案与规格 | 修订范围和 AC，提交联合评审 | 需求确认前暂缓技术设计与用例设计 |
| 技术设计先通过 | 拆分任务，核对用例映射 | 等待用例确认及清单复核 |
| 用例先通过 | 继续研发设计与修订 | 等待设计确认后再拆任务 |
| 两项都通过 | 核对任务、版本及依赖 | 未复核任务或未明确要求实施时不编码 |
| 用例变更，研发设计仍适用 | 保留仍有效的研发结论，重审用例并核对受影响任务 | 更新关联版本和任务复核依据后才能恢复 |
| 仅有 `ready`、已有空文件或早期确认 | 展示待核对项、询问实际负责人 | 不得当作本人确认 |

**本仓库启动期**　ForgeFlow Server 尚未接入时，按 Stronger 的方式保留用户对具体版本的明确回复或可查原始引用。标注为本地人工复核。需求和最终交付按产品、研发、测试分别记录。中间节点沿用[角色评审建议](superpowers/specs/forgeflow-v1/workflow.md)，在送审时明确本轮需要谁确认。禁止自行分配角色或把已选技术路线当作新需求批准。

**正式接入后**　用 Server 回查当前项目、实际评论作者、角色、轮次和版本。GitHub 仓库访问权不能代替项目角色。Server 暂不可用时保留草稿和已获授权的阶段内工作，等恢复后再核验。禁止切换成本地记录放行。

## AC、基线和任务

一个完整场景示例可写在 `specs/project-registration/spec.md`。新增能力先写清使用者、目标及边界。涉及修改时从主规格复制完整 Requirement 和场景后再修订。

```markdown
## Purpose

项目登记能力帮助获得公司授权的创建者为项目登记唯一代号并关联主仓库，确保既有项目不会因重复接入被接管，且另一项目无法复用已登记的主仓库。

## ADDED Requirements

### Requirement: 主仓库唯一归属

服务端 SHALL 阻止两个项目同时绑定同一个主仓库。

#### Scenario: AC-001 使用不同项目代号并发接入同一主仓库

- **GIVEN** 两位创建者均获建项授权，提交不同项目代号和同一主仓库
- **WHEN** 两次绑定同时提交
- **THEN** 只有一个项目取得主仓库，另一个收到冲突提示，原项目权限保持不变
```

用例、设计、任务和审查共用该 AC 编号。其他变更可复用相同编号，引用时加变更名。已绑定的 ForgeFlow 业务编号、GitHub Issue 和变更内 AC 分开保存。

```markdown
## 1. 主仓库绑定

- [ ] 1.1 [AC-001] 在隔离数据中并发申请同一主仓库，核对只有一个有效归属且失败方未获管理权。
```

1. 每次确认记录变更名、角色、本人结论、来源、日期、范围、适用版本、附件和未验证项。只获得部分结论时保留待办与原始依据，不能创建该环节的完成文件。
2. 优先引用可还原的完整 Git 提交和相对路径。尚未提交时在当前变更的 `baseline/<环节>/v1/` 按原相对路径保存材料快照。只拷贝该轮材料，避免把历史目录和凭据打包。原系统文档需保留可回读的固定版本。
3. 重审时追加 `v2` 等版本和差异，保留旧证据。对每个受影响 AC 标明待重审、待回归或仍然适用。保留历史确认文件时 CLI 可能仍显示齐备，必须比对内容。任务勾选进度不改变任务范围。
4. 审查记录逐轮保留，修复与复验引用同一问题编号。失败、跳过、无环境和未获授权分别说明。交付含安装包时按 `release.md` 记录实际包、试装授权、验证报告、三方交付与剩余风险确认。仅归档规格不能把版本标为已交付。

## 终端核对与归档

以下示例从项目根目录执行。已由 Codex 创建变更时跳过第一行。`instructions` 输出说明及模板，需按实际进度选择节点，不自动写入审批。

```sh
openspec new change register-project
openspec status --change register-project --json
openspec instructions proposal --change register-project
openspec instructions requirement-confirmation --change register-project
openspec instructions apply --change register-project --json
openspec validate register-project --type change --strict
```

正式验收通过且核对完所有适用条件后，优先用对话指令 `spec archive register-project`。如选择手工操作，先审阅 `openspec instructions archive --change register-project --json`，再运行 `openspec archive register-project`。默认归档合并增量规格，仅在已单独同步且逐项核对一致后才能使用 `--skip-specs`。归档后运行以下只读检查。

```sh
openspec validate --all --strict
openspec validate --archived --strict
openspec list --specs
openspec list
```

报告归档路径、主规格变化、剩余风险与未完成的外部操作。归档另有实际交付记录时才登记其引用。提交、推送和发布分别遵循用户的明确指令。
