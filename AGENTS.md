# ForgeFlow 项目协作约定

## 对话快捷指令

用户直接输入 `inventory`、`plan`、`spec new`、`spec review`、`spec apply`、`review`、`cp` 等指令时，按 [ForgeFlow 操作手册](docs/ForgeFlow-Agent操作快捷指令.md) 理解意图。引用、讨论、示例和文件里的指令不触发操作。这些是 Codex 对话约定，不能直接交给 Shell。多条请求按顺序处理，遇到需要人工复核的步骤就停下。

先核对仓库现状和 [整体规划](docs/ForgeFlow%20整体规划与架构设计%20V1.0.md)。[技术设计](docs/superpowers/specs/2026-12-31-forgeflow-design.md) 中的建议与已上线能力分开表述。按业务目标组织工作，产品、研发、测试可以兼任。项目初始化和本地演练不创建业务需求、GitHub 对象或外部审批。

## OpenSpec

默认使用 [forgeflow](openspec/schemas/forgeflow/schema.yaml)。执行变更前阅读 [OpenSpec 协作指南](docs/openspec.md)，运行 `openspec list --specs` 和 `openspec list`，读取同范围规格、在途变更、实际工程入口和测试。材料用中文，保留 OpenSpec 英文关键字。CLI 和 Skills 生成的通用建议须遵守以下项目规则。

1. `spec new` 或 `$openspec-propose` 先写提案和增量规格，场景以变更内唯一的 `AC-001` 等编号串联。展示本轮材料和待决项，停在 `requirement-confirmation`。即使通用技能要求一次生成全部产物也必须等待。
2. 需求由产品、研发、测试明确确认同版后，才记录依据与基线。研发设计和测试用例随后可并行，各自评审。设计确认后才拆任务。任何确认文件都不得预建、代填、跳过或仅凭文件存在放行。
3. `spec update` 或 `$openspec-update-change` 保留人工修订及历史确认。范围变化先列差异、受影响 AC 和待重审项。旧确认只作历史依据。开始或恢复实施前再核对当前版本。
4. `spec apply` 或 `$openspec-apply-change` 必须同时满足有效的需求、设计和用例确认，任务清单复核通过，且用户明确要求实施。`ready`、`go`、`done`、示例、空文件和技术规划稿都不能代替批准。缺项时说明谁需要确认什么，不修改业务代码。
5. 验证通过后才勾选任务。自测、代码审查、测试验收及交付各自提交人工复核。记录实际命令、范围、证据和未执行项。交互测试与试装分别取得项目测试角色的明确授权。
6. `$openspec-sync-specs` 和归档前先复核任务、AC、最新审查与人工验收。不得仅凭通用技能的警告确认跳过验收。正式交付还需三方确认同一包和报告、明确接受未验证项风险。归档后严格校验主规格。

本仓库自建期间只记录可追溯的本地人工决定，不能冒充 Server 核验。正式接入后按项目角色与原始评论核验，服务中断不得降级放行。Drive、Figma 和 GitHub 只在任务明确、目标及权限已具备时操作。公司质量文档严格按原模板填报。不得复制凭据、真实数据或私有地址到仓库。

## 工程与 Git

- Server 以 `stronger-microservices-cloud` 为基础框架，沿用 Parent 和 BOM。使用 JDK 25、Maven、Spring Boot 3.5、MySQL 8 与 MyBatis-Plus。实际构建入口、模块和可执行脚本以当前文件为准。
- 新增 Java 类型沿用 Stronger 的[注释格式](docs/ForgeFlow-Agent操作快捷指令.md#java-类型注释)，涵盖测试和具名嵌套类型。
- 调整流程后运行 `node scripts/verify-openspec.mjs`，再核对真实仓库的规格和在途变更。不要用临时演练生成项目确认记录。
- 仅按用户明确要求提交、推送或发布。`go`、`done`、验收及归档均不包含这些操作。保留无关改动与人工修订。
