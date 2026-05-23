# TranslitHub 技术实现方案文档

| 属性 | 值 |
|------|-----|
| 项目名称 | TranslitHub（原 global_github / global_translator） |
| 文档版本 | **v1.5** |
| 产品模式 | 多租户 SaaS + 单一 GitHub App |
| 创建日期 | 2026-05-23 |
| 最后更新 | 2026-05-23 |
| 状态 | **已确认** |
| 生产域名 | translithub.com |
| 关联需求 | [REQUIREMENTS.md](./REQUIREMENTS.md) |
| 文档类型 | 技术实现方案（TDD，MVP 精简版） |

---

## 修订记录

| 版本 | 日期 | 说明 |
|------|------|------|
| v1.0–v1.4 | 2026-05-23 | 见历史版本（完整实现细节版） |
| **v1.5** | 2026-05-23 | 人工确认后精简重写：修正 GitHub App 安装/OAuth 冲突、TiDB Serverless、Installation 表、Bot 身份、Auth.js GitHub Provider |

### 已确认决策

| 编号 | 决策项 | 确认结果 |
|------|--------|----------|
| Q1 | 部署环境 | Vercel + MySQL + Inngest |
| Q2 | 错误通知 | MVP 仅邮件 + Dashboard |
| Q3 | 基准文件命名 | 显式后缀 `README.{baseline_lang}.md` |
| Q4 | ORM | Prisma（provider = mysql） |
| Q5 | Pro 层 | 数据模型 + Admin 手动切换 |
| Q6 | 域名 | translithub.com |
| **Q-A** | GitHub App 安装流程 | **方案 A**：勾选安装时 OAuth，**取消 Setup URL**，回调合并至 `/api/auth/callback/github` |
| **Q-B** | MySQL 托管 | **TiDB Serverless**（MySQL 兼容，免费层） |
| **Q-C** | Installation 模型 | **完整 Installation 表** |
| **Q-D** | Bot Commit 身份 | 接受 GitHub App 默认 bot（`translithub[bot]`），commit message 含 `[translithub]` 防循环 |
| **Q-E** | Auth Provider | 复用 `@auth/core/providers/github` + GitHub App 凭据（id: `"github"`） |
| **Q-F** | 文档形态 | MVP 精简版（本文档） |

---

## 1. 文档概述

### 1.1 目的

为 TranslitHub **多租户 SaaS MVP** 提供可落地的技术方案，供开发团队直接实施。产品配合 **GitHub App**，为开源公开仓库提供 README 多语言 AI 自动翻译与增量同步。

### 1.2 MVP 交付模式

| 维度 | 决策 |
|------|------|
| 产品形态 | 多租户 SaaS（translithub.com 单实例） |
| 运行时 | Vercel Serverless + Next.js 15 App Router |
| 数据库 | **TiDB Serverless** + Prisma 6（MySQL 协议） |
| 任务队列 | Inngest 3.x |
| 认证 | Auth.js v5 + `@auth/core/providers/github`（GitHub App Client ID/Secret） |
| LLM | OpenRouter（Free 自带 Key；Pro 平台代付） |
| 通知 | Resend + Dashboard |

### 1.3 范围

**范围内**：F-01 ~ F-16（F-15 调整为邮件 + Dashboard）；多租户隔离；单一 GitHub App；显式后缀 README；Hash 增量翻译；Admin Pro 切换；首次翻译引导；错误重试；20 天缓存 TTL。

**范围外**：docs/ 子目录、私有仓库、PR 模式、TMS 审校、MDX、自托管、多 Git 平台、Stripe 支付、GitHub Checks/Status 通知。

### 1.4 核心术语

| 术语 | 定义 |
|------|------|
| 租户 | MVP 中 Tenant 与 User 1:1，行级 `userId` 隔离 |
| Installation | GitHub App 在某账户/组织下的安装实例 |
| Installation Token | 安装级 API 令牌，约 1 小时有效，2026 起为 opaque string（~520 字符） |
| 基准语言 | 源语言，文件 `README.{baseline}.md` |
| 翻译块 | 按 heading（depth≤2）分割的可 hash Markdown 单元 |
| Sync Job | 单次翻译同步任务 |

---

## 2. SaaS 架构

### 2.1 多租户模型

共享数据库、共享 Schema、行级 `userId` 隔离：

```
translithub.com
  ├── Tenant A (User) ──┐
  ├── Tenant B (User) ──┼── userId 行级隔离
  └── Tenant C (User) ──┘
              │
      TiDB Serverless + Prisma
```

