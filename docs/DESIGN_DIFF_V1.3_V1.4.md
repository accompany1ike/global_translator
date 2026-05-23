# TranslitHub 技术方案 v1.3 vs v1.4 差异对照表

| 属性 | 值 |
|------|-----|
| 对照基准 | [TECHNICAL_IMPLEMENTATION.md](./TECHNICAL_IMPLEMENTATION.md)（v1.3） |
| 对照目标 | [TECHNICAL_DESIGN_V1.4.md](./TECHNICAL_DESIGN_V1.4.md)（v1.4） |
| 生成日期 | 2026-05-23 |

---

## 1. 总览

| 维度 | v1.3 | v1.4 | 变更性质 |
|------|------|------|----------|
| 文档篇幅 | ~1510 行，含 10 个附录 | ~765 行，2 个附录 | 精简 |
| 产品模式表述 | 多租户 SaaS | 多租户 SaaS + GitHub App | 表述强化 |
| 核心架构 | Vercel + MySQL + Inngest + 单一 GitHub App | 相同 | **无变更** |
| 已确认决策 Q1–Q6 | 全部一致 | 全部一致 | **无变更** |
| 设计粒度 | 实现级（含完整代码、Step 详解、依赖清单） | 方案级（保留关键接口与流程） | 粒度降低 |

---

## 2. v1.4 新增设计（相对 v1.3 的核心增量）

| # | 变更项 | v1.3 状态 | v1.4 设计 | 影响范围 |
|---|--------|-----------|-----------|----------|
| **N1** | **首次翻译触发** | 通过 `/repos/:id/confirm` 确认页 + `translation/initial` 事件触发 | Dashboard「开始首次翻译」按钮；`POST /api/repos/:id/sync` 传 `{ fullSync: true }` | API、Dashboard、Onboarding UX |
| **N2** | **错误重试策略** | Inngest `retries: 3`；OpenRouter 块级重试 1s→2s→4s | 统一指数退避 **5s → 25s → 125s**；明确区分可重试（超时/5xx/限流）与不可重试（4xx） | Inngest、翻译引擎 |
| **N3** | **缓存失效策略** | `TranslationBlock` 表持久化块缓存，无 TTL / 无定时清理 | 独立 `Cache` 表 + **`expiresAt`（20 天）** + 每日 `cache.cleanup` 定时任务 | 数据模型、Inngest、性能 |
| **N4** | **强制全量刷新** | 无显式 API 参数 | `fullSync: true` 忽略缓存，强制重新翻译 | API、翻译引擎 |

---

## 3. 文档结构与表述

| 章节/要素 | v1.3 | v1.4 | 说明 |
|-----------|------|------|------|
| §1.5 读者索引 | ✅ 有 | ❌ 移除 | 精简 |
| 术语表 | 13 项（含 SaaS 实例、User Authorization 等） | 5 项 | 保留核心术语 |
| 架构图 | 详细 ASCII 多组件图 | 简化树形图 | 信息等价，表达更短 |
| 目录结构 | 完整 monorepo 树（含 translation/、components/） | 精简 src/ 骨架 | v1.4 未列出 translation 子模块细节 |
| 里程碑 | M1–M4 + 周期 + checkbox 明细 | M1–M6 一行摘要 | v1.4 新增 M5（通知与重试）、M6（上线准备） |
| 附录 | 10 个（依赖、F 映射、Step 详解、索引建议等） | 2 个（App 配置 + 变更摘要） | v1.4 大幅精简 |
| 范围外 | 含 docs/ 子目录、MDX、自托管、多 Git 平台等 | 仅列私有库、PR、Stripe、Checks | v1.4 范围描述更短 |

---

## 4. 产品与用户流程

