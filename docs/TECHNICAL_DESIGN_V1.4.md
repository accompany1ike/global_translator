# TranslitHub 技术实现方案

| 属性 | 值 |
|------|-----|
| 项目名称 | TranslitHub（原 global_github / global_translator） |
| 文档版本 | **v1.4** |
| 产品模式 | **多租户 SaaS + GitHub App**（统一认证与授权） |
| 创建日期 | 2026-05-23 |
| 最后更新 | 2026-05-23 |
| 状态 | 已确认 |
| 生产域名 | **translithub.com** |
| 关联需求 | [REQUIREMENTS.md](./REQUIREMENTS.md) |
| 对比文档 | [TECHNICAL_IMPLEMENTATION.md](./TECHNICAL_IMPLEMENTATION.md)（v1.3） |
| 文档类型 | 技术实现方案（TDD） |

---

## 修订记录

| 版本 | 日期 | 说明 |
|------|------|------|
| v1.0 | 2026-05-23 | 初版，基于需求文档 v1.0 及人工确认决策 |
| v1.1 | 2026-05-23 | 数据库选型调整为 **MySQL 8.0+** |
| v1.2 | 2026-05-23 | 明确 SaaS 多租户架构、租户隔离、订阅配额模型 |
| v1.3 | 2026-05-23 | **单一 GitHub App 认证**：登录与仓库授权统一通过 GitHub App User Authorization |
| v1.4 | 2026-05-23 | 补充首次翻译触发流程、错误重试策略、缓存失效策略；精简文档冗余 |

### 已确认决策

| 编号 | 决策项 | 确认结果 |
|------|--------|----------|
| Q1 | 部署环境 | **Vercel + MySQL + Inngest** |
| Q2 | 错误通知 | **MVP 仅邮件 + Dashboard**（不新增 GitHub 原生通知权限） |
| Q3 | 基准文件命名 | **显式后缀**：`README.{baseline_lang}.md` |
| Q4 | ORM | **Prisma**（provider = mysql） |
| Q5 | Pro 层预留 | **数据模型 + 管理员手动切换 Pro** |
| Q6 | 域名 | **translithub.com** |

---

## 1. 文档概述

### 1.1 目的

本文档为 TranslitHub **多租户 SaaS + GitHub App MVP** 提供可落地的技术实现方案。用户通过 **单一 GitHub App** 完成身份认证与仓库授权，平台托管翻译流水线。

### 1.2 交付模式

| 维度 | MVP 决策 |
|------|----------|
| 产品形态 | 多租户 SaaS + GitHub App |
| 部署 | Vercel + MySQL 8.0+ + Inngest |
| 认证 | GitHub App User Authorization + `githubAppProvider` |
| 通知 | Resend + Dashboard（Q2） |
| 域名 | translithub.com |

### 1.3 范围

**范围内**：F-01 ~ F-16、租户隔离、显式后缀 README、Admin Pro 切换、首次翻译引导、错误重试、缓存失效。

**范围外**：私有库、PR 模式、Stripe 支付（MVP）、GitHub Checks 通知。

### 1.4 术语

| 术语 | 定义 |
|------|------|
| 租户 | MVP 中与 User 1:1 |
| Installation Token | App 安装级令牌，约 1 小时有效 |
| targetLanguages | Prisma **Json** 字段（MVP 可接受，后续可拆分为关联表） |
| 翻译块 | 按 heading 分割的可 hash/翻译 Markdown 单元 |
| Sync Job | 单次翻译同步任务 |

---

## 2. SaaS 产品架构

### 2.1 多租户模型

共享 Schema + 行级 `userId` 隔离。

```
┌─────────────────────────────────────────────────────────────┐
│                    translithub.com（SaaS 实例）               │
├─────────────────────────────────────────────────────────────┤
│  User A          User B          User C                      │
│  ├── Installation ├── Installation ├── Installation          │
│  └── Repository   └── Repository   └── Repository           │
└─────────────────────────────────────────────────────────────┘
                              │
                    MySQL（共享 Schema，userId 隔离）
```