| 设计点 | MVP 说明 |
|--------|----------|
| 租户标识 | `User.id` (cuid)，`User.githubId` unique |
| 隔离键 | 所有业务查询带 `userId` |
| v2 扩展 | Organization 作为 Tenant |

### 2.2 实体关系

```
User 1──N Installation 1──N Repository
User 1──N Repository（冗余 userId 便于查询隔离）
Repository 1──N TranslationBlock / SyncJob
```

| 绑定策略 | 说明 |
|----------|------|
| 主路径 | `installation` webhook 中 `sender.id` 匹配已登录 `User.githubId` |
| 辅助 | 安装 URL 的 `state` 携带 session userId（CSRF 加密） |
| 安全 | **禁止**仅依赖 URL 中 `installation_id`（可被伪造），须 webhook/API 二次校验 |

### 2.3 Onboarding 流程（方案 A）

```
Landing → signIn("github")          [独立登录，可选]
    → Dashboard
    → 「连接仓库」→ App 安装页（?state=encryptedUserId）
    → 用户选公开仓库 Install
    → GitHub 自动触发安装时 OAuth
    → 重定向 /api/auth/callback/github?code=...   [无 Setup URL]
    → Session 建立/刷新 + webhook installation 异步绑定
    → Dashboard 显示 pending_confirm 仓库
    → 「开始首次翻译」→ /repos/:id/confirm
    → POST /api/repos/:id/sync { fullSync: true }
```

> **关键约束**（[GitHub 官方文档](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app)）：勾选「Request user authorization (OAuth) during installation」后，**Setup URL 不可用**，用户安装后重定向至 **Callback URL**，而非 `/repos/connect/callback`。

### 2.4 订阅与配额

| Plan | 仓库上限 | OpenRouter Key | 开通方式 |
|------|----------|----------------|----------|
| free | ≤ 5 公开仓库 | 用户自带（AES 加密） | 默认 |
| pro | MVP 暂不限制 | `PLATFORM_OPENROUTER_API_KEY` | Admin 手动 |

Enforcement：`canAddRepository()`、Webhook 超限新库 → `status=suspended`、Dashboard 升级提示。

### 2.5 租户隔离规则

| 层级 | 规则 |
|------|------|
| REST API | `auth()` → `session.user.id` → 所有 query 带 `userId` |
| Inngest | `event.data.userId` 必填，加载 repo 二次校验 |
| Admin | 仅 `role === admin` |
| 日志 | 禁止记录其他租户 Key / README 正文 |

```typescript
export async function getRepositoryForUser(repoId: string, userId: string) {
  const repo = await prisma.repository.findFirst({ where: { id: repoId, userId } })
  if (!repo) throw new NotFoundError("Repository not found")
  return repo
}
```

---

## 3. 系统架构

### 3.1 总体架构

```
┌─────────────────────────────────────────────────────────────┐
│                    translithub.com                           │
│  Dashboard (RSC) │ Auth.js (github) │ API Routes            │
│                  │ /callback/github  │ webhooks / repos / inngest │
└──────────────────────────┬──────────────────────────────────┘
                           │
     ┌─────────────────────┼─────────────────────┐
     ▼                     ▼                     ▼
 TiDB Serverless      Inngest              OpenRouter / Resend
     │                     │
     │              sync-translation
     │                     │
     └─────────── GitHub App Installation Token
                           │
                    GitHub.com (Webhook + GraphQL Commit)
```

### 3.2 技术栈

| 层级 | 选型 | 版本 |
|------|------|------|
| 框架 | Next.js App Router | 15+ |
| 语言 | TypeScript | 5.x |
| 认证 | Auth.js (NextAuth) v5 | 5.x |
| ORM | Prisma | 6.x |
| 数据库 | TiDB Serverless | MySQL 8.0 兼容 |
| 任务队列 | Inngest | 3.x |
| GitHub | @octokit/rest, auth-app, webhooks | latest |
| Markdown | remark, unified, mdast-util-split-by-heading | 15.x |
| 语言检测 | franc-min | 6.x |
| LLM | OpenRouter API | v1 |
| 邮件 | Resend | 4.x |
| 部署 | Vercel | — |

### 3.3 目录结构