| 维度 | v1.3 | v1.4 | 差异说明 |
|------|------|------|----------|
| Onboarding | Landing → 登录 → Dashboard → 安装 → **`/repos/:id/confirm` 确认页** → 全量翻译 | 登录 → Dashboard → 安装 → **`「开始首次翻译」按钮`** → sync API | UX 路径简化，去掉独立 confirm 路由 |
| 基准语言检测 | franc-min 自动检测；`README.md` → `README.{detected}.md` 迁移流程 | 未描述检测逻辑，仅规定显式后缀 | v1.4 **省略**首次接入检测细节 |
| 预设语言 | 8 语言（en, zh-CN, zh-TW, ja, ko, es, de, pt） | 配置示例 3 语言（en, ja, es） | v1.4 未固化 8 语言列表 |
| 语言导航栏 | §6.5 完整设计（HTML 注释 marker） | ❌ 未提及 | v1.4 **移除** |
| 仓库状态机 | `pending_confirm` / `active` / `syncing` / `error` / `suspended` | 未定义状态枚举；Dashboard 显示 "Not translated" / "Last synced" | v1.4 简化状态模型 |
| Free 配额 enforcement | `canAddRepository()` + suspended 机制详述 | 表格提及 ≤5 仓库，无 enforcement 代码 | v1.4 **省略**配额 enforcement 实现 |

---

## 5. GitHub 集成

| 维度 | v1.3 | v1.4 | 差异说明 |
|------|------|------|----------|
| 认证方式 | 单一 GitHub App（githubAppProvider） | 相同 | **无变更** |
| Setup URL | `https://translithub.com/repos/connect/callback` | 未提及 Setup URL | v1.4 简化 |
| 订阅事件 | `installation` + `installation_repositories` + `push` | `Push` + `Installation` | v1.4 未单独列 `installation_repositories` |
| Webhook 响应码 | `200 OK` | **`202 Accepted`** | 语义更明确（异步处理） |
| Push 过滤 | bot email、message tag、README 正则详述 | 仅说明监听基准文件变更 | v1.4 简化 |
| Bot Commit message | `docs(i18n): sync README translations [translithub]` | `chore(i18n): sync README translations` | 前缀与 tag 不同 |
| Commit 冲突重试 | expectedHeadOid 不匹配 → 最多 2 次 | 未描述 | v1.4 **省略** |
| Provider 实现 | 完整自定义 OAuthConfig 代码 | 引用 `@auth/core/providers/github-app` | v1.4 使用官方 provider |

---

## 6. 翻译引擎

| 维度 | v1.3 | v1.4 | 差异说明 |
|------|------|------|----------|
| 分块方式 | remark + split-by-heading (depth≤2) | MD AST 按 heading 分割 | 思路相同 |
| 缓存存储 | `TranslationBlock` 表（按 repo+branch+blockId+targetLang） | **`Cache` 表**（按 repoId+filePath+blockHash） | **模型重构** |
| 缓存 TTL | 无过期，持久存储 | **20 天** + 定时清理 | **v1.4 新增** |
| 块级并发 | `blockConcurrency: 5`（同语言块并行） | **块级串行**（保持上下文） | **策略变更** |
| 语言执行 | `langSequential: true` | 未明确 | v1.4 未描述 |
| 保护区域 | code/url/badge/html 详述 | 未描述 | v1.4 **省略** |
| OpenRouter 重试 | 3 次，1s→2s→4s | 纳入 Inngest 统一 5s→25s→125s | 重试层级合并 |
| Prompt 模板 | System prompt 要点详述 | 未描述 | v1.4 **省略** |
| 增量删除语义 | 源删除 heading → 目标移除对应块 | 未描述 | v1.4 **省略** |
| 质量观察 | Dashboard 展示 blocksTranslated/blocksSkipped | 未描述 | v1.4 **省略** |

---

## 7. 数据模型