### 2.2 实体关系

| 关系 | 说明 |
|------|------|
| User 1:1 githubId | 每个 GitHub 用户对应一个平台用户 |
| User 1:N Installation | 用户可安装 App 到多个账户/组织 |
| User 1:N Repository | 仓库带 `userId` 实现租户隔离 |
| Installation 1:N Repository | 仓库归属具体安装实例 |

### 2.3 Onboarding 与单一认证

```
signIn("github-app") → Dashboard → 同一 App 安装 URL → 绑定 Installation
```

用户认证一次；安装仓库不引入第二 OAuth 客户端。

### 2.4 订阅与配额

| 层级 | 配额 | 说明 |
|------|------|------|
| Free | ≤ 5 仓库 | 用户自带 OpenRouter Key |
| Pro | 平台控制 | 由 Admin 手动切换（Q5） |

### 2.5 租户隔离

所有涉及仓库资源的 API 与后台任务必须校验 `repository.userId === session.user.id`：

```typescript
// src/lib/tenant.ts
export async function assertRepoOwnership(repoId: string, userId: string) {
  const repo = await prisma.repository.findFirst({
    where: { id: repoId, userId },
    select: { id: true },
  })

  if (!repo) {
    throw new ForbiddenError("TENANT_MISMATCH", "Repository not found or access denied")
  }

  return repo
}
```

### 2.6 平台 vs 租户职责

| 平台 | 租户 |
|------|------|
| 托管翻译流水线 | 维护基准 README |
| GitHub App 注册与 Webhook | 配置 `.translithub.yml`（可选） |
| OpenRouter 调用（Pro 代付） | 提供 OpenRouter Key（Free） |
| 错误通知（邮件 + Dashboard） | 安装 App 并授权仓库 |

### 2.7 非功能需求

- Webhook 响应 < 3 秒
- 100% API 覆盖 `userId` 校验

---

## 3. 系统架构

### 3.1 整体架构

```
Vercel (translithub.com)
  ├── Dashboard（Next.js App Router）
  ├── NextAuth（githubAppProvider）
  └── API Routes
        ├── MySQL 8.0+ + Prisma
        ├── Inngest（异步任务）
        ├── OpenRouter（LLM 翻译）
        ├── Resend（邮件通知）
        └── GitHub App Installation Token → GitHub API
```

### 3.2 技术栈

| 组件 | 选型 |
|------|------|
| 前端/后端 | Next.js 15 |
| 认证 | Auth.js v5 + GitHub App Provider |
| ORM | Prisma（provider = mysql） |
| 数据库 | MySQL 8.0+ |
| 任务队列 | Inngest |
| GitHub API | Octokit |
| 邮件 | Resend |

### 3.3 目录结构

```
src/
├── lib/
│   ├── auth.ts              # NextAuth githubAppProvider
│   ├── tenant.ts            # assertRepoOwnership
│   ├── github/
│   │   ├── app.ts           # GitHub App 认证
│   │   ├── installation.ts  # Installation Token 管理
│   │   └── commit.ts        # createCommitOnBranch
│   ├── inngest/
│   │   └── functions/       # 队列任务
│   └── cache.ts             # 翻译缓存管理
├── app/
│   ├── api/
│   │   ├── auth/            # NextAuth 回调
│   │   ├── webhooks/        # GitHub Webhook
│   │   ├── repos/           # 仓库管理 API
│   │   └── admin/           # 管理员 API
│   └── dashboard/           # 用户界面
docker/mysql/
└── docker-compose.yml       # 本地 MySQL
```

---

## 4. GitHub 集成

### 4.1 单一 GitHub App 认证

| 能力 | 凭据 |
|------|------|
| 用户登录 | `GITHUB_APP_CLIENT_ID` / `GITHUB_APP_CLIENT_SECRET` |
| API 调用 | `GITHUB_APP_ID` + 私钥 |

### 4.2 App 配置