```
translithub/
├── prisma/schema.prisma
├── docker/mysql/docker-compose.yml     # 本地开发
├── src/
│   ├── app/
│   │   ├── (marketing)/page.tsx
│   │   ├── (dashboard)/repos/...
│   │   └── api/
│   │       ├── auth/[...nextauth]/
│   │       ├── webhooks/github/
│   │       ├── inngest/
│   │       ├── repos/  user/  admin/
│   ├── lib/
│   │   ├── auth.ts
│   │   ├── tenant.ts
│   │   ├── github/     # app.ts, webhooks.ts, commit.ts, install-url.ts
│   │   ├── translation/ # parser, hasher, translator, navbar, config
│   │   ├── cache.ts  crypto.ts  email.ts  db.ts
│   │   └── inngest/client.ts + functions/
│   └── components/
└── .env.example
```

配置文件：`.translithub.yml` 为主，兼容 `.global_github.yml`。

---

## 4. GitHub 集成

### 4.1 单一 GitHub App 能力矩阵

| 能力 | 凭据 | 用途 |
|------|------|------|
| 用户登录 | `GITHUB_APP_CLIENT_ID` + `GITHUB_APP_CLIENT_SECRET` | Auth.js GitHub Provider |
| 仓库读写 | `GITHUB_APP_ID` + `GITHUB_APP_PRIVATE_KEY` | Installation Access Token |
| Webhook | `GITHUB_WEBHOOK_SECRET` | HMAC 验签 |

### 4.2 App 注册配置

| 配置项 | 值 |
|--------|-----|
| App 名称 | TranslitHub |
| Homepage URL | https://translithub.com |
| **Callback URL** | https://translithub.com/api/auth/callback/github |
| **Setup URL** | **留空**（方案 A：安装时 OAuth 与 Setup URL 互斥） |
| Webhook URL | https://translithub.com/api/webhooks/github |
| 安装时 OAuth | **勾选** Request user authorization (OAuth) during installation |

#### Repository permissions

| 权限 | 级别 | 用途 |
|------|------|------|
| Contents | Read & write | 读写 README |
| Metadata | Read-only | 仓库元数据 |

#### 订阅事件

`installation` · `installation_repositories` · `push`

MVP **不订阅** checks/status（Q2）。

### 4.3 认证实现

#### 4.3.1 Auth.js GitHub Provider

使用 GitHub App 的 Client ID/Secret，复用内置 Provider：

```typescript
// src/lib/auth.ts — 使用 GitHub App Client ID/Secret
NextAuth({
  providers: [GitHub({ clientId: GITHUB_APP_CLIENT_ID, clientSecret: GITHUB_APP_CLIENT_SECRET })],
  callbacks: { signIn: upsertUser, jwt: attachGithubId, session: exposeUserId },
})
// signIn("github") → /api/auth/callback/github
```

环境变量（Auth.js 亦支持 `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` 自动推断）：

```env
AUTH_SECRET=<random-32-bytes>
GITHUB_APP_CLIENT_ID=
GITHUB_APP_CLIENT_SECRET=
AUTH_URL=https://translithub.com
```

#### 4.3.2 安装 URL