| 维度 | v1.3 | v1.4 | 差异说明 |
|------|------|------|----------|
| 枚举类型 | `UserPlan`, `UserRole`, `RepositoryStatus`, `SyncJobStatus` | 无枚举；`plan`/`status` 用 String | v1.4 简化类型系统 |
| User 字段 | 含 `role`, `openrouterApiKeyEncrypted`, `openrouterModel`, `notifyEmail` | 含 `plan`, `planExpiry`, `name`；**无** Key 加密字段 | v1.4 未设计 Free 用户 Key 存储 |
| Installation | 无独立表；`Repository.installationId: Int` | **独立 `Installation` 模型** | v1.4 新增实体 |
| 缓存表 | `TranslationBlock`（含 targetLang, branch） | **`Cache`**（含 filePath, blockHash, expiresAt） | **核心差异** |
| 任务表 | `SyncJob`（含 blocksTranslated/Skipped/Failed, commitSha） | **`Task`**（含 type, retryCount；字段更少） | 简化 |
| Webhook 幂等 | `WebhookDelivery` 表 | 未定义独立表 | v1.4 **省略** |
| Repository 字段 | `githubRepoId`, `baselineFilePath`, `status`, `confirmedAt` | `repoId`, `baselineLang`, `webhookSecret`；**无** status | 字段命名与结构不同 |
| 表名映射 | `@@map("users")` 等 snake_case | 默认 Prisma camelCase | 风格不同 |
| 连接池 | `connection_limit=1`（Serverless 保守） | **`connection_limit=10`** | **数值变更** |

---

## 8. API 设计

| 维度 | v1.3 | v1.4 | 差异说明 |
|------|------|------|----------|
| 接口数量 | 12+ 个（含 confirm/retry/settings/jobs/api-key 等） | 8 个（精简 CRUD + sync + webhook + admin） | v1.4 合并/移除多个接口 |
| 首次翻译 | `POST /api/repos/:id/confirm` | `POST /api/repos/:id/sync` + `{ fullSync: true }` | **路径与语义变更** |
| 手动同步 | 未单独列出 sync | `POST /api/repos/:id/sync` | v1.4 统一入口 |
| 重试失败 | `POST /api/repos/:id/retry` | 未单独列出（可能复用 sync） | v1.4 合并 |
| 删除仓库 | 未列出 | `DELETE /api/repos/:id` | v1.4 **新增** |
| 用户 API | `/api/user/api-key`, `/api/user/settings` | `GET /api/user/me` | v1.4 简化 |
| 响应格式 | HTTP 状态码 + `{ error: "..." }` | 统一 `{ ok: true/false, data/error }` | **格式变更** |
| 错误码 | UNAUTHORIZED / TENANT_MISMATCH / QUOTA_EXCEEDED 等 | 未定义错误码枚举 | v1.4 简化 |
| 租户 helper | `getRepositoryForUser()` | `assertRepoOwnership()` + ForbiddenError | 命名与异常类型不同 |

### API 对照明细

| 功能 | v1.3 路径 | v1.4 路径 | 状态 |
|------|-----------|-----------|------|
| 仓库列表 | `GET /api/repos` | `GET /api/repos` | 相同 |
| 仓库详情 | `GET /api/repos/:id` | `GET /api/repos/:id` | 相同 |
| 首次/全量翻译 | `POST /api/repos/:id/confirm` | `POST /api/repos/:id/sync` | **变更** |
| 手动同步 | — | `POST /api/repos/:id/sync` | v1.4 新增 |
| 重试 | `POST /api/repos/:id/retry` | — | v1.4 移除 |
| 更新配置 | `PATCH /api/repos/:id/settings` | — | v1.4 移除 |
| 同步历史 | `GET /api/repos/:id/jobs` | — | v1.4 移除 |
| 删除仓库 | — | `DELETE /api/repos/:id` | v1.4 新增 |
| 设置 API Key | `POST /api/user/api-key` | — | v1.4 移除 |
| 用户设置 | `PATCH /api/user/settings` | — | v1.4 移除 |
| 当前用户 | — | `GET /api/user/me` | v1.4 新增 |
| Admin Pro | `PATCH /api/admin/users/:id/plan` | 相同 | 相同 |
| Webhook | `POST /api/webhooks/github` | 相同 | 相同 |
| Inngest | `POST /api/inngest` | 未列出 | v1.4 省略 |

---

## 9. Inngest 任务队列

