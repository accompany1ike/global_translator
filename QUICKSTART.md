# TranslitHub 快速启动说明

本文档帮助你在 **Windows + Git Bash** 环境下本地运行 TranslitHub（含前端 Dashboard 与后端 API）。

## 前置要求

| 工具 | 版本建议 |
|------|----------|
| Node.js | 20+ |
| pnpm | 9+ |
| Docker Desktop | 用于本地 MySQL |
| Python | 3.x（可选，仅 ui-ux 脚本） |

## 1. 安装依赖

在项目根目录（Git Bash）执行：

```bash
cd /d/develop/ai/global_translator
pnpm install
```

## 2. 配置环境变量

复制示例文件并编辑：

```bash
cp .env.example .env
```

至少配置以下项（本地开发最小集）：

```env
AUTH_URL=http://localhost:3000
AUTH_SECRET=你的随机密钥   # 可用: openssl rand -base64 32

GITHUB_APP_CLIENT_ID=
GITHUB_APP_CLIENT_SECRET=
GITHUB_APP_ID=
GITHUB_APP_PRIVATE_KEY=
GITHUB_WEBHOOK_SECRET=

DATABASE_URL=mysql://root:root@127.0.0.1:3306/translithub
ENCRYPTION_KEY=32字节hex   # 可用: openssl rand -hex 32
```

> GitHub App 需在 GitHub 开发者设置中创建；Callback URL 设为 `http://localhost:3000/api/auth/callback/github`，**不要**填写 Setup URL（方案 A）。

## 3. 启动数据库并迁移

```bash
docker compose -f docker/mysql/docker-compose.yml up -d
pnpm db:migrate
```

若 `db:migrate` 失败，可尝试：

```bash
pnpm db:push
```

## 4. 启动 Inngest（翻译任务队列，可选但推荐）

新开一个 Git Bash 终端：

```bash
npx inngest-cli@latest dev
```

## 5. 启动开发服务器

```bash
pnpm dev
```

浏览器访问：**http://localhost:3000**

## 6. 前端页面说明（MVP）

| 路由 | 说明 |
|------|------|
| `/` | 落地页 + GitHub 登录 |
| `/repos` | 仓库列表 |
| `/repos/connect` | 跳转 GitHub App 安装 |
| `/repos/:id` | 仓库详情与同步历史 |
| `/repos/:id/confirm` | 首次翻译确认 |
| `/settings` | OpenRouter Key、模型、通知 |
| `/admin/users` | 管理员 Pro 切换（需 `ADMIN_GITHUB_IDS`） |

未登录访问 `/repos`、`/settings` 会在服务端布局中重定向到首页。

## 7. 生产构建验证

```bash
pnpm build
pnpm start
```

## 8. Webhook 本地调试（可选）

若需测试 GitHub push 同步：

```bash
ngrok http 3000
```

将 GitHub App 的 Webhook URL 临时改为 `https://xxx.ngrok.io/api/webhooks/github`。

## 常见问题

### `pnpm dev` 报数据库连接失败

- 确认 Docker MySQL 已启动：`docker ps`
- 检查 `.env` 中 `DATABASE_URL` 与 `docker-compose.yml` 一致

### 登录后 401 / 无法加载仓库

- 确认 `AUTH_URL` 与浏览器地址一致（含端口）
- 确认 GitHub App Client ID/Secret 正确

### 首次翻译按钮灰色

- 免费用户需先在 **设置** 页保存以 `sk-or-` 开头的 OpenRouter API Key

### 样式未生效

- 确认已执行 `pnpm install`（含 Tailwind v4）
- 删除 `.next` 后重新 `pnpm dev`

## 技术栈摘要

- **前端**：Next.js 15 App Router、Tailwind CSS 4、Auth.js Session、中英切换
- **后端**：已有 `/api/*` 路由（本任务不包含后端开发）
- **设计**：ui-ux-pro-max 脚本 + 中国红主色（`#C8102E`），无蓝紫渐变

---

更多架构与 API 细节见 `docs/TECHNICAL_IMPLEMENTATION.md` 与 `docs/REQUIREMENTS.md`。
