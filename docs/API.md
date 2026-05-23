# TranslitHub 前端 API 文档（MVP）

| 属性 | 值 |
|------|-----|
| 产品 | TranslitHub（translithub.com） |
| Base URL | `https://translithub.com`（本地：`http://localhost:3000`） |
| 版本 | MVP v1.0 |
| 认证 | Auth.js Session Cookie（GitHub OAuth） |

---

## 1. 通用约定

### 1.1 认证

除 Webhook / Inngest 外，所有 `/api/*` 接口需已登录。

- 登录：`signIn("github")` → 回调 `/api/auth/callback/github`
- 登出：`signOut()`
- 服务端取 Session：`auth()` → `session.user.id`（平台用户 ID，cuid）

未登录统一返回：

```json
{
  "error": {
    "code": "UNAUTHORIZED",
    "message": "Authentication required"
  }
}
```

HTTP **401**

### 1.2 响应格式

**成功**（单资源）：

```json
{
  "data": { }
}
```

**成功**（列表，带分页）：

```json
{
  "data": [ ],
  "meta": {
    "total": 3,
    "page": 1,
    "pageSize": 20
  }
}
```

**失败**：

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human readable message",
    "details": {}
  }
}
```

### 1.3 错误码

| HTTP | code | 说明 |
|------|------|------|
| 401 | UNAUTHORIZED | 未登录 |
| 403 | FORBIDDEN | 无权限（含 Admin） |
| 403 | TENANT_MISMATCH | 资源不属于当前用户 |
| 403 | QUOTA_EXCEEDED | Free 用户仓库数 ≥ 5 |
| 404 | NOT_FOUND | 资源不存在 |
| 409 | DUPLICATE_JOB | 同一 commit 已在同步 |
| 409 | REPO_SYNCING | 仓库正在同步中 |
| 422 | VALIDATION_ERROR | 参数校验失败 |
| 500 | INTERNAL_ERROR | 服务器错误 |

### 1.4 枚举

**UserPlan**：`free` | `pro`

**RepositoryStatus**：

| 值 | 含义 | 前端建议 |
|----|------|----------|
| `pending_confirm` | 已安装，待首次确认 | 显示「开始首次翻译」 |
| `active` | 正常 | 显示同步/设置 |
| `syncing` | 同步中 | 禁用重复触发 |
| `error` | 最近一次任务失败 | 显示重试 |
| `suspended` | 超配额等暂停 | 提示升级/解绑 |

**SyncJobStatus**：`pending` | `running` | `success` | `failed`

### 1.5 预设语言

`en` · `zh-CN` · `zh-TW` · `ja` · `ko` · `es` · `de` · `pt`

- 基准文件：`README.{baseline}.md`（如 `README.zh-CN.md`）
- 目标文件：`README.{target}.md`（如 `README.en.md`）
- 目标语言列表 = 预设 8 种 − 基准语言

---

## 2. 认证与用户

### 2.1 获取当前用户

`GET /api/user/me`

**Response `data`：**

```json
{
  "id": "clxx...",
  "githubId": 12345,
  "githubLogin": "octocat",
  "email": "user@example.com",
  "avatarUrl": "https://avatars.githubusercontent.com/...",
  "plan": "free",
  "role": "user",
  "openrouterModel": "openai/gpt-4o-mini",
  "hasOpenrouterKey": true,
  "notifyEmail": true,
  "repoCount": 2,
  "repoLimit": 5
}
```

> `hasOpenrouterKey`：是否已配置 Key（不返回 Key 明文）。Free 用户未配置时 `confirm` / `sync` 会失败。

---

### 2.2 设置 OpenRouter API Key

`POST /api/user/api-key`

**Body：**

```json
{
  "apiKey": "sk-or-v1-..."
}
```

**Response `data`：**

```json
{
  "hasOpenrouterKey": true
}
```

- Free 用户必填；Pro 用户可省略（使用平台 Key）
- 服务端 AES-256-GCM 加密存储

---

### 2.3 删除 OpenRouter API Key

`DELETE /api/user/api-key`

**Response：** `{ "data": { "hasOpenrouterKey": false } }`

---

### 2.4 更新用户设置

`PATCH /api/user/settings`

**Body（均可选）：**

```json
{
  "openrouterModel": "openai/gpt-4o-mini",
  "notifyEmail": true
}
```

**Response `data`：** 同 `GET /api/user/me` 字段子集

---

## 3. GitHub App 安装

### 3.1 获取安装链接

`GET /api/github/install-url`

**Response `data`：**

```json
{
  "url": "https://github.com/apps/translithub/installations/new?state=..."
}
```

前端：跳转 `url` 完成 App 安装。安装后 GitHub 重定向至 `/api/auth/callback/github`（**无 Setup URL**），然后引导用户回 `/repos`。

> `state` 为加密 `userId`，防 CSRF。Installation 绑定由 Webhook 异步完成，Dashboard 可轮询仓库列表。

---

## 4. 仓库

### 4.1 仓库列表

`GET /api/repos`

**Query：**

| 参数 | 类型 | 默认 | 说明 |
|------|------|------|------|
| `status` | string | — | 按状态筛选 |
| `page` | number | 1 | 页码 |
| `pageSize` | number | 20 | 每页条数 |

**Response `data[]` 项：**

```json
{
  "id": "clxx...",
  "fullName": "owner/repo",
  "status": "pending_confirm",
  "baselineLanguage": "zh-CN",
  "baselineFilePath": "README.zh-CN.md",
  "targetLanguages": ["en", "ja", "ko", "es", "de", "pt", "zh-TW"],
  "openrouterModel": "openai/gpt-4o-mini",
  "lastSyncedAt": "2026-05-23T10:00:00.000Z",
  "confirmedAt": null,
  "latestJob": {
    "id": "clxx...",
    "status": "failed",
    "branch": "main",
    "completedAt": "2026-05-23T09:00:00.000Z"
  },
  "createdAt": "2026-05-23T08:00:00.000Z"
}
```

---

### 4.2 仓库详情

`GET /api/repos/:id`

**Response `data`：** 在列表项基础上增加：

```json
{
  "installation": {
    "accountLogin": "octocat",
    "accountType": "User"
  },
  "stats": {
    "blocksCached": 120,
    "targetLanguageCount": 7
  },
  "configYaml": null
}
```

`configYaml`：仓库内 `.translithub.yml` 解析后的生效摘要（可选字段）。

---

### 4.3 首次确认并开始全量翻译

`POST /api/repos/:id/confirm`

**Body（均可选）：**

```json
{
  "baselineLanguage": "zh-CN",
  "targetLanguages": ["en", "ja"],
  "openrouterModel": "openai/gpt-4o-mini"
}
```

| 字段 | 说明 |
|------|------|
| `baselineLanguage` | 覆盖自动检测结果 |
| `targetLanguages` | 覆盖默认（预设 − baseline） |
| `openrouterModel` | 覆盖用户默认模型 |

**行为：**

1. `status` 从 `pending_confirm` → `active`，写入 `confirmedAt`
2. 异步触发全量同步（`fullSync: true`）

**Response `data`：**

```json
{
  "repository": { },
  "job": {
    "id": "clxx...",
    "status": "pending",
    "branch": "main"
  }
}
```

**错误：**

- `422`：未配置 OpenRouter Key（Free）
- `409`：已在同步中

---

### 4.4 手动同步

`POST /api/repos/:id/sync`

**Body：**

```json
{
  "fullSync": false,
  "branch": "main"
}
```

| 字段 | 默认 | 说明 |
|------|------|------|
| `fullSync` | `false` | `true` 忽略缓存全量重译 |
| `branch` | 默认分支 | 指定分支 |

**Response `data`：**

```json
{
  "job": {
    "id": "clxx...",
    "status": "pending",
    "branch": "main",
    "commitSha": "abc123..."
  }
}
```

---

### 4.5 重试失败任务

`POST /api/repos/:id/retry`

**Body（可选）：**

```json
{
  "jobId": "clxx..."
}
```

省略 `jobId` 时重试该仓库最近一次 `failed` 任务。

**Response：** 同 `sync`，返回新 `job`

---

### 4.6 更新仓库设置

`PATCH /api/repos/:id/settings`

**Body（均可选）：**

```json
{
  "baselineLanguage": "zh-CN",
  "targetLanguages": ["en", "ja", "ko"],
  "openrouterModel": "anthropic/claude-3-haiku"
}
```

**Response `data`：** 更新后的仓库对象（不含 `latestJob`）

> 修改基准/目标语言后，建议提示用户执行 `fullSync: true`

---

### 4.7 同步历史

`GET /api/repos/:id/jobs`

**Query：** `page`, `pageSize`, `status`（可选）

**Response `data[]`：**

```json
{
  "id": "clxx...",
  "branch": "main",
  "commitSha": "abc123",
  "triggerEvent": "push",
  "status": "success",
  "blocksTranslated": 3,
  "blocksSkipped": 45,
  "blocksFailed": 0,
  "errorMessage": null,
  "startedAt": "2026-05-23T10:00:00.000Z",
  "completedAt": "2026-05-23T10:00:30.000Z",
  "createdAt": "2026-05-23T10:00:00.000Z"
}
```

---

### 4.8 解绑仓库

`DELETE /api/repos/:id`

**Response：** `{ "data": { "deleted": true } }`

- 删除平台侧仓库记录及关联 `translation_blocks`、`sync_jobs`
- 进行中的同步任务会被取消（仓库标记删除后 Worker 不再处理）
- GitHub App 安装需在 GitHub 设置中另行取消授权

---

### 4.9 实时状态（SSE）

MVP 使用 **Server-Sent Events** 推送仓库与任务状态，与轮询互补（轮询仍可作为降级方案）。

#### 4.9.1 订阅仓库状态

`GET /api/repos/:id/events`

**Query（可选）：**

| 参数 | 说明 |
|------|------|
| `jobId` | 仅关注指定任务；省略则推送该仓库最新活跃任务 |

**Headers：** 需携带 Session Cookie（`EventSource` 同源自动携带）

**Response：** `Content-Type: text/event-stream`

**事件类型：**

| event | 触发时机 | data 结构 |
|-------|----------|-----------|
| `repository.updated` | 仓库 `status` / `lastSyncedAt` 变化 | 同 `GET /api/repos/:id` 精简字段 |
| `job.updated` | 任务状态或块统计变化 | 同 `GET /api/repos/:id/jobs` 单条 |
| `job.completed` | 任务进入 `success` 或 `failed` | 同 `job.updated`，随后连接关闭 |
| `ping` | 每 15s 心跳 | `{ "ts": 1716451200000 }` |

**示例：**

```
event: job.updated
data: {"id":"clxx","status":"running","blocksTranslated":12,"blocksSkipped":30,"blocksFailed":0}

