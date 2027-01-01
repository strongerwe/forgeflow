# ForgeFlow

ForgeFlow 是以 Codex 和 OpenSpec 为基础的团队研发工作流。按完整业务需求组织产品、研发和测试工作，支持一人兼任和多人协作。

## 开始使用

在当前仓库的 Codex 对话中发送 `spec init` 检查环境，发送 `spec list` 查看现有规格与变更。想先讨论时使用 `plan <主题>`。准备进入正式流程时，例如发送 `spec new register-project 项目创建与主仓库授权`。第一轮生成提案和增量规格，等待需求联合评审。

按[本地自检](docs/openspec.md#本地自检)准备 Node.js 和 OpenSpec CLI 2.5.0，运行 `node scripts/verify-openspec.mjs` 检查项目级 Skills。脚本在临时目录中演练评审与归档流程，保留仓库的真实变更和评审记录。

| 入口 | 用途 |
| --- | --- |
| [Agent 操作快捷指令](docs/ForgeFlow-Agent操作快捷指令.md) | 规划、评审、工程验证、复盘与 Git 操作 |
| [OpenSpec 协作指南](docs/openspec.md) | 从首次需求评审到双确认、实施、验收与归档 |
| [项目协作约定](AGENTS.md) | Codex 执行边界和人工复核要求 |
| [整体规划与架构设计 V1.0](docs/ForgeFlow%20整体规划与架构设计%20V1.0.md) | 已确认的范围、设计建议和未决事项 |
| [技术架构与详细设计 V0.1](docs/superpowers/specs/2026-12-31-forgeflow-design.md) | Stronger 基础框架、数据模型、接口与试点设计 |
| [研发迭代路线图 V0.1](docs/ForgeFlow%20研发迭代路线图%20V0.1.md) | M0 至 M5 的迭代顺序、依赖、演示目标与首轮验收建议 |

仓库内已配置项目协作流程。规划中的公司插件、ForgeFlow Server 和只读平台仍待建设。
