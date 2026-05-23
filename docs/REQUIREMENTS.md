# global_github 需求规格文档（SRS）

| 属性 | 值 |
|------|-----|
| 项目名称 | global_github |
| 文档版本 | v1.0 |
| 创建日期 | 2026-05-23 |
| 状态 | 已确认（MVP 范围） |
| 文档类型 | 软件需求规格说明书 |

---

## 1. 项目概述

### 1.1 背景

项目发起人维护一套开源 AI 编程教程（GitHub 仓库，纯中文版），希望吸引海外开发者访问，提升仓库流量与国际影响力。核心诉求是：

- **AI 自动翻译**，不依赖人工翻译
- **增量同步**：基准语言内容变更后，自动更新各目标语言版本
- **通用化**：不做针对单个仓库的定制 Workflow，而是开发可复用的 SaaS 工具

### 1.2 产品定位

**global_github** 是一个 SaaS 平台，配合 **GitHub App**，为开源仓库提供 README 的多语言 AI 自动翻译与增量同步能力。用户安装 App 并授权后，平台监听仓库 push 事件，在基准语言 README 变更时自动翻译并 commit 回仓库。

### 1.3 目标用户

| 用户类型 | 描述 |
|----------|------|
| 开源项目维护者 | 希望 README 支持多语言，吸引国际贡献者与 Star |
| 技术教程作者 | 中文/英文教程需要快速出海（本项目发起人场景） |
| 小型团队 | 无力维护 Crowdin/Weblate 等重型 TMS，需要轻量自动化方案 |

### 1.4 竞品调研结论

经全网调研（15+ 来源），市场存在大量类似方案，但各有局限：