```typescript
// src/lib/github/install-url.ts
export function buildInstallUrl(state: string): string {
  return `https://github.com/apps/translithub/installations/new?${new URLSearchParams({ state })}`
}
```

`state` 为加密后的 `userId`（防 CSRF）。安装完成后 GitHub 重定向至 Callback URL 并携带 `code`；Installation 绑定由 webhook + OAuth 用户身份完成。

#### 4.3.3 Installation Token

```typescript
// Octokit + createAppAuth({ appId, privateKey, installationId })
// auth({ type: "installation" }) → token（opaque，~520 字符，内存缓存 50min）
```

| 要点 | 说明 |
|------|------|
| 有效期 | ~1 小时 |
| 缓存 | 内存 TTL 50 分钟 |
| 2026 格式 | token 为 opaque string（~520 字符），禁止长度/regex 校验；DB 不持久化 token |

### 4.4 Webhook 处理

```typescript
// POST /api/webhooks/github
// 验签 → 幂等(delivery_id) → enqueue Inngest → 202 Accepted
```

| 事件 | 处理 |
|------|------|
| `installation` / `installation_repositories` | 同步 Installation + Repository，校验配额 |
| `push` | 过滤后创建 sync job |

Push 过滤（方案 D）：

```typescript
function shouldProcessPush(payload: PushEvent): boolean {
  const commit = payload.head_commit
  if (!commit) return false
  // createCommitOnBranch 不支持自定义 author，依赖 message tag 防循环
  if (commit.message?.includes("[translithub]")) return false
  const files = [...(commit.added ?? []), ...(commit.modified ?? []), ...(commit.removed ?? [])]
  return files.some((f) => /^README(\.[a-z]{2}(-[A-Z]{2})?)?\.md$/.test(f))
}
```

幂等：`webhook_deliveries.delivery_id` unique；`sync_jobs(repository_id, branch, commit_sha)` unique。

### 4.5 Bot Commit

使用 GraphQL `createCommitOnBranch`（自动 GPG 签名）：

```graphql
mutation CreateCommit($input: CreateCommitOnBranchInput!) {
  createCommitOnBranch(input: $input) {
    commit { oid url }
  }
}
```

| 字段 | 值 |
|------|-----|
| Author | **GitHub App 自动**（如 `translithub[bot]`，不可自定义） |
| Message | `docs(i18n): sync README translations [translithub]` |

冲突：`expectedHeadOid` 不匹配 → 重新拉取基准 → 重算 hash → 最多重试 2 次 → failed + 通知。

> `createCommitOnBranch` 要求目标分支已存在；不会自动创建分支。

---

## 5. 文件命名与基准语言

### 5.1 显式后缀（Q3）

| 类型 | 模式 | 示例 |
|------|------|------|
| 基准 | `README.{baseline}.md` | `README.zh-CN.md` |
| 目标 | `README.{target}.md` | `README.en.md` |
| 配置 | `.translithub.yml` | 仓库根目录 |

### 5.2 首次接入检测

1. 扫描 `README.{lang}.md`（8 预设语言）
2. 唯一匹配 → 候选基准；多个 → Dashboard 用户选择
3. 仅 `README.md` 存在 → franc-min 检测 → 首次全量复制为 `README.{detected}.md`（不删原文件）
4. `README.md` 与带后缀文件不一致 → 以带后缀为准，Dashboard 警告

### 5.3 预设 8 语言

`en` · `zh-CN` · `zh-TW` · `ja` · `ko` · `es` · `de` · `pt`

目标语言 = 预设 − { baseline }

---

## 6. 翻译引擎

### 6.1 流水线

```
基准 README.{baseline}.md
  → remark-parse → 保护 code/url/badge
  → split-by-heading (depth≤2) → block hash (SHA-256)
  → 对比 DB 缓存（hash 命中且未过期则跳过）
  → OpenRouter 翻译变更/过期块
  → 合并/删除块 → 注入导航栏 → remark-stringify
  → createCommitOnBranch → 更新 TranslationBlock（expiresAt = now + 20d）
```

### 6.2 保护区域

不翻译：fenced code · inlineCode · link/image URL · badge · HTML 属性

### 6.3 OpenRouter

```typescript
// POST https://openrouter.ai/api/v1/chat/completions
{ "model": "openai/gpt-4o-mini", "temperature": 0.3 }
```

| 参数 | 值 |
|------|-----|
| 超时 | 60s/块 |
| 块级重试 | 3 次，1s→2s→4s |
| 可重试 | 429, 5xx, 网络超时 |
| 不可重试 | 4xx（认证失败、配额用尽） |

Key 解析：Pro → `PLATFORM_OPENROUTER_API_KEY`；Free → 解密用户 Key。

### 6.4 语言导航栏

```markdown
<!-- translithub:lang-nav-start -->
**Read in other languages:** [English](README.en.md) | ...
<!-- translithub:lang-nav-end -->
```

`.translithub.yml` 可 `navbar.enabled: false`。

### 6.5 并行与限流

| 参数 | 默认 |
|------|------|
| blockConcurrency | 5 |
| langSequential | true |
| maxBlocksPerJob | 200 |

### 6.6 缓存失效

| 策略 | 配置 |
|------|------|
| 默认 TTL | 20 天（`TranslationBlock.expiresAt`） |
| 强制刷新 | `POST /sync { fullSync: true }` |
| 清理 | Inngest cron `0 0 * * *` 删除过期块 |

---

## 7. 配置文件

### 7.1 `.translithub.yml`

```yaml
baseline_language: zh-CN
target_languages: [en, ja]
openrouter_model: openai/gpt-4o-mini
split_depth: 2
exclude_branches: [gh-pages]
navbar:
  enabled: true
commit:
  message: "docs(i18n): update translations [translithub]"
