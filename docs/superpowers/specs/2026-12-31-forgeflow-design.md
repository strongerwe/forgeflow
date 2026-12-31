# ForgeFlow 技术架构与详细设计 V0.1

**评审稿 · 2026-12-31 · 建设路径 B**　|　[业务规划 V1.0](../../ForgeFlow%20整体规划与架构设计%20V1.0.md)

一人兼任三种角色或三人分工时，Codex 接手一条需求后，需要知道当前能做什么、还缺谁确认。交付后，团队要能从这条需求追溯每次决定、实际提交和对应安装包。

**建议先看一个失败场景。** 研发设计已经通过，测试用例还在等评审。研发在另一台电脑打开工作区，即使本地已有确认文件，插件依然应返回“设计评审 1/2，等待测试用例评审”。测试负责人确认后，服务端复查原始评论、项目角色与材料版本。只有两个评审仍有效、任务清单就绪，才允许插件启动编码。详见[同一场景的接口样例](forgeflow-v1/contracts.md)及[验收场景](forgeflow-v1/pilot.md)。

| 阅读目的 | 文档 |
| --- | --- |
| 核对建设顺序、框架、进程边界和例外 | 本文 |
| 决定谁能确认、何时推进、变更后如何恢复 | [工作流、OpenSpec 与角色](forgeflow-v1/workflow.md) |
| 评审表结构、并发分配、重试和隔离 | [MySQL 数据设计](forgeflow-v1/data.md) |
| 评审 MCP 工具、GitHub 评论、只读查询与错误语义 | [接口契约](forgeflow-v1/contracts.md) · [首批只读 API 草案](forgeflow-v1/read-api.openapi.yaml) |
| 核对首个可演示场景、阶段范围与 30 项试点检查 | [试点与验收设计](forgeflow-v1/pilot.md) |

## 1. 已确认与待评审的边界

**已确认**　先完成架构与详细设计，再分阶段建设。ForgeFlow Server 采用 **Java 模块化单体**，以 **stronger-microservices-cloud** 为基础框架，使用 **JDK 25、Spring Boot 3.5、Maven、MySQL 8 和 MyBatis-Plus**。该选型约束 ForgeFlow 自身的 Server。被管理项目可以保留已有技术栈、基础框架和版本。公司级插件通过 GitHub 私有仓库分发，项目锁定版本。首版平台只读。

**已确认的两项授权边界**　主仓库只归一个项目，业务仓库逐项目获得明确授权后可复用。项目测试负责人确认本次试装的安装包、目标测试环境和有效期。试装仍需具备环境操作权限，使用电脑控制须另行授权。

**本稿建议**　先在本仓库按产品组件划目录，服务端按业务能力划包，一个进程、一个数据库。先验证单仓库完整流程，再加存量多仓库。中间环节的确认角色、具体工具名、表名、发布目录、同步频率和示例项目均供评审。原规划中的 10.1 仍为暂定，尚未指定实际部署网络。本文没有授予项目权限，也没有生成任何审批结论。

| 建设路径 | 可先验证的内容 | 主要代价 |
| --- | --- | --- |
| A 先做插件 | 快速试用 Skills 和本地规格 | 编号、跨用户身份和审批容易出现临时实现 |
| **B 先定契约，再逐条贯通业务流程（已选）** | 每一阶段都能从 Codex 操作追到服务端判定与只读视图 | 需要先把版本、权限和失败语义写清楚 |
| C 先做平台 | 较早展示项目总览 | 缺少真实操作与评审证据时，容易把演示状态当成流程事实 |

首版不做通用工作流引擎、多 Agent 工具适配、强制拦截人工 Git 操作、生产自动部署或在线文档库。公司模板是正式交付约束，模板原件缺失时只能演练映射及缺项处理，不能宣称已通过质控。

## 2. 运行边界

