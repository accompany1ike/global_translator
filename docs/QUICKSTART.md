# TranslitHub 快速启动

## 前置条件

- Node.js 20+
- pnpm（或 npm）
- Docker（本地 MySQL）
- 已完成 [SETUP.md](./SETUP.md) 中的 GitHub App 与 `.env` 配置

---

## 1. 安装依赖

```bash
cd d:\develop\ai\global_translator
pnpm install
```

---

## 2. 环境变量

```bash
cp .env.example .env
```

编辑 `.env`，至少填写：

- `AUTH_SECRET`、`ENCRYPTION_KEY`
- `GITHUB_APP_CLIENT_ID`、`GITHUB_APP_CLIENT_SECRET`
- `GITHUB_APP_ID`、`GITHUB_APP_PRIVATE_KEY`
- `GITHUB_WEBHOOK_SECRET`
- `DATABASE_URL`

---

## 3. 启动 MySQL

```bash
docker compose -f docker/mysql/docker-compose.yml up -d
```

---

## 4. 数据库迁移

```bash
pnpm db:migrate
# 或首次：npx prisma migrate deploy
```

---

## 5. 启动 Inngest Dev Server（新终端）

```bash
npx inngest-cli@latest dev
```

---

## 6. 启动应用

```bash
pnpm dev
```

访问 http://localhost:3000

---

## 7. 验证 API

1. 浏览器打开 `http://localhost:3000/api/auth/signin` 或前端调用 `signIn("github")`
2. 登录后：`GET http://localhost:3000/api/user/me`（需 Cookie）
3. 配置 Key：`POST /api/user/api-key` body `{ "apiKey": "sk-or-..." }`
4. 安装 App：`GET /api/github/install-url` → 跳转返回
5. 确认翻译：`POST /api/repos/{id}/confirm`
6. SSE：`EventSource('/api/repos/{id}/events?jobId=...')`

---

## 8. Webhook 本地测试

```bash
ngrok http 3000
```

将 GitHub App Webhook URL 指向 ngrok 地址 + `/api/webhooks/github`。

修改仓库 `README.{baseline}.md` 并 push，应触发增量同步。

---

## 9. 常用命令

| 命令 | 说明 |
|------|------|
| `pnpm dev` | 开发服务器 |
| `pnpm build` | 生产构建 |
| `pnpm db:studio` | Prisma 数据浏览 |
| `pnpm db:push` | 快速同步 schema（无 migration） |

---

## 10. 故障排查

| 现象 | 处理 |
|------|------|
| 401 on API | 先 GitHub 登录，确认 `AUTH_URL` 与访问域名一致 |
| Webhook 401 | 检查 `GITHUB_WEBHOOK_SECRET` |
| 翻译不执行 | Inngest dev 是否运行；`/api/inngest` 是否可访问 |
| OpenRouter 失败 | Free 用户是否已 `POST /api/user/api-key` |
| SSE 断开 | Vercel 约 60s 限制，前端 `onerror` 重连或降级轮询 |

API 详见 [API.md](./API.md)。