event: job.completed
data: {"id":"clxx","status":"success","blocksTranslated":45,"blocksSkipped":120,"blocksFailed":0}
```

**前端用法：**

```javascript
const es = new EventSource(`/api/repos/${repoId}/events?jobId=${jobId}`)
es.addEventListener("job.updated", (e) => { /* JSON.parse(e.data) */ })
es.addEventListener("job.completed", (e) => { es.close() })
es.onerror = () => { es.close() /* 降级为 3–5s 轮询 jobs */ }
```

- 服务端约 **2s** 查库推送一次，任务结束后自动关闭
- Vercel 部署下单连接最长约 **60s**（超时后前端重连或降级轮询）

#### 4.9.2 订阅单个任务

`GET /api/repos/:id/jobs/:jobId/events`

行为同 `4.9.1`，固定跟踪 `jobId`；任务完成后发送 `job.completed` 并关闭。

---

## 5. Admin（仅 `role === admin`）

Admin 判定：`ADMIN_GITHUB_IDS` 环境变量中的 GitHub ID。

### 5.1 用户列表

`GET /api/admin/users?page=1&pageSize=20`

**Response `data[]`：**

```json
{
  "id": "clxx...",
  "githubLogin": "octocat",
  "plan": "free",
  "repoCount": 3,
  "createdAt": "..."
}
```

---

### 5.2 切换用户 Plan

`PATCH /api/admin/users/:id/plan`

**Body：**

```json
{
  "plan": "pro"
}
```

---

## 6. 前端页面与 API 映射

| 页面 | 主要 API |
|------|----------|
| `/` Landing | `signIn("github")` |
| `/repos` | `GET /api/repos` |
| `/repos/connect` | `GET /api/github/install-url` → redirect |
| `/repos/:id` | `GET /api/repos/:id`, `GET /api/repos/:id/jobs`, `GET /api/repos/:id/events` |
| `/repos/:id/confirm` | `GET /api/repos/:id`, `POST /api/repos/:id/confirm`, SSE `events` |
| `/settings` | `GET /api/user/me`, `POST /api/user/api-key`, `PATCH /api/user/settings` |
| `/admin/users` | `GET /api/admin/users`, `PATCH /api/admin/users/:id/plan` |

### 按钮行为速查

| 状态 | 按钮 | API |
|------|------|-----|
| `pending_confirm` | 开始首次翻译 | `POST /api/repos/:id/confirm` |
| `active` | 立即同步 | `POST /api/repos/:id/sync` `{ "fullSync": false }` |
| `active` | 强制刷新 | `POST /api/repos/:id/sync` `{ "fullSync": true }` |
| `error` | 重试 | `POST /api/repos/:id/retry` |

---

## 7. 前端无需对接的接口

| 路径 | 说明 |
|------|------|
| `POST /api/webhooks/github` | GitHub App Webhook（HMAC 验签） |
| `GET/POST /api/inngest` | Inngest 任务调度 |
| `GET/POST /api/auth/*` | Auth.js 内置路由 |

---

## 8. 业务流程摘要

```
登录 → 设置 API Key（Free）→ 安装 App → 仓库列表出现 pending_confirm
  → 确认页选择语言 → POST confirm → 轮询 jobs 直至 success
  → 之后 push README.*.md 由 Webhook 自动增量同步
```

**实时更新：** 优先 `EventSource` 订阅 `/api/repos/:id/events`；断线降级为每 3–5s 轮询 `GET /api/repos/:id/jobs?status=running`

---

## 9. OpenRouter（后端实现参考，前端仅展示）

| 项 | 值 |
|----|-----|
| Endpoint | `POST https://openrouter.ai/api/v1/chat/completions` |
| Header | `Authorization: Bearer <key>` |
| 默认模型 | `openai/gpt-4o-mini` |
| temperature | `0.3` |

前端只需提供 Key 与模型选择，实际调用由后端 Worker 完成。

---

*确认本文档后，将据此实现完整后端代码。*