```mermaid
flowchart LR
  H["负责人"] --> C["Codex 与 ForgeFlow 插件"]
  C --> L["项目工作区 / OpenSpec"]
  C --> E["Drive 与 Figma"]
  C -->|MCP| M["Server 工具入口"]
  H -->|人工评论| G["GitHub Issues 与代码仓库"]
  H --> V["只读平台"]
  V -->|GET| Q["Server 查询入口"]
  M --> A["身份与项目授权"]
  Q --> A
  A --> F["项目、需求、评审与交付"]
  F -->|放行前回查| G
  G -.->|可选 Webhook| S["同步作业"]
  S -->|定期核对| G
  S --> F
  F --> D[("MySQL 8")]
  F -->|按可见范围返回| Q
```

图中的工具、查询、身份、业务模块与同步作业均在同一个 ForgeFlow Server 中。Agent 在目标项目工作区运行编译、测试与打包。Server 不执行用户仓库中的构建脚本，不收取源码、OpenSpec 正文、网盘文件或制品二进制。它只保存身份、授权、业务元数据、版本、状态、证据引用和必要历史。

| 事实 | 记录与判定责任 | 故障时的行为 |
| --- | --- | --- |
| 任务、提交、PR、人工结论 | GitHub 原始对象。Server 按项目、轮次、角色、基线判定有效性 | 回查失败显示待核验，旧缓存不能放行 |
| 业务编号、角色、阶段、试装授权、交付状态 | Server 的事务记录。插件请求操作，平台读取结果 | 已获授权的阶段内工作可继续。新授权、正式编号与跨阶段推进等待恢复 |
| 规格、任务细项、项目专属 Skills | 工作区及对应 Git 仓库。项目级共享规格与各仓库实现关联 | 保留本地修订，不以文件存在代替远端核验 |
| 质量文档、视觉稿、报告、安装包 | Drive、Figma、GitHub 或公司指定存储。平台只索引链接与版本 | 链接过期或无权限单独提示，不将资料标记为已审核 |

### 建议的源码组织

```text
forgeflow/
├── plugin/                     插件清单、通用 Skills、OpenSpec 模板、版本检查
├── server/                     Maven 应用，单一可执行 JAR
│   └── src/main/java/io/stronger/forgeflow/
│       ├── access/             GitHub 身份、公司授权、项目权限
│       ├── project/            初始化、仓库绑定、插件版本与同步策略
│       ├── work/               编号、需求、任务、迭代、关联产物
│       ├── review/             基线、轮次、证据、阶段判定
│       ├── verification/       用例、交互授权、缺陷、阻塞
│       ├── release/            版本清单、交付验证、归档
│       ├── integration/        GitHub、收件箱、发件箱、定期核对
│       └── entry/              MCP、只读 HTTP、Webhook、定时任务
├── platform/                   只读静态资源，建议 Vue 3 与 TypeScript
└── docs/                       规划、设计、评审材料
```

这是设计中的目录。业务按需求贯穿三个组件，一项需求对应一组验收条件。每个 Java 业务包公开 application 接口，内部封装领域对象和自己的 Mapper。入口只转换身份、请求与响应。跨包通过应用接口传不可变 ID 和结果，不暴露 Mapper。外部服务通过调用方定义的端口接入，集成模块实现端口。统一配置放在应用装配处，禁止业务状态依赖 HTTP 或 MCP 会话内存。

源码可先共仓管理，插件和平台仍独立出版本。分发仓库可发布从 `plugin/` 导出的版本。若将来按规划建议物理拆仓，沿用同一套接口和发布版本约束。这个选择不改变被管理的多仓库项目必须设置独立项目管理仓库的规则。

## 3. Stronger 接入设计