| 配置项 | 值 |
|--------|-----|
| App Name | TranslitHub |
| Homepage URL | https://translithub.com |
| Callback URL | https://translithub.com/api/auth/callback/github-app |
| Webhook URL | https://translithub.com/api/webhooks/github |
| Repository permissions | Contents: Read & Write；Metadata: Read-only |
| Subscribe to events | Push, Installation |

### 4.3 认证流程

#### 4.3.1 githubAppProvider

```typescript
// src/lib/auth.ts
import GitHubApp from "@auth/core/providers/github-app"

providers: [
  GitHubApp({
    clientId: process.env.GITHUB_APP_CLIENT_ID!,
    clientSecret: process.env.GITHUB_APP_CLIENT_SECRET!,
  }),
]
```

#### 4.3.2 安装与登录合并

- 安装 URL 携带 `state=userId`
- Setup callback 绑定 Installation 到当前用户

#### 4.3.3 Installation Token

- 使用 `createAppAuth({ type: "installation" })` 获取
- 内存缓存 50 分钟（提前 10 分钟刷新）

### 4.4 Webhook 处理

1. HMAC SHA-256 验签（`x-hub-signature-256`）
2. `x-github-delivery` 幂等去重
3. 立即返回 202，Inngest 异步处理

### 4.5 Bot Commit

- 使用 GraphQL `createCommitOnBranch`
- Commit message：`chore(i18n): sync README translations`

---

## 5. 文件命名与基准语言

采用显式后缀策略（Q3）：

| 类型 | 命名规则 | 示例 |
|------|----------|------|
| 基准文件 | `README.{baseline_lang}.md` | `README.zh.md` |
| 目标文件 | `README.{target_lang}.md` | `README.en.md` |

Webhook 仅监听基准文件变更触发翻译。

---

## 6. 翻译引擎

### 6.1 核心流程

```
基准文件变更
    ↓
MD AST 分块（按 heading 分割）
    ↓
计算每个块的 hash
    ↓
对比缓存（20 天有效期）
    ↓
调用 OpenRouter 翻译新块/变更块
    ↓
更新缓存 + 合并翻译结果
    ↓
Commit 回仓库
```

### 6.2 缓存策略

| 策略 | 配置 |
|------|------|
| 默认有效期 | 20 天 |
| 强制刷新 | API 传参 `fullSync: true` 或 CLI `--force` |
| 存储 | MySQL `Cache` 表 |
| 清理 | 每日定时任务删除 `expiresAt < now()` 的记录 |

### 6.3 错误重试策略

| 配置 | 值 |
|------|-----|
| 最大重试次数 | 3 次 |
| 退避策略 | 指数退避（5s → 25s → 125s） |
| 可重试错误 | 网络超时、5xx、限流 |
| 不可重试错误 | 4xx（认证失败、文件不存在） |

```typescript
// Inngest 函数配置
export const syncTranslate = inngest.createFunction(
  {
    id: "sync.translate",
    retries: 3,
    backoff: "exponential",
    onFailure: "email.error",
  },
  { event: "translation/sync.requested" },
  async ({ event, step }) => {
    // 翻译逻辑
  }
)
```

### 6.4 并发策略

- 文件级并行
- 块级串行（保持上下文连贯）

---

## 7. 仓库配置

`.translithub.yml` 放在仓库根目录（可选）：

```yaml
baseline: zh
targets:
  - en
  - ja
  - es
model: gpt-4o-mini  # OpenRouter 模型
paths:
  - "docs/**/*.md"
  - "README.{baseline}.md"
exclude:
  - "**/archive/**"
```

---

## 8. 数据模型

### 8.1 Prisma Schema（MySQL 8.0+）

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "mysql"
  url      = env("DATABASE_URL")
}

model User {
  id           String    @id @default(cuid())
  githubId     Int       @unique
  githubLogin  String
  email        String?
  name         String?
  avatarUrl    String?
  plan         String    @default("free")  // free, pro
  planExpiry   DateTime?
  createdAt    DateTime  @default(now())
  updatedAt    DateTime  @updatedAt

  installations Installation[]
  repos         Repository[]
  tasks         Task[]
}