| 维度 | v1.3 | v1.4 | 差异说明 |
|------|------|------|----------|
| 函数命名 | `handle-installation`, `handle-push`, `sync-translation`, `send-error-email` | `webhook.received`, `sync.translate`, `cache.cleanup`, `email.error` | 命名风格不同 |
| 安装处理 | 独立 `handle-installation` | 合并在 `webhook.received` | v1.4 合并 |
| 翻译函数 | `sync-translation`（8 步 step.run 详述） | `sync.translate`（骨架代码） | v1.4 简化 |
| 缓存清理 | ❌ 无 | **`cache.cleanup`（每日 UTC 0 点）** | **v1.4 新增** |
| 错误邮件 | `send-error-email` / `notification/error` | `email.error` / `onFailure` 钩子 | 触发方式不同 |
| 事件名 | `github/push`, `translation/sync`, `translation/initial` | `translation/sync.requested`, `cache/cleanup.scheduled` | 命名不同 |
| 并发控制 | `concurrency: { limit: 5, key: repositoryId }` | 未描述 | v1.4 省略 |
| Step 级重试 | 强调 `step.run()` 避免重复翻译 | 未描述 | v1.4 省略 |

---

## 10. Dashboard 界面

| 维度 | v1.3 | v1.4 | 差异说明 |
|------|------|------|----------|
| 路由前缀 | `/repos`, `/settings` | **`/dashboard`**, `/dashboard/repos/:id` | 路由结构变更 |
| 安装引导 | `/repos/connect` + `/repos/connect/callback` | 未单独列出 | v1.4 简化 |
| 首次确认页 | `/repos/:id/confirm` | 合并到列表页「开始首次翻译」按钮 | **UX 简化** |
| 国际化 | next-intl 中英文 | 未提及 | v1.4 省略 |
| Admin | `/admin/users` | 相同 | 相同 |
| 状态展示 | badge：active/syncing/error/suspended | Not translated / Last synced N days ago | 表达简化 |

---

## 11. 配置文件 `.translithub.yml`

| 字段 | v1.3 | v1.4 | 差异 |
|------|------|------|------|
| 基准语言 | `baseline_language: zh-CN` | `baseline: zh` | 字段名不同 |
| 目标语言 | `target_languages` | `targets` | 字段名不同 |
| 模型 | `openrouter_model` | `model` | 字段名不同 |
| 分块深度 | `split_depth: 2` | ❌ | v1.4 未列 |
| 排除分支 | `exclude_branches` | ❌ | v1.4 未列 |
| 导航栏 | `navbar.enabled` | ❌ | v1.4 未列 |
| Commit 消息 | `commit.message` | ❌ | v1.4 未列 |
| 路径匹配 | ❌ | `paths`, `exclude` | v1.4 **新增** |
| 兼容旧名 | 兼容 `.global_github.yml` | 未提及 | v1.4 省略 |
| 优先级 | yml > Dashboard > 默认 | 未描述 | v1.4 省略 |

---

## 12. 安全与部署

| 维度 | v1.3 | v1.4 | 差异说明 |
|------|------|------|----------|
| 用户 Key 加密 | AES-256-GCM + `ENCRYPTION_KEY` 详述 | 未描述 | v1.4 **省略** |
| Admin 识别 | `User.role = admin` + `ADMIN_GITHUB_IDS` 首次提升 | `ADMIN_USER_IDS` 环境变量 | 机制不同 |
| 环境变量数量 | 15+ 个（含 ENCRYPTION_KEY, EMAIL_FROM, INNGEST_*） | 9 个 | v1.4 精简 |
| MySQL 连接串 | `connection_limit=1` + `pool_timeout=20` | `connection_limit=10` | **数值差异** |
| 本地开发 | 含 inngest-cli dev + ngrok 说明 | 基础 4 步 | v1.4 简化 |
| Vercel 部署 | 8 步详细流程 | 未描述 | v1.4 省略 |
| Serverless 连接风险 | §17.1 专节详述 | R1 风险表一行 | v1.4 精简 |

---

## 13. 验收标准

| 类别 | v1.3 | v1.4 | 差异 |
|------|------|------|------|
| 功能项数 | 13 项（含单一 App 登录、租户隔离、yml 覆盖等） | 9 项 | v1.4 聚焦核心路径 |
| 质量验收 | 5 项（code 不译、URL 不变、badge 等） | ❌ 无独立章节 | v1.4 **移除** |
| 性能验收 | 未独立成章（散见 §14） | 3 项（Webhook <3s、100 段落 <5min、缓存命中不调 LLM） | v1.4 **新增**独立性能验收 |
| v1.4 新增验收项 | — | 20 天缓存失效、3 次指数退避 | 对应 N2/N3 |