```

优先级：`.translithub.yml`（或 `.global_github.yml`）> Dashboard > 系统默认

---

## 8. 数据模型

### 8.1 Prisma Schema

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}

enum UserPlan { free pro }
enum UserRole { user admin }
enum RepositoryStatus { pending_confirm active syncing error suspended }
enum SyncJobStatus { pending running success failed }
enum AccountType { User Organization }

model User {
  id                        String   @id @default(cuid())
  githubId                  Int      @unique
  githubLogin               String
  email                     String?
  avatarUrl                 String?
  plan                      UserPlan @default(free)
  role                      UserRole @default(user)
  openrouterApiKeyEncrypted String?  @db.LongText
  openrouterModel           String   @default("openai/gpt-4o-mini")
  notifyEmail               Boolean  @default(true)
  createdAt                 DateTime @default(now())
  updatedAt                 DateTime @updatedAt

  installations  Installation[]
  repositories   Repository[]

  @@map("users")
}

model Installation {
  id                   String      @id @default(cuid())
  githubInstallationId Int         @unique
  userId               String
  accountType          AccountType
  accountLogin         String
  accountId            Int
  createdAt            DateTime    @default(now())
  updatedAt            DateTime    @updatedAt

  user         User          @relation(fields: [userId], references: [id], onDelete: Cascade)
  repositories Repository[]

  @@index([userId])
  @@map("installations")
}

model Repository {
  id               String           @id @default(cuid())
  userId           String
  installationId   String
  githubRepoId     Int
  fullName         String
  githubInstallationId Int
  baselineLanguage String?
  baselineFilePath String           @default("README.zh-CN.md")
  targetLanguages  Json
  openrouterModel  String?
  configYaml       String?          @db.LongText
  status           RepositoryStatus @default(pending_confirm)
  confirmedAt      DateTime?
  lastSyncedAt     DateTime?
  createdAt        DateTime         @default(now())
  updatedAt        DateTime         @updatedAt

  user              User               @relation(fields: [userId], references: [id])
  installation      Installation       @relation(fields: [installationId], references: [id])
  translationBlocks TranslationBlock[]
  syncJobs          SyncJob[]

  @@unique([githubRepoId, githubInstallationId])
  @@index([userId])
  @@index([status])
  @@map("repositories")
}

model TranslationBlock {
  id                String   @id @default(cuid())
  repositoryId      String
  branch            String
  blockId           String
  sourceHash        String
  targetLang        String
  translatedContent String   @db.LongText
  expiresAt         DateTime
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  repository Repository @relation(fields: [repositoryId], references: [id], onDelete: Cascade)

  @@unique([repositoryId, branch, blockId, targetLang])
  @@index([repositoryId, branch])
  @@index([expiresAt])
  @@map("translation_blocks")
}

model SyncJob {
  id               String        @id @default(cuid())
  repositoryId     String
  branch           String
  commitSha        String
  triggerEvent     String
  status           SyncJobStatus @default(pending)
  blocksTranslated Int           @default(0)
  blocksSkipped    Int           @default(0)
  blocksFailed     Int           @default(0)
  errorMessage     String?       @db.LongText
  startedAt        DateTime?
  completedAt      DateTime?
  createdAt        DateTime      @default(now())

  repository Repository @relation(fields: [repositoryId], references: [id], onDelete: Cascade)

  @@unique([repositoryId, branch, commitSha])
  @@index([repositoryId, status])
  @@map("sync_jobs")
}

model WebhookDelivery {
  id         String   @id @default(cuid())
  deliveryId String   @unique
  event      String
  processed  Boolean  @default(true)
  createdAt  DateTime @default(now())

  @@map("webhook_deliveries")
}
```

### 8.2 TiDB Serverless 适配

| 主题 | 方案 |
|------|------|
| 协议 | MySQL 兼容，Prisma `provider = mysql` |
| 连接串 | `mysql://{prefix}.{user}:{password}@{host}:4000/{db}?sslaccept=strict&connection_limit=1` |
| 用户名 | TiDB 要求带 **实例前缀** 的用户名（控制台生成） |
| TLS | 必须启用；Vercel 部署时在 TiDB 控制台配置 IP 白名单（或使用 0.0.0.0/0 开发） |
| Charset | utf8mb4 |
| 长文本 | `@db.LongText` |
| Serverless | `connection_limit=1`；PrismaClient 单例，函数内不 `$disconnect()` |
| 本地开发 | Docker MySQL 8.0 或 TiDB 本地分支 |

### 8.3 配额

```typescript
const FREE_REPO_LIMIT = 5

export async function canAddRepository(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (user?.plan === "pro") return true
  const count = await prisma.repository.count({
    where: { userId, status: { not: "suspended" } },
  })
  return count < FREE_REPO_LIMIT
}
```

---

## 9. API

> 除 Webhook/Inngest 外，所有 `/api/repos/*` 与 `/api/user/*` 必须校验 `session.user.id`。