model Installation {
  id             String   @id @default(cuid())
  installationId Int      @unique  // GitHub installation ID
  userId         String
  user           User     @relation(fields: [userId], references: [id])
  repos          Repository[]
  createdAt      DateTime @default(now())

  @@unique([userId, installationId])
}

model Repository {
  id              String    @id @default(cuid())
  repoId          Int       @unique  // GitHub repo id
  name            String
  owner           String
  fullName        String    @unique  // owner/name
  baselineLang    String    @default("zh")
  targetLanguages Json               // ["en", "ja", "es"]
  configYaml      String?   @db.LongText
  webhookSecret   String?
  lastSyncedAt    DateTime?
  createdAt       DateTime  @default(now())
  updatedAt       DateTime  @updatedAt

  userId         String
  user           User         @relation(fields: [userId], references: [id])
  installationId String
  installation   Installation @relation(fields: [installationId], references: [id])
  caches         Cache[]
}

model Cache {
  id         String   @id @default(cuid())
  repoId     String
  filePath   String
  blockHash  String
  content    String   @db.LongText
  createdAt  DateTime @default(now())
  expiresAt  DateTime

  repo       Repository @relation(fields: [repoId], references: [id])

  @@unique([repoId, filePath, blockHash])
  @@index([expiresAt])
}

