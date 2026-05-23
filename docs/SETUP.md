# TranslitHub 人工配置文档

按顺序完成以下配置后，再阅读 [QUICKSTART.md](./QUICKSTART.md) 启动项目。

---

## 1. GitHub App 注册

1. 打开 [GitHub Developer Settings → GitHub Apps → New GitHub App](https://github.com/settings/apps/new)
2. 填写：

| 字段 | 值 |
|------|-----|
| GitHub App name | `TranslitHub`（或你的名称） |
| Homepage URL | `https://translithub.com` 或本地 `http://localhost:3000` |
| Callback URL | `{AUTH_URL}/api/auth/callback/github` |
| **Setup URL** | **留空** |
| Webhook URL | `{AUTH_URL}/api/webhooks/github` |
| Webhook secret | 生成随机字符串，写入 `GITHUB_WEBHOOK_SECRET` |

3. 勾选 **Request user authorization (OAuth) during installation**
4. Repository permissions：
   - **Contents**: Read & write
   - **Metadata**: Read-only
5. Subscribe to events：`installation`、`installation_repositories`、`push`
6. 创建后记录：
   - App ID → `GITHUB_APP_ID`
   - Client ID → `GITHUB_APP_CLIENT_ID`
   - Client Secret → `GITHUB_APP_CLIENT_SECRET`
   - 生成 Private key（.pem）→ `GITHUB_APP_PRIVATE_KEY`（单行，`\n` 转义）
7. 记下 App slug（如 `translithub`）→ 可选 `GITHUB_APP_SLUG`

---

## 2. 数据库

### 本地（Docker MySQL）

```bash
docker compose -f docker/mysql/docker-compose.yml up -d
```

`DATABASE_URL=mysql://root:root@127.0.0.1:3306/translithub`

### 生产（TiDB Serverless）

1. [TiDB Cloud](https://tidbcloud.com/) 创建 Serverless 集群
2. 获取连接串，格式示例：

```
mysql://{prefix}.{user}:{password}@{host}:4000/translithub?sslaccept=strict&connection_limit=1
```

3. Vercel 部署时在 TiDB 控制台配置 IP 白名单

---

## 3. Auth.js

```bash
openssl rand -base64 32   # → AUTH_SECRET
openssl rand -hex 32      # → ENCRYPTION_KEY（64 字符）
```

```env
AUTH_URL=https://translithub.com
AUTH_SECRET=...
ENCRYPTION_KEY=...
```

---

## 4. OpenRouter

1. [openrouter.ai](https://openrouter.ai/) 注册并创建 API Key
2. Free 用户：在 Dashboard 自行配置 Key（`POST /api/user/api-key`）
3. Pro 用户：平台代付 Key → `PLATFORM_OPENROUTER_API_KEY`

---

## 5. Inngest

1. [inngest.com](https://www.inngest.com/) 创建 App
2. Serve URL：`{AUTH_URL}/api/inngest`
3. 复制 Event Key、Signing Key：

```env
INNGEST_EVENT_KEY=...
INNGEST_SIGNING_KEY=...
```

本地开发运行 `npx inngest-cli@latest dev` 自动发现本地服务。

---

## 6. Resend（邮件，可选）

1. [resend.com](https://resend.com/) 添加域名并验证 DNS
2. `RESEND_API_KEY`、`EMAIL_FROM=TranslitHub <noreply@yourdomain.com>`

本地可不配置，失败时仅打日志。

---

## 7. Admin

将管理员 GitHub 数字 ID 写入：

```env
ADMIN_GITHUB_IDS=12345678,87654321
```

---

## 8. Vercel 部署清单

| 变量 | 必填 |
|------|------|
| AUTH_URL, AUTH_SECRET | ✅ |
| GITHUB_APP_* | ✅ |
| GITHUB_WEBHOOK_SECRET | ✅ |
| DATABASE_URL | ✅ |
| ENCRYPTION_KEY | ✅ |
| INNGEST_EVENT_KEY, INNGEST_SIGNING_KEY | ✅ |
| PLATFORM_OPENROUTER_API_KEY | Pro 时 |
| RESEND_API_KEY, EMAIL_FROM | 邮件时 |
| ADMIN_GITHUB_IDS | Admin 时 |

部署后执行：`npx prisma migrate deploy`

---

## 9. 本地 Webhook 穿透

GitHub Webhook 需公网 URL，本地使用 ngrok：

```bash
ngrok http 3000
```

将 GitHub App Webhook URL 临时改为 `https://xxxx.ngrok.io/api/webhooks/github`。