| Method | Path | 认证 | 描述 |
|--------|------|------|------|
| POST | `/api/webhooks/github` | Webhook Secret | GitHub 事件 |
| POST | `/api/inngest` | Inngest Signing Key | Inngest Serve |
| GET | `/api/repos` | Session | 仓库列表 |
| GET | `/api/repos/:id` | Session | 仓库详情 |
| POST | `/api/repos/:id/confirm` | Session | 首次确认 + 触发全量 sync |
| POST | `/api/repos/:id/sync` | Session | 手动同步（支持 `fullSync`） |
| POST | `/api/repos/:id/retry` | Session | 重试失败任务 |
| PATCH | `/api/repos/:id/settings` | Session | 更新配置 |
| GET | `/api/repos/:id/jobs` | Session | 同步历史 |
| POST | `/api/user/api-key` | Session | 设置 OpenRouter Key |
| PATCH | `/api/user/settings` | Session | 通知/模型 |
| GET | `/api/admin/users` | Admin | 用户列表 |
| PATCH | `/api/admin/users/:id/plan` | Admin | Pro 切换 |

### 9.1 POST `/api/repos/:id/sync`

```json
{ "fullSync": true }
```

| 场景 | fullSync | 行为 |
|------|----------|------|
| 首次翻译 | `true` | 忽略缓存，全量翻译 |
| 立即同步 | `false` | Hash 增量 + 过期块 |
| 强制刷新 | `true` | 全部重译 |

### 9.2 错误码

| HTTP | code | 说明 |
|------|------|------|
| 401 | UNAUTHORIZED | 未登录 |
| 403 | TENANT_MISMATCH | 仓库不属于当前用户 |
| 403 | QUOTA_EXCEEDED | Free 超过 5 仓库 |
| 404 | NOT_FOUND | 资源不存在 |
| 409 | DUPLICATE_JOB | 同 commit 已在处理 |

---

## 10. Inngest

### 10.1 Functions

| Function | 触发 | 职责 |
|----------|------|------|
| `handle-installation` | `github/installation` | 同步 Installation/Repository，校验配额 |
| `handle-push` | `github/push` | 过滤 push → 创建 sync job |
| `sync-translation` | `translation/sync` | 核心翻译流水线 |
| `cache-cleanup` | cron `0 0 * * *` | 清理过期 TranslationBlock |
| `send-error-email` | `notification/error` | 失败邮件 |

### 10.2 sync-translation 步骤

```
load-repo → load-config → fetch-baseline → parse-blocks
  → translate-{lang} (每语言一步) → generate-files → commit → finalize
```

配置：

```typescript
inngest.createFunction({
  id: "sync-translation",
  retries: 3,                    // 指数退避 5s → 25s → 125s
  onFailure: [{ function: sendErrorEmail }],
  concurrency: { limit: 5, key: "event.data.repositoryId" },
}, { event: "translation/sync" }, ...)
```

`event.data.userId` 必填；同仓库 `concurrency.key = repositoryId` 串行防 commit 冲突。

### 10.3 重试分层

| 层级 | 配置 | 说明 |
|------|------|------|
| Inngest 任务级 | 3 次，5s→25s→125s | 整 job 失败 |
| OpenRouter 块级 | 3 次，1s→2s→4s | Step 内瞬时错误 |
| 不可重试 | 4xx | 立即 failed + 通知 |

---

## 11. 错误通知（Q2）

MVP：**邮件 + Dashboard**，不申请 `checks:write` / `statuses:write`。

| 渠道 | 触发 | 内容 |
|------|------|------|
| Resend | sync job failed 且重试耗尽 | 仓库名、分支、错误摘要、Dashboard 链接 |
| Dashboard | 实时 | status badge + sync jobs 表 + 重试按钮 |

邮件 idempotencyKey：`sync-error/{job_id}`

---

## 12. Dashboard

### 12.1 路由

| 路由 | 功能 |
|------|------|
| `/` | Landing + GitHub 登录 |
| `/repos` | 仓库列表 |
| `/repos/connect` | 跳转 App 安装页 |
| `/repos/:id` | 详情、历史 |
| `/repos/:id/confirm` | 首次确认 |
| `/settings` | API Key、模型、通知 |
| `/admin/users` | Admin Pro 切换 |

> v1.5 移除 `/repos/connect/callback`（Setup URL 不可用）。

### 12.2 首次翻译引导

| 状态 | 按钮 | 动作 |
|------|------|------|
| pending_confirm | Start First Translation | → `/confirm` → `fullSync: true` |
| active | Sync Now | `POST /sync { fullSync: false }` |
| active | Force Refresh | `POST /sync { fullSync: true }` |