---

## 14. v1.3 有而 v1.4 未保留的内容

以下内容在 v1.3 中有详细设计，v1.4 精简版中**未体现**（不代表废弃，而是文档粒度降低）：

| # | 内容 | v1.3 章节 |
|---|------|-----------|
| R1 | franc-min 基准语言自动检测 | §5.2 |
| R2 | README.md → README.{lang}.md 首次迁移 | §5.2 |
| R3 | 8 预设语言列表与 ISO 映射 | §5.3, §19.1 |
| R4 | 语言导航栏注入 | §6.5 |
| R5 | Markdown 保护区域（code/url/badge） | §6.3 |
| R6 | Prompt 模板要点 | §6.6 |
| R7 | 用户 OpenRouter Key AES 加密存储 | §13.2 |
| R8 | Repository 状态机（pending_confirm 等） | §8.1 |
| R9 | SyncJob 详细统计字段 | §8.1 |
| R10 | WebhookDelivery 幂等表 | §8.1, §4.4 |
| R11 | Setup URL /repos/connect/callback | §4.2 |
| R12 | installation_repositories 事件 | §4.2 |
| R13 | Commit 冲突 expectedHeadOid 重试 | §4.5 |
| R14 | F-01 ~ F-16 需求映射表 | §19.6 |
| R15 | sync-translation 8 Step 详解 | §19.7 |
| R16 | 关键 npm 依赖清单 | §19.2 |
| R17 | 参考文档链接 14 条 | §19.3 |
| R18 | SaaS 租户开发自检清单 10 项 | §19.5 |
| R19 | MySQL 索引建议 | §19.9 |
| R20 | Free 配额 canAddRepository enforcement | §8.3 |

---

## 15. 不变的核心设计（两版一致）

以下决策与架构在两版中**保持一致**，v1.4 未做变更：

- 多租户 SaaS，共享 Schema + 行级 `userId` 隔离
- Vercel + MySQL 8.0+ + Prisma + Inngest 部署栈
- 单一 GitHub App 统一登录与仓库授权
- 显式后缀 `README.{baseline_lang}.md`（Q3）
- Hash 增量翻译基本思路
- OpenRouter 作为 LLM 提供方
- MVP 错误通知：邮件 + Dashboard（Q2）
- Free ≤5 仓库；Pro 管理员手动切换（Q5）
- Bot Commit 回写仓库
- Webhook HMAC 验签 + delivery 幂等
- Installation Token 缓存 50 分钟
- 生产域名 translithub.com（Q6）

---

## 16. 建议合并方向

若要以 v1.4 为基线、吸收 v1.3 精华，建议优先处理以下 **需决策** 项：

| 优先级 | 冲突/缺口 | 建议 |
|--------|-----------|------|
| P0 | 缓存模型：`TranslationBlock` vs `Cache` | 明确是否引入 20 天 TTL；或两者并存（块缓存 + 过期策略） |
| P0 | 首次翻译：`/confirm` vs `/sync?fullSync=true` | 统一 API 路径与 Dashboard 交互 |
| P1 | 数据模型简化 vs 完整（枚举、SyncJob、WebhookDelivery） | v1.4 模型适合 MVP 骨架；v1.3 适合直接开发 |
| P1 | `connection_limit=1` vs `10` | 按 Vercel Serverless 实际压测确定 |
| P2 | 语言导航栏、franc 检测、8 语言预设 | 需求文档 F-04/F-07/F-09 仍要求，v1.4 应补回或标记 MVP 裁剪 |
| P2 | 用户 OpenRouter Key 加密 | Free 层必需，v1.4 数据模型需补 `openrouterApiKeyEncrypted` |
| P3 | Bot commit message 前缀 | 统一为 `docs(i18n)` 或 `chore(i18n)` |
| P3 | Webhook 响应 200 vs 202 | 202 语义更准确，建议采用 v1.4 |

---

*本对照表基于 2026-05-23 两版文档全文比对生成。*