| 产品/项目 | 类型 | 优势 | 与 global_github 的差异 |
|-----------|------|------|------------------------|
| [Lingo.dev](https://github.com/lingodotdev/lingo.dev) | 开源 CLI + Action | 成熟、支持多格式、增量 lockfile | 需用户自行配置 workflow；偏 i18n 文件而非 README SaaS |
| [pelikhan/action-continuous-translation](https://github.com/marketplace/actions/action-continuous-translation) | GitHub Action | AST 增量翻译、质量校验 | 绑定 GitHub Models；非 SaaS；用户需写 workflow |
| [DataBoySu/readme-translator](https://github.com/DataBoySu/databoysu-readme-translator) | GitHub Action | 本地运行、免费、语言导航栏 | 仅 README；非 SaaS；需用户配置 Action |
| [duoreadme](https://github.com/duoreadme/duoreadme) | CLI + Action | 100+ 语言、批量处理 | 依赖腾讯云；非通用 SaaS |
| [Crowdin](https://support.crowdin.com/github-integration/) | 企业 TMS | 专业翻译管理、人工审校 | 重量级、付费、面向大型团队 |
| [Weblate](https://docs.weblate.org/en/latest/admin/code-hosting.html) | 自托管 TMS | 持续本地化、PR 模式 | 需自建服务器；学习成本高 |
| [Tolgee](https://docs.tolgee.io/tolgee-cli) | TMS + CLI | 开发者友好、机器翻译 | Git 集成仍在 roadmap；偏应用 i18n |
| [QuantEcon/action-translation](https://github.com/QuantEcon/action-translation) | Action + CLI | 段落级增量 sync、质量 review | 面向 MyST 学术文档；架构复杂 |
| [run-llama/automatic-doc-translate](https://github.com/run-llama/automatic-doc-translate) | CLI | translate/update/build 三模式 | 无 SaaS；无 GitHub App |
| [i18n-actions/ai-i18n](https://github.com/i18n-actions/ai-i18n) | GitHub Action | JSON/XLIFF 增量翻译 | 不处理 README markdown |

**差异化机会：**

1. **零配置 SaaS + GitHub App**：用户无需编写 workflow，安装即用
2. **OpenRouter 多模型**：用户灵活选择 LLM，不绑定单一供应商
3. **README 专注 + 语言导航栏**：针对开源 README 场景优化，而非通用 i18n TMS
4. **Hash 缓存增量翻译**：仅翻译变更块，控制 API 成本

**需求合理性评估：✅ 合理**

- 痛点真实：大量中文开源项目缺乏英文 README
- 市场有验证：README 翻译类 Action 有活跃需求
- MVP 边界清晰：先做 README SaaS，避免与 Lingo.dev/Crowdin 正面竞争全格式 i18n

---

## 2. MVP 功能范围

### 2.1 范围内（Must Have）

| ID | 功能 | 描述 |
|----|------|------|
| F-01 | GitHub OAuth 登录 | 仅 GitHub 账号登录，无独立注册体系 |
| F-02 | GitHub App 安装 | 用户从平台引导安装 App 到目标仓库/组织 |
| F-03 | 仓库绑定与管理 | 免费用户最多绑定 **5 个公开仓库** |
| F-04 | 基准语言自动检测 | 安装后自动检测 README.md 语言；用户可在平台覆盖 |
| F-05 | 首次全量翻译 | 安装 App 后平台提示确认，用户确认后对 README 全量翻译 |
| F-06 | 增量翻译（Hash 缓存） | 基准语言 README 变更时，仅翻译新增/修改的内容块 |
| F-07 | 多目标语言翻译 | 预设 8 种语言：`en`, `zh-CN`, `zh-TW`, `ja`, `ko`, `es`, `de`, `pt` |
| F-08 | 文件输出 | 同目录后缀命名：`README.en.md`, `README.ja.md` 等 |
| F-09 | 语言导航栏注入 | 在 README 顶部自动注入/更新语言切换链接 |
| F-10 | Webhook 触发 | GitHub App 监听 push 事件（所有分支） |
| F-11 | 直接 Commit | 翻译结果直接 commit 到触发 push 的分支 |
| F-12 | OpenRouter 集成 | 统一 LLM 调用层，支持用户自选模型 |
| F-13 | 双 API Key 模式 | 免费层：用户自带 OpenRouter Key；付费层：平台代付 |
| F-14 | 平台配置 + 仓库配置 | 平台为主配置源；可选 `.global_github.yml` 覆盖 |
| F-15 | 错误通知 | 翻译失败时通过邮件 + GitHub 通知用户 |
| F-16 | 控制台 Dashboard | 查看仓库翻译状态、历史记录、错误日志 |

### 2.2 范围外（Won't Have in MVP）

| 功能 | 原因 |
|------|------|
| docs/ 目录及子目录 .md 翻译 | MVP 聚焦 README，降低复杂度 |
| 私有仓库支持 | 简化 GitHub App 权限与合规 |
| Pull Request 模式 | MVP 直接 commit，后续版本可加 |
| 人工审校工作流 | 非 TMS，不做翻译管理 |
| 翻译质量评分/review | 参考 QuantEcon，留作 v2 |
| 代码注释翻译 | 超出文档翻译范围 |
| MDX / 文档站点集成 | 非 MVP 目标 |
| 自托管部署 | 先 SaaS，后续可考虑 |
| 多 Git 平台（GitLab/Gitee） | MVP 仅 GitHub |

---

## 3. 用户故事

### 3.1 核心用户故事

```
作为 开源项目维护者
我希望 安装 global_github 后 README 自动翻译成多种语言
以便 吸引国际用户访问我的仓库
```

```
作为 中文教程作者
我希望 更新中文 README 后英文版自动同步
以便 我不需要手动维护多语言文档
```

```
作为 免费用户
我希望 使用自己的 OpenRouter API Key
以便 控制翻译成本并选择模型
```

### 3.2 详细用户流程

#### 流程 A：首次接入

```
1. 用户访问 global_github 平台
2. 点击「GitHub 登录」→ OAuth 授权
3. 点击「添加仓库」→ 跳转 GitHub App 安装页
4. 选择目标公开仓库 → 授权安装
5. 平台回调，自动检测 README 基准语言
6. 平台展示：检测到的语言、将翻译的目标语言列表
7. 用户确认 → 选择 API Key 模式（自带 / 平台代付）
8. 若自带 Key → 输入 OpenRouter API Key
9. 平台发起首次全量翻译任务
10. 翻译完成 → commit README.{lang}.md + 更新导航栏 → 通知用户
```

#### 流程 B：增量同步

```
1. 用户 push 修改 README.md 到任意分支
2. GitHub App 收到 push webhook
3. 平台拉取 diff，对比 hash 缓存
4. 识别变更块 → 调用 OpenRouter 翻译变更部分
5. 合并到各语言 README.{lang}.md
6. 更新语言导航栏（如有新语言）
7. Bot commit 到同一分支
8. Dashboard 更新同步记录
```

#### 流程 C：错误处理

```
1. 翻译/API 调用失败
2. 平台记录错误详情
3. 发送邮件通知 + GitHub Notification
4. Dashboard 显示失败状态与重试按钮
```

---

## 4. 功能需求详述

### 4.1 GitHub App 规格

| 属性 | 值 |
|------|-----|
| App 名称 | global_github（待定） |
| 权限 | `contents: write`（读写仓库内容） |
| 权限 | `metadata: read`（读取仓库元数据） |
| Webhook 事件 | `push` |
| 安装范围 | 用户选择的公开仓库 |

**Bot Commit 规范：**

```
Author: global_github bot <bot@global-github.dev>
Message: docs(i18n): sync README translations [global_github]
```

### 4.2 翻译引擎

#### 4.2.1 OpenRouter 集成

- 统一 API 抽象层，支持用户配置 model slug（如 `openai/gpt-4o-mini`, `anthropic/claude-3-haiku`）
- 默认模型：`openai/gpt-4o-mini`（成本与质量平衡）
- 请求超时：60s/块
- 重试策略：最多 3 次，指数退避

#### 4.2.2 Markdown 处理

参考业界最佳实践（pelikhan/action-continuous-translation、Lingo.dev）：

1. **AST 解析**：使用 remark 解析 Markdown 为 AST
2. **保护区域**：不翻译以下内容：
   - 代码块（fenced code blocks）
   - 行内代码
   - URL 链接地址
   - Badge 图片 URL 与 Markdown 语法
   - HTML 标签属性
3. **分块策略**：按 heading 段落分块，每块独立 hash
4. **重组输出**：翻译后重组 AST，保持原始结构

#### 4.2.3 Hash 缓存增量策略

```
块结构：
  block_id = hash(heading_path + content_normalized)
  
缓存存储（数据库）：
  repo_id + branch + block_id + target_lang → translated_text + source_hash
  
同步逻辑：
  1. 解析基准语言 README → 生成 block 列表
  2. 对每个 block 计算 hash
  3. hash 与缓存一致 → 跳过
  4. hash 不一致或不存在 → 调用 LLM 翻译
  5. 基准语言删除的 block → 从目标语言删除对应块
  6. 重组各语言 README 文件
```

### 4.3 语言导航栏

注入到 README 顶部（基准语言 README 和各语言 README 均注入）：

```markdown
<!-- global_github:lang-nav-start -->
**Read in other languages / 其他语言:** [English](README.en.md) | [简体中文](README.md) | [日本語](README.ja.md) | ...
<!-- global_github:lang-nav-end -->
```

规则：
- 基准语言 README 链接到自身（如 `README.md` 或 `README.zh-CN.md`）
- 若导航栏已存在 → 更新链接列表
- 若用户手动放置 marker → 在 marker 位置注入

### 4.4 配置文件 `.global_github.yml`

可选，放置于仓库根目录，覆盖平台默认配置：

```yaml
# .global_github.yml 示例
baseline_language: zh-CN        # 覆盖自动检测
target_languages:               # 覆盖默认 8 语言
  - en
  - ja
  - ko
openrouter_model: openai/gpt-4o-mini
exclude_branches:                 # 跳过分支
  - gh-pages
  - dependabot/**
navbar:
  enabled: true
  position: top                   # top | marker
commit:
  message: "docs(i18n): update translations"
```

优先级：**`.global_github.yml` > 平台配置 > 系统默认**

### 4.5 平台 Dashboard

| 页面/模块 | 功能 |
|-----------|------|
| 仓库列表 | 已绑定仓库、状态（正常/同步中/失败）、最后同步时间 |
| 仓库详情 | 基准语言、目标语言、分支同步记录、hash 缓存统计 |
| 设置 | API Key 管理、OpenRouter 模型选择、通知偏好 |
| 首次确认 | 待确认的新安装仓库列表 |
| 用量统计 | 翻译块数、API 调用次数、估算费用（付费层） |

---

## 5. 非功能需求

### 5.1 性能

| 指标 | 目标 |
|------|------|
| 首次全量翻译（3000 字 README × 7 目标语言） | < 5 分钟 |
| 增量同步（单段落变更 × 7 语言） | < 30 秒 |
| Webhook 响应 | < 3 秒（异步队列处理） |
| Dashboard 页面加载 | < 2 秒 |

### 5.2 可靠性

- Webhook 处理幂等：同一 push event 不重复翻译
- 翻译任务队列：失败自动重试 3 次
- Bot commit 冲突处理：push 前 rebase，冲突则通知用户
- 防止翻译循环：忽略 global_github bot 自身的 commit（`process-own-commits: false`）

### 5.3 安全

- 用户 OpenRouter API Key 加密存储（AES-256）
- GitHub App 使用 JWT + Installation Token，不存储用户 GitHub 密码
- 仅访问用户授权的公开仓库
- Webhook 签名验证（`X-Hub-Signature-256`）
- 日志不记录完整 API Key 与翻译内容

### 5.4 可用性

- 平台 UI 语言：中文 + 英文
- 安装引导：3 步完成（登录 → 安装 App → 确认翻译）
- 错误信息清晰，提供排查指南链接

---

## 6. 系统架构（MVP）

### 6.1 技术栈

| 层级 | 技术选型 |
|------|----------|
| 前端 + API | Next.js 14+（App Router） |
| 数据库 | PostgreSQL（Supabase / Neon） |
| 任务队列 | BullMQ + Redis（或 Inngest / Trigger.dev） |
| Markdown 处理 | remark / unified |
| GitHub 集成 | @octokit/rest + GitHub App JWT |
| LLM 调用 | OpenRouter API |
| 认证 | NextAuth.js（GitHub Provider） |
| 邮件通知 | Resend / SendGrid |

> 部署环境：MVP 阶段暂不锁定，架构保持云无关。

### 6.2 架构图

```
┌─────────────┐     OAuth      ┌──────────────────┐
│   用户浏览器  │ ◄────────────► │  Next.js 平台     │
└─────────────┘                │  (Dashboard+API)  │
                               └────────┬─────────┘
                                        │
                    ┌───────────────────┼───────────────────┐
                    ▼                   ▼                   ▼
             ┌──────────┐       ┌──────────┐       ┌──────────┐
             │ PostgreSQL│       │  Redis   │       │ OpenRouter│
             │ (配置/缓存)│       │ (任务队列)│       │ (LLM API) │
             └──────────┘       └──────────┘       └──────────┘
                                        │
                                        ▼
                               ┌──────────────────┐
                               │ Translation Worker│
                               │ (Markdown AST)    │
                               └────────┬─────────┘
                                        │
                    Webhook ◄───────────┤
                    Commit  ───────────►│
                               ┌────────┴─────────┐
                               │   GitHub API      │
                               │   (App Token)     │
                               └──────────────────┘
```

### 6.3 核心数据模型

```sql
-- 用户
users (
  id, github_id, github_login, email, avatar_url,
  openrouter_api_key_encrypted,  -- 可为 null（付费层）
  plan,  -- free | pro
  created_at
)

-- 仓库绑定
repositories (
  id, user_id, github_repo_id, full_name,
  baseline_language, target_languages[],  -- jsonb
  openrouter_model, status,
  installation_id,  -- GitHub App installation
  confirmed_at,  -- 首次确认时间
  created_at
)

-- 翻译块缓存
translation_blocks (
  id, repository_id, branch, block_id, source_hash,
  target_lang, translated_content,
  updated_at
)

-- 同步任务
sync_jobs (
  id, repository_id, branch, commit_sha,
  status,  -- pending | running | success | failed
  blocks_translated, blocks_skipped,
  error_message, started_at, completed_at
)
```

---

## 7. API 接口概要

### 7.1 平台 API（内部）

| Method | Path | 描述 |
|--------|------|------|
| POST | `/api/webhooks/github` | 接收 GitHub App webhook |
| GET | `/api/repos` | 获取用户仓库列表 |
| POST | `/api/repos/:id/confirm` | 确认首次翻译 |
| POST | `/api/repos/:id/retry` | 重试失败任务 |
| PATCH | `/api/repos/:id/settings` | 更新仓库配置 |
| GET | `/api/repos/:id/jobs` | 同步历史 |
| POST | `/api/user/api-key` | 设置 OpenRouter Key |

### 7.2 GitHub Webhook 处理

```
POST /api/webhooks/github
Headers: X-Hub-Signature-256, X-GitHub-Event

Events:
  - installation.created → 创建仓库记录，状态 pending_confirm
  - installation.deleted → 删除仓库记录
  - push → 检查 README.md 变更 → 入队翻译任务
```

---

## 8. 商业模式（MVP）

| 层级 | 价格 | 限制 | API Key |
|------|------|------|---------|
| Free | ¥0 | 5 仓库、公开仓库 | 用户自带 OpenRouter Key |
| Pro（v2） | 待定 | 更多仓库、优先队列 | 平台代付 + 用量计费 |

MVP 仅实现 Free 层 + Pro 层架构预留。

---

## 9. 验收标准

### 9.1 功能验收

- [ ] 用户可通过 GitHub 登录并安装 App 到公开仓库
- [ ] 首次安装后，用户确认触发全量翻译，生成 7 个 `README.{lang}.md`
- [ ] README 顶部出现语言导航栏，链接正确
- [ ] 修改基准语言 README 一个段落后 push，仅该段落被重新翻译
- [ ] 未修改段落不触发 API 调用（hash 缓存生效）
- [ ] 翻译结果自动 commit 到 push 的分支
- [ ] `.global_github.yml` 配置可覆盖平台默认
- [ ] 翻译失败时收到邮件通知
- [ ] 免费用户最多绑定 5 个仓库

### 9.2 质量验收

- [ ] 代码块内容不被翻译
- [ ] URL 链接不被修改
- [ ] Badge 语法保持完整
- [ ] 翻译后 Markdown 结构不破坏（标题层级、列表、表格）
- [ ] Bot 自身 commit 不触发无限循环

---

## 10. 里程碑计划

| 阶段 | 周期 | 交付物 |
|------|------|--------|
| M1：核心引擎 | 2 周 | Markdown AST 解析、OpenRouter 翻译、Hash 缓存 |
| M2：GitHub 集成 | 1.5 周 | GitHub App、Webhook、Bot Commit |
| M3：SaaS 平台 | 2 周 | OAuth 登录、Dashboard、仓库管理、首次确认流程 |
| M4：完善 & 测试 | 1 周 | 语言导航栏、错误通知、`.global_github.yml`、E2E 测试 |
| **MVP 总计** | **~6.5 周** | 可上线的 Free 层 SaaS |

---

## 11. 风险与缓解

| 风险 | 影响 | 缓解措施 |
|------|------|----------|
| LLM 翻译质量不稳定 | 用户体验差 | 保护代码块/URL；MVP 后加质量校验 |
| API 费用超预期 | 用户流失 | Hash 缓存增量；默认低成本模型 |
| Bot commit 冲突 | 同步失败 | Rebase 策略；冲突时通知用户手动处理 |
| GitHub App 审核 | 上线延迟 | 提前准备 App 描述与权限说明 |
| 翻译循环 | 资源浪费 | 忽略 bot 自身 commit |
| 所有分支触发 | 成本高 | `.global_github.yml` 支持 exclude_branches |

---

## 12. 术语表

| 术语 | 定义 |
|------|------|
| 基准语言 | 源文档语言，变更时触发同步 |
| 目标语言 | 需要翻译到的语言 |
| Hash 缓存 | 基于内容 hash 的增量翻译缓存机制 |
| 翻译块 | README 中按 heading 分割的可独立翻译单元 |
| OpenRouter | 统一 LLM API 网关，支持多模型路由 |

---

## 附录 A：预设语言列表

| 代码 | 语言 | 文件名示例 |
|------|------|-----------|
| en | English | README.en.md |
| zh-CN | 简体中文 | README.zh-CN.md |
| zh-TW | 繁體中文 | README.zh-TW.md |
| ja | 日本語 | README.ja.md |
| ko | 한국어 | README.ko.md |
| es | Español | README.es.md |
| de | Deutsch | README.de.md |
| pt | Português | README.pt.md |

## 附录 B：参考资源

1. [Lingo.dev GitHub Action](https://lingo.dev/en/docs/integrations/github)
2. [pelikhan/action-continuous-translation](https://pelikhan.github.io/action-continuous-translation/)
3. [DataBoySu/readme-translator](https://github.com/DataBoySu/databoysu-readme-translator)
4. [Crowdin GitHub Integration](https://support.crowdin.com/github-integration/)
5. [Weblate Code Hosting](https://docs.weblate.org/en/latest/admin/code-hosting.html)
6. [Tolgee CLI](https://docs.tolgee.io/tolgee-cli)
7. [QuantEcon/action-translation](https://github.com/QuantEcon/action-translation)
8. [duoreadme](https://github.com/duoreadme/duoreadme)
9. [i18n-actions/ai-i18n](https://github.com/i18n-actions/ai-i18n)
10. [run-llama/automatic-doc-translate](https://github.com/run-llama/automatic-doc-translate)
11. [Lara Translate - README Localization Guide](https://blog.laratranslate.com/how-to-localize-a-readme-file-github/)
12. [OpenRouter API Docs](https://openrouter.ai/docs)
13. [GitHub Apps Documentation](https://docs.github.com/en/apps)
14. [remark/unified Markdown AST](https://github.com/remarkjs/remark)
15. [Docusaurus i18n Structure](https://docusaurus.io/docs/i18n/introduction)

---

*本文档基于 2026-05-23 需求调研与用户确认生成。*