UI：next-intl 中英文；OpenRouter Key 掩码显示。

---

## 13. 安全

### 13.1 密钥存储

| 密钥 | 存储 |
|------|------|
| GITHUB_APP_PRIVATE_KEY / WEBHOOK_SECRET / CLIENT_SECRET | Vercel Env |
| 用户 OpenRouter Key | DB AES-256-GCM + ENCRYPTION_KEY |
| PLATFORM_OPENROUTER_API_KEY | Vercel Env |
| DATABASE_URL | Vercel Env（TiDB TLS） |

### 13.2 访问控制

Webhook HMAC 验签 · Inngest signing key · Admin 双重 role 校验 · 跨租户返回 404/403 不泄露存在性。

### 13.3 日志

可记录：jobId、blockId、HTTP 状态。禁止：完整 API Key、README 正文。

---

## 14. 部署

### 14.1 环境变量

```env
# App
AUTH_URL=https://translithub.com
AUTH_SECRET=

# GitHub App（登录 + API 单一 App）
GITHUB_APP_CLIENT_ID=
GITHUB_APP_CLIENT_SECRET=
GITHUB_APP_ID=
GITHUB_APP_PRIVATE_KEY=
GITHUB_WEBHOOK_SECRET=

# Database — TiDB Serverless
DATABASE_URL=mysql://{prefix}.{user}:{pass}@{host}:4000/translithub?sslaccept=strict&connection_limit=1

# Inngest
INNGEST_EVENT_KEY=
INNGEST_SIGNING_KEY=

# OpenRouter / Encryption / Email / Admin
PLATFORM_OPENROUTER_API_KEY=
ENCRYPTION_KEY=
RESEND_API_KEY=
EMAIL_FROM=TranslitHub <noreply@translithub.com>
ADMIN_GITHUB_IDS=123456,789012
```

### 14.2 部署步骤

1. TiDB Cloud 创建 Starter 实例，获取连接串，配置 Vercel IP 白名单
2. Vercel 导入仓库，填入环境变量
3. `npx prisma migrate deploy`
4. 注册 GitHub App（§4.2），**不设 Setup URL**
5. Inngest App → Serve URL `https://translithub.com/api/inngest`
6. Resend 验证 translithub.com DNS
7. DNS → Vercel

### 14.3 本地开发

```bash
pnpm install
docker compose -f docker/mysql/docker-compose.yml up -d
export DATABASE_URL=mysql://root:root@127.0.0.1:3306/translithub
npx prisma migrate dev
npx inngest-cli dev
pnpm dev
# Webhook: ngrok http 3000 → 临时改 App Webhook URL
```

---

## 15. 里程碑

| 阶段 | 周期 | 交付物 |
|------|------|--------|
| M1 核心引擎 | 2 周 | remark 分块、OpenRouter、Hash 缓存 |
| M2 GitHub 集成 | 1.5 周 | Webhook、Installation Token、Bot Commit |
| M3 认证与安装 | 2 周 | Auth.js GitHub Provider、Installation 表、安装时 OAuth 流程 |
| M4 平台完善 | 1 周 | Dashboard、导航栏、yml、Admin Pro、邮件 |
| M5 可靠性 | — | 重试策略、20 天缓存、cache-cleanup |

---

## 16. 验收标准

### 16.1 功能

- [ ] `signIn("github")` 登录，Callback `/api/auth/callback/github`
- [ ] 安装 App（无 Setup URL），webhook 绑定 Installation → User
- [ ] 租户隔离：用户 A 无法访问用户 B 的 repo
- [ ] 首次翻译：`/confirm` + `fullSync: true`
- [ ] 基准文件 `README.{baseline}.md`；增量 hash 缓存
- [ ] Bot commit 由 `translithub[bot]` 提交，message 含 `[translithub]`
- [ ] Bot commit 不触发循环翻译
- [ ] 失败邮件 + Dashboard 重试；Inngest 3 次指数退避
- [ ] 20 天缓存 TTL + 每日 cleanup
- [ ] Free ≤5 仓库；Admin 可切 Pro

### 16.2 质量 / 安全 / 性能

- [ ] 代码块/URL/Badge 不被破坏；Markdown 结构保持
- [ ] Webhook 错误签名 401；日志无明文 Key
- [ ] Webhook 响应 < 3s（202）；100 段落 ×7 语言 < 5 min

---

## 17. 风险