model Task {
  id         String   @id @default(cuid())
  type       String   // sync, translate
  status     String   // pending, running, success, failed
  error      String?  @db.Text
  retryCount Int      @default(0)
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  userId     String
  user       User     @relation(fields: [userId], references: [id])
  repoId     String?
}
```

### 8.2 MySQL 适配

| 注意事项 | 配置 |
|----------|------|
| 字符集 | utf8mb4（支持 emoji 和中文） |
| 连接池 | `connection_limit=10`（Vercel 生产环境调优） |
| Json 字段 | `targetLanguages` 存储 `["en","ja"]` |
| 长文本 | `@db.LongText` 用于缓存内容和配置 YAML |

---

## 9. API 设计

### 9.1 租户隔离原则

所有 `/api/repos/*` 接口必须校验 `repository.userId === session.user.id`（见 §2.5）。

### 9.2 接口列表

#### 用户 API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/user/me` | 获取当前用户信息 |

#### 仓库 API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | `/api/repos` | 获取用户的仓库列表 |
| GET | `/api/repos/:id` | 获取仓库详情及翻译状态 |
| POST | `/api/repos/:id/sync` | 手动触发翻译同步 |
| DELETE | `/api/repos/:id` | 删除仓库配置 |

#### Webhook API

| 方法 | 路径 | 描述 |
|------|------|------|
| POST | `/api/webhooks/github` | GitHub Webhook 接收端点 |

#### Admin API

| 方法 | 路径 | 描述 |
|------|------|------|
| PATCH | `/api/admin/users/:id/plan` | 管理员切换用户 Pro 状态 |

### 9.3 首次翻译触发

用户安装 App 后，Dashboard 显示「开始首次翻译」按钮，点击后触发全量翻译：

```typescript
// POST /api/repos/:id/sync
// Body: { fullSync: true }  // 全量翻译，忽略缓存
```

### 9.4 响应格式

成功：

```json
{
  "ok": true,
  "data": { }
}
```

失败：

```json
{
  "ok": false,
  "error": "错误描述"
}
```

---

## 10. Inngest 任务队列

### 10.1 函数列表

| 函数名 | 触发方式 | 描述 |
|--------|----------|------|
| `webhook.received` | Webhook 调用 | 接收 GitHub push 事件，入队 |
| `sync.translate` | 队列 | 执行翻译任务，支持重试 |
| `cache.cleanup` | 定时（每日 UTC 0 点） | 清理过期缓存 |
| `email.error` | 队列 | 发送错误通知邮件 |

### 10.2 缓存清理定时任务

```typescript
// inngest/functions/cache.cleanup.ts
export const cleanupExpiredCache = inngest.createFunction(
  { id: "cache.cleanup", schedule: "0 0 * * *" },
  { event: "cache/cleanup.scheduled" },
  async () => {
    const deleted = await prisma.cache.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    })
    console.log(`Cleaned up ${deleted.count} expired cache entries`)
  }
)
```

---

## 11. 错误通知（Q2）

### 11.1 通知方式

| 方式 | MVP | 说明 |
|------|-----|------|
| Dashboard 内显示 | ✅ | 用户登录后可查看错误历史 |
| 邮件通知 | ✅ | 通过 Resend 发送 |
| GitHub Issue | ❌ | MVP 不实现 |

### 11.2 错误类型

| 错误类型 | 邮件内容 | Dashboard 显示 |
|----------|----------|----------------|
| OpenRouter 配额用尽 | 翻译配额已用完，请联系支持 | 红色标签 + 错误详情 |
| 网络超时 | 网络超时，系统将自动重试（最多 3 次） | 黄色警告 |
| 文件解析失败 | 文件 X 格式异常，已跳过 | 警告 + 文件名 |
| GitHub API 限流 | GitHub API 限流，请稍后重试 | 警告 |
| 仓库无权限 | 无法访问仓库，请检查 App 安装状态 | 错误 + 修复引导 |

---

## 12. Dashboard 界面

### 12.1 页面路由

| 路由 | 描述 |
|------|------|
| `/dashboard` | 首页，展示仓库列表和翻译概览 |
| `/dashboard/repos/:id` | 仓库详情，翻译历史、配置、手动触发 |
| `/dashboard/settings` | 用户设置 |
| `/admin/users` | 管理员后台（仅管理员可访问） |

### 12.2 首次翻译引导

```
┌─────────────────────────────────────────────┐
│  Repositories                               │
├─────────────────────────────────────────────┤
│  liyupi/ai-guide                            │
│  Status: Not translated                     │
│  [ Start First Translation ]                │
├─────────────────────────────────────────────┤
│  other/repo                                 │
│  Status: Last synced 2 days ago             │
│  [ Sync Now ]                               │
└─────────────────────────────────────────────┘
```

---

## 13. 安全设计

| 方面 | 实现 |
|------|------|
| 租户隔离 | `assertRepoOwnership` 100% 覆盖 |
| Webhook 验签 | HMAC SHA-256 验证 `x-hub-signature-256` |
| 数据库 | MySQL TLS 连接，`DATABASE_URL` 包含 `?ssl=true` |
| 敏感信息 | 私钥、Secrets 使用 Vercel 环境变量 |
| 缓存清理 | 每日定时任务清理过期缓存 |
| 幂等性 | `x-github-delivery` 去重 |

---

## 14. 性能设计

| 方面 | 策略 |
|------|------|
| 翻译并发 | 文件级并行，块级串行 |
| Token 缓存 | Installation Token 内存缓存 50 分钟 |
| 数据库连接 | `connection_limit=10`，使用连接池 |
| 缓存失效 | 20 天有效期 + 定时清理 |
| Webhook 响应 | < 3 秒，立即返回 202 并异步处理 |

---

## 15. 部署配置

### 15.1 环境变量

| 变量名 | 说明 |
|--------|------|
| `GITHUB_APP_ID` | GitHub App ID |
| `GITHUB_APP_CLIENT_ID` | GitHub App Client ID |
| `GITHUB_APP_CLIENT_SECRET` | GitHub App Client Secret |
| `GITHUB_APP_PRIVATE_KEY` | GitHub App 私钥（Base64 或原始） |
| `GITHUB_WEBHOOK_SECRET` | Webhook 验签 Secret |
| `DATABASE_URL` | MySQL 连接字符串 |
| `OPENROUTER_API_KEY` | OpenRouter API Key |
| `RESEND_API_KEY` | Resend 邮件 API Key |
| `ADMIN_USER_IDS` | 管理员 GitHub ID 列表（逗号分隔） |

### 15.2 本地开发

```bash
# MySQL Docker
cd docker/mysql && docker-compose up -d

# 环境变量
cp .env.example .env.local

# 数据库迁移
npx prisma migrate dev

# 启动开发服务器
pnpm dev
```

### 15.3 Docker Compose（本地 MySQL）

```yaml
# docker/mysql/docker-compose.yml
version: "3.8"
services:
  mysql:
    image: mysql:8.0
    environment:
      MYSQL_ROOT_PASSWORD: root
      MYSQL_DATABASE: translithub
    ports:
      - "3306:3306"
    volumes:
      - mysql_data:/var/lib/mysql

volumes:
  mysql_data:
```

---

## 16. 里程碑

| 里程碑 | 内容 | 关键任务 |
|--------|------|----------|
| M1 | 基础架构 | Next.js + Prisma + MySQL + Auth.js GitHub App |
| M2 | GitHub 集成 | Webhook、Installation Token、Commit |
| M3 | 翻译引擎 | mdast 分块、OpenRouter、Hash 缓存 |
| M4 | Dashboard | 仓库列表、手动触发、首次翻译按钮 |
| M5 | 通知与重试 | 邮件通知、3 次重试、20 天缓存失效 |
| M6 | 上线准备 | 文档、监控、管理员后台 |

---

## 17. 风险与缓解

| 编号 | 风险 | 影响 | 缓解措施 |
|------|------|------|----------|
| R1 | MySQL 连接池溢出 | Vercel Serverless 并发连接数超限 | `connection_limit=10`；必要时 Prisma Accelerate；Inngest 集中处理写操作 |
| R2 | GitHub API 限流 | 大量翻译任务触发 API 限流 | Installation Token 缓存 50 分钟；指数退避重试 |
| R3 | OpenRouter 费用失控 | 用户大量翻译产生高额费用 | Free 用户限制 5 仓库；Pro 平台控制；每日配额限制 |
| R4 | 缓存数据膨胀 | 过期缓存占用存储 | 每日定时清理 `expiresAt < now()` |
| R5 | Webhook 重复处理 | 同一 push 触发多次 | `x-github-delivery` 幂等，记录已处理 ID |

---

## 18. 验收标准

### 18.1 功能验收

- [ ] 用户可通过 GitHub App 登录平台
- [ ] 用户安装 App 后，仓库出现在 Dashboard
- [ ] 点击「开始首次翻译」后，基准 README 被翻译成目标语言
- [ ] 修改基准 README 后，Webhook 自动触发增量翻译
- [ ] 翻译结果以 Bot Commit 形式提交回仓库
- [ ] 20 天后缓存失效，重新翻译
- [ ] 翻译失败时，用户收到邮件 + Dashboard 显示错误
- [ ] 失败任务自动重试 3 次（指数退避）
- [ ] 管理员可切换用户为 Pro

### 18.2 安全验收

- [ ] 用户只能看到自己的仓库（租户隔离）
- [ ] Webhook 验签正确拒绝非法请求
- [ ] 所有 API 校验 session 和所有权

### 18.3 性能验收

- [ ] Webhook 响应 < 3 秒
- [ ] 翻译 100 个段落的任务在 5 分钟内完成
- [ ] 缓存命中时，翻译任务不调用 OpenRouter

---

## 19. 附录

### 19.1 GitHub App 配置清单

| 配置项 | 值 |
|--------|-----|
| App Name | TranslitHub |
| Homepage URL | https://translithub.com |
| Callback URL | https://translithub.com/api/auth/callback/github-app |
| Webhook URL | https://translithub.com/api/webhooks/github |
| Webhook Secret | 随机生成 |
| Repository permissions | Contents: Read & Write；Metadata: Read-only |
| Subscribe to events | Push, Installation |

### 19.2 v1.4 相对 v1.3 的主要变更

| 变更项 | 说明 |
|--------|------|
| 首次翻译触发 | Dashboard「开始首次翻译」按钮 + `POST /api/repos/:id/sync` 支持 `fullSync: true` |
| 错误重试策略 | Inngest 3 次指数退避（5s → 25s → 125s），区分可重试/不可重试错误 |
| 缓存失效策略 | 20 天有效期 + 每日 `cache.cleanup` 定时任务 |
| 文档精简 | 合并重复章节，统一表格与代码块格式 |