本次对照用户指定的 [Stronger 源码基线](https://github.com/strongerwe/stronger-microservices-cloud/tree/d8bff2825287172075caab278318c19ad2a30515)。本地参考提交为 `d8bff2825287172075caab278318c19ad2a30515`。建议参考 [Context 消费示例](https://github.com/strongerwe/stronger-microservices-cloud/blob/d8bff2825287172075caab278318c19ad2a30515/docking-example/context-starter-example/pom.xml) 继承根 Parent，由它导入 [Stronger BOM](https://github.com/strongerwe/stronger-microservices-cloud/blob/d8bff2825287172075caab278318c19ad2a30515/stronger-microservices-cloud-dependencies/pom.xml)。本项目没有其他 Parent 约束，直接继承可复用编译、测试和打包约定。仅在公司另有强制 Parent 时再考虑单独导入 BOM。

| 接入点 | 设计取值与使用范围 |
| --- | --- |
| 应用坐标 | 建议 `io.stronger.forgeflow:forgeflow-server`，业务版本独立。Parent 为 `io.stronger:stronger-microservices-cloud:0.0.1-SNAPSHOT`，使用 `<relativePath/>`，不靠兄弟目录解析 |
| 构建 | Parent 要求 JDK 25。应用声明 `spring-boot-maven-plugin` 触发 Parent 中的 repackage。验收可执行 JAR，避免误发 `target/plain` 下的普通 JAR |
| HTTP | `org.springframework.boot:spring-boot-starter-web` 与 `io.stronger:stronger-microservices-cloud-common`。只读 REST 适配 `io.stronger.common.WrapperResponse<T>` 的 `code/message/data`，成功码为字符串 `0`。业务错误实现 `ApiError`。MCP、Webhook 和 OAuth 保留各自协议 |
| 请求追踪 | `io.stronger:stronger-microservices-cloud-context-spring-boot-starter` 提供 Servlet 请求跟踪。`X-Trace-Id` 仅供关联日志，当前用户来自服务端验证的身份。异步任务显式传递关联 ID |
| 持久化 | `io.stronger:stronger-microservices-cloud-domain` 已依赖 `com.baomidou:mybatis-plus-spring-boot3-starter`。业务表适配 `BaseEntity`，历史事件独立建模。`com.mysql:mysql-connector-j` 运行时引入，版本交给 BOM |
| 按需引入 | 日志 Starter 只考虑脱敏运行日志，正式审批证据单独持久化。无跨进程调用、缓存或表格填报需求的场景不引入 Feign、Redis、Excel。公司模板的格式和映射另行核对 |

**已做的依赖核对**　使用 JDK 25 对参考项目 `docking-example/context-starter-example/pom.xml` 运行 Maven 离线 `help:effective-pom`。解析出 Boot `3.5.11`、MyBatis-Plus `3.5.17`、Connector/J `8.0.33`，编译目标为 25。核对范围是参考消费者的依赖管理，未构建 ForgeFlow 应用。

**可复现性风险**　本机同版本 Parent 与源码一致，本机 BOM 比源码少四个 Excel 条目（Core、Dict、自动配置和 Starter）。开发联调时建议从指定提交在隔离仓库构建完整 Stronger，或取公司不可变制品。留存提交、BOM 与实际使用构件的校验值。正式版本以公司发布为准。变更框架另开需求，不在业务初始化时升级。首轮验收要确认 `dependency:tree` 和实际 JAR 内容，不能用本机现有快照替代验证。

下表记录本次核对的 POM 文件 SHA-256，可复查快照差异。实际投产还需核对 JAR 和依赖树。

| 参考文件 | SHA-256 |
| --- | --- |
| Stronger 根 Parent，源码与缓存相同 | `6026416d1d57362eac28140b9953646996b8e378b9cf713e89a780a43e57d50b` |
| 源码 BOM | `c0dcf72763deeb0d759fa13c6c00aa4813e963af53ea1757a6d18e4dc50263ab` |
| 本次离线解析使用的缓存 BOM | `cd2dd2e8e358bf685f27fef68e50790f8f32738ae6309b1f4282459f41a8c35a` |

## 4. 接入协议与信任边界

**插件**　公司私有仓库发布版本化插件，包含清单、Skills、MCP 配置和规格模板。新项目锁定选定的公司稳定版，存量沿用原版。插件启动与恢复时比较本地版本、项目锁定和 Server 兼容范围。差异不改团队配置，提示切换。管理员经核验后升级，保留配置快照和专属 Skills。跨项目版本切换、不同 Codex 客户端安装行为是联调项，不能假设宿主原生提供按工作区隔离的版本锁。[OpenAI 插件打包说明](https://developers.openai.com/plugins/build/plugins)

**MCP**　建议选择 Streamable HTTP，Server 暴露 `/mcp`。候选为 Spring AI 1.1 系列的 `spring-ai-starter-mcp-server-webmvc`，使用 `STREAMABLE`。单独管理兼容的 Spring AI BOM，先在 Stronger 消费项目验证依赖收敛、协议握手和会话身份，再锁定具体补丁版。Stronger BOM 未管理这项 Starter。这里使用 MCP 服务端能力，模型仍由 Codex 提供。[Codex MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli) · [Spring AI 兼容范围](https://docs.spring.io/spring-ai/reference/1.1/getting-started.html) · [WebMVC 传输](https://docs.spring.io/spring-ai/reference/1.1/api/mcp/mcp-server-boot-starter-docs.html)

**GitHub 身份**　候选为 ForgeFlow 授权服务以 GitHub 为登录上游。Codex 获取面向 ForgeFlow MCP 资源的授权，Web 使用服务端会话。Server 校验签发方、资源、有效期和作用域，再按经核验的 GitHub 用户 ID 定位档案。独立的 GitHub App 用户授权用于以本人身份发表评论，安装授权用于读取项目和同步。凭据隔离，MCP 令牌不转发给 GitHub，GitHub 令牌不写入工作区、工具输出或审计正文。[MCP 授权规范](https://modelcontextprotocol.io/specification/latest/basic/authorization) · [GitHub App 用户授权](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app) · [GitHub 当前用户](https://docs.github.com/en/rest/users/users#get-the-authenticated-user)

**审批完整性**　自然语言只用于准备评审内容。Codex 路径在用户明确操作后才可提交，联调需验证宿主是否能提供与具体内容绑定的用户确认。若无法建立可信的逐次确认，保留 Codex 展示与跳转，在 Issue 由本人确认，Codex 直接审批标记为未通过联调。任何普通 MCP 参数、Agent 摘要、同步账号或 Webhook 消息都不能直接写出有效批准。详见[人工确认与放行规则](forgeflow-v1/workflow.md)。

**网络与故障**　支持 GitHub 直达、经网关、仅出站三种部署。仅出站时，内网 Codex 可达 Server，Server 主动核对 GitHub。登录回调、公司代理和用户浏览器是否可达需在目标网络实测。可用时，Webhook 入口先按原始请求体验证签名，再按投递标识去重并入队。服务器主动回查处理丢失、重复和乱序。普通轮询间隔建议 5 分钟，每日完整核对，按项目覆盖。限流按返回的重试时间退避，放行不能依赖下一轮轮询。[GitHub Webhook 校验](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries)

## 5. 评审与下一步

本次确认的重点是模块边界、首条流程及[工作流中的中间角色建议](forgeflow-v1/workflow.md)。建议以单仓库样例走通“建项 → 主 Issue → 三方评审 → 只读追溯”作为首个可演示结果，接续双设计确认、编码与自测、审查与验收、三方交付归档，形成首个完整试点。后续以存量多仓库回归。该分期不会取消首版任一强制审核。

技术评审通过后再固化基线、拆分编码任务并开展实现。实际试点仓库、质量团队模板和公司发布的框架版本尚未指定。原件和外部授权仅在需要真实联调的阶段接入。现阶段不写入任何外部项目，不预填确认文件。