| 风险 | 缓解 |
|------|------|
| LLM 质量不稳定 | 保护 code/URL；默认 mini 模型 |
| Bot commit 冲突 | expectedHeadOid + 重试 2 次 |
| 翻译循环 | message tag `[translithub]` 过滤 |
| Installation Token 2026 格式 | 当 opaque string，不存 DB |
| Serverless DB 连接耗尽 | `connection_limit=1`；Webhook 仅 enqueue |
| TiDB 功能差异 | MVP 仅用标准 MySQL 特性；迁移前 smoke test |
| 安装时 OAuth 无 Setup URL | webhook + sender.id 绑定 Installation |
| zh-CN/zh-TW 混淆 | 用户 confirm 页选择 |

---

## 18. 附录

### 18.1 预设语言与文件名

| 代码 | 语言 | 文件名 |
|------|------|--------|
| en | English | README.en.md |
| zh-CN | 简体中文 | README.zh-CN.md |
| zh-TW | 繁體中文 | README.zh-TW.md |
| ja | 日本語 | README.ja.md |
| ko | 한국어 | README.ko.md |
| es | Español | README.es.md |
| de | Deutsch | README.de.md |
| pt | Português | README.pt.md |

### 18.2 关键依赖

```json
{
  "next": "^15.0.0",
  "next-auth": "^5.0.0",
  "@prisma/client": "^6.0.0",
  "inngest": "^3.0.0",
  "@octokit/rest": "^21.0.0",
  "@octokit/auth-app": "^8.0.0",
  "@octokit/webhooks": "^13.0.0",
  "remark": "^15.0.0",
  "franc-min": "^6.2.0",
  "resend": "^4.0.0"
}
```

### 18.3 参考文档

1. [GitHub Apps](https://docs.github.com/en/apps)
2. [GitHub App User Authorization](https://docs.github.com/en/apps/using-github-apps/authorizing-github-apps)
3. [Registering a GitHub App](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/registering-a-github-app)
4. [createCommitOnBranch](https://docs.github.com/en/graphql/reference/mutations#createcommitonbranch)
5. [Installation Token Format Change 2026](https://github.blog/changelog/2026-04-24-notice-about-upcoming-new-format-for-github-app-installation-tokens/)
6. [Auth.js GitHub Provider](https://authjs.dev/getting-started/providers/github)
7. [TiDB Cloud Serverless Connection](https://docs.pingcap.com/tidbcloud/connect-via-standard-connection-serverless)
8. [Prisma MySQL](https://www.prisma.io/docs/orm/overview/databases/mysql)
9. [Inngest Next.js](https://www.inngest.com/docs/sdk/quick-start/nextjs)
10. [OpenRouter API](https://openrouter.ai/docs/api/reference/overview)

### 18.4 F-01 ~ F-16 映射

| ID | 需求 | 章节 |
|----|------|------|
| F-01 | GitHub 登录 | §4.3 |
| F-02 | App 安装 | §4.2, §4.3.2 |
| F-03 | 5 仓库配额 | §2.4, §8.3 |
| F-04 | 基准语言检测 | §5 |
| F-05 | 首次全量 | §9, §12 |
| F-06 | 增量 Hash | §6 |
| F-07 | 8 语言 | §5.3, §18.1 |
| F-08 | 后缀文件 | §5 |
| F-09 | 导航栏 | §6.4 |
| F-10 | Webhook push | §4.4 |
| F-11 | 直接 Commit | §4.5 |
| F-12 | OpenRouter | §6.3 |
| F-13 | 双 Key 模式 | §6.3 |
| F-14 | yml 配置 | §7 |
| F-15 | 错误通知 | §11 |
| F-16 | Dashboard | §12 |

### 18.5 v1.5 变更摘要（相对 v1.4）

| 变更项 | v1.4 | v1.5 |
|--------|------|------|
| GitHub 安装回调 | Setup URL `/repos/connect/callback` | **取消 Setup URL**，合并至 `/api/auth/callback/github` |
| Auth Provider | 自定义 `githubAppProvider` | **`@auth/core/providers/github`** |
| 数据库托管 | PlanetScale/Railway/RDS | **TiDB Serverless** |
| Installation 表 | 无（仅 installationId 字段） | **完整 Installation 模型** |
| Bot 身份 | 自定义 `bot@translithub.com` | **GitHub App bot** + message tag |
| 文档篇幅 | ~1695 行 | **~800 行 MVP 精简** |

---

*本文档基于 [REQUIREMENTS.md](./REQUIREMENTS.md) v1.0 及 2026-05-23 人工确认决策（Q-A ~ Q-F）生成。*
