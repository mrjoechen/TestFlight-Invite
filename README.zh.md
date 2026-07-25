# TestFlight Invite

> 自托管的 TestFlight 内测邀请服务。用户填写 Apple ID 即可申请加入内测，服务器自动完成 App Store Connect API 的邀请流程，无需手动操作。

**[English →](./README.md)**

---

## 功能特性

| | |
|---|---|
| **一键申请** | 用户填写 Apple ID（可选昵称）即可申请；支持立即自动发出邀请或进入待审核队列 |
| **自助退出** | 用户可主动将自己的 Apple ID 从内测组移除，并填写退出原因和反馈 |
| **自动通过开关** | 开启后用户提交即自动调用 App Store Connect API 发送邀请；关闭后由管理员手动审批 |
| **管理后台** | 通过/重试/拒绝/删除记录；实时统计数据；一键导出 CSV |
| **自定义管理路径** | 将 `/admin` 改为任意路径（如 `/manage`），降低被扫描风险 |
| **应用品牌配置** | 通过 `.env` 配置自定义名称和图标（支持远程 URL 或本地文件路径） |
| **暗色模式** | 跟随系统主题；用户可手动切换浅色 / 深色 / 跟随系统 |
| **中英双语** | 根据浏览器语言自动检测，页面内可一键切换 |
| **成功彩带动画** | 申请成功后触发，由 [canvas-confetti](https://github.com/catdad/canvas-confetti) 实现 |
| **开箱即用的 Docker 支持** | 本地一条命令运行；`deploy.sh` 一键远程部署 |

---

## 前置要求

- **Node.js 18+**（或 Docker）
- 一个具有 **App Manager** 权限的 [App Store Connect API 密钥](https://appstoreconnect.apple.com/access/integrations/api)
- 你的应用的 **App ID** 和 **Beta Group ID**

---

## 快速开始

### 本地运行 — Node.js

```bash
# 1. 克隆并安装依赖
git clone https://github.com/your-username/testflight-invite.git
cd testflight-invite
npm install

# 2. 配置环境变量
cp .env.example .env
# 编辑 .env，填写你的配置

# 3. 放置 .p8 私钥
mkdir keys
cp ~/Downloads/AuthKey_XXXXXXXXXX.p8 keys/

# 4. 启动
npm run dev      # 开发模式（文件变更自动重启）
npm start        # 生产模式
```

- 邀请页面：<http://localhost:3000>
- 管理后台：<http://localhost:3000/admin>（或你配置的 `ADMIN_PATH`）

### 本地运行 — Docker

```bash
cp .env.example .env    # 填写配置
mkdir -p keys data
cp ~/Downloads/AuthKey_XXXXXXXXXX.p8 keys/

docker compose up -d
```

---

## 一键远程部署

> **服务器前置要求：** 已安装 Docker + Docker Compose 插件
> 一键安装：`curl -fsSL https://get.docker.com | sh`

```bash
./deploy.sh user@your-server.com

# 指定远程目录
./deploy.sh user@your-server.com /opt/testflight-invite
```

脚本执行流程：

1. 通过 `rsync` 同步源码到服务器（自动排除 `.env`、`keys/`、`data/`、`node_modules/`）
2. 单独同步 `.env` 和 `keys/`，并设置 `chmod 600` 权限保护
3. 确保服务器上 `data/` 目录存在
4. 在服务器上执行 `docker compose build --pull && docker compose up -d --remove-orphans`

---

## 配置说明

将 `.env.example` 复制为 `.env` 并填写所有必填字段。

### 服务器

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `PORT` | `3000` | HTTP 监听端口 |
| `SESSION_SECRET` | — | **必填。** Session 加密密钥（建议用 `openssl rand -hex 32` 生成） |

### 管理后台

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `ADMIN_PASSWORD` | — | **必填。** 管理后台登录密码 |
| `ADMIN_PATH` | `admin` | 管理后台 URL 路径。例如 `manage` → 访问地址为 `/manage` |

### 应用品牌

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `APP_NAME` | `TestFlight 内测` | 展示给用户的页面标题和标题栏名称 |
| `APP_LOGO_URL` | _（留空）_ | 邀请页面显示的应用图标。支持远程 URL（`https://…`）或本地路径（`./assets/icon.png`）。留空则使用默认 SVG 图标。 |

### 邀请行为

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `AUTO_APPROVE` | `false` | `true`：用户提交后立即调用 App Store Connect API 发送邀请。`false`：保存为待处理状态，管理员手动点击通过。该设置也可在管理后台实时切换，无需重启服务器。 |

### App Store Connect API

| 变量 | 说明 |
|------|------|
| `ASC_API_KEY_ID` | API 密钥 ID，在 **App Store Connect → 用户和访问 → 集成 → API 密钥** 页面获取 |
| `ASC_ISSUER_ID` | 同一页面显示的 Issuer ID |
| `ASC_PRIVATE_KEY_PATH` | `.p8` 私钥文件路径，例如 `./keys/AuthKey_XXXXXXXXXX.p8` |
| `ASC_APP_ID` | 应用的数字 App ID（在 App Store Connect → 应用信息中查看） |
| `ASC_BETA_GROUP_ID` | Beta 测试组 ID，获取方法见下方 |

#### 获取 Beta Group ID

```bash
curl -H "Authorization: Bearer <your-jwt>" \
  "https://api.appstoreconnect.apple.com/v1/apps/<ASC_APP_ID>/betaGroups"
```

响应中每条记录的 `id` 字段即为 `ASC_BETA_GROUP_ID`。

---

## 项目结构

```
testflight-invite/
├── server.js              # Express 入口，中间件，/api/config 接口
├── db.js                  # SQLite 初始化、自动迁移、预编译语句
├── appstore.js            # App Store Connect API 客户端（ES256 JWT + HTTPS）
├── routes/
│   ├── invite.js          # POST /api/invite   POST /api/remove
│   └── admin.js           # 管理后台页面、REST API、设置接口
├── views/
│   ├── index.html         # 用户邀请页面
│   ├── admin-login.html   # 管理员登录页
│   └── admin.html         # 管理后台
├── public/
│   ├── style.css          # 公共样式（CSS 变量、深色/浅色主题）
│   └── i18n.js            # 中英文翻译字符串
├── keys/                  # .p8 私钥（已 gitignore，Docker 中只读挂载）
├── data/                  # SQLite 数据库（已 gitignore，Docker volume 持久化）
├── Dockerfile
├── docker-compose.yml
├── deploy.sh              # 通过 rsync + SSH 一键远程部署脚本
└── .env.example           # 配置模板
```

---

## API 接口

### 公开接口

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/` | 邀请页面 |
| `GET` | `/api/config` | 返回 `appName`、`appLogoUrl`、`autoApprove`（无敏感信息） |
| `POST` | `/api/invite` | 提交 Apple ID 申请邀请 |
| `POST` | `/api/remove` | 主动从内测组移除自己的 Apple ID |

**POST /api/invite** 请求体：
```json
{ "email": "user@example.com", "nickname": "可选昵称" }
```

**POST /api/remove** 请求体：
```json
{
  "email": "user@example.com",
  "reason": "no_longer | too_many_bugs | changed_mind | other",
  "feedback": "可选反馈内容"
}
```

### 管理接口（前缀 `/<ADMIN_PATH>`，需要登录态）

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/<path>` | 管理后台首页 |
| `GET` | `/<path>/login` | 登录页面 |
| `POST` | `/<path>/login` | 登录验证 |
| `POST` | `/<path>/logout` | 退出登录 |
| `GET` | `/<path>/api/invites` | 获取记录列表（可用 `?status=` 筛选） |
| `POST` | `/<path>/api/invites/:id/approve` | 通过/重试（调用 App Store Connect API） |
| `PUT` | `/<path>/api/invites/:id/status` | 手动更新状态 |
| `DELETE` | `/<path>/api/invites/:id` | 从 TestFlight 测试组移除 + 删除记录 |
| `GET` | `/<path>/api/export` | 下载 UTF-8 BOM 编码的 CSV 文件 |
| `GET` | `/<path>/api/settings` | 获取运行时设置 |
| `PUT` | `/<path>/api/settings` | 更新运行时设置（如 `{ "autoApprove": true }`） |

---

## 邀请状态流转

```
用户提交 Apple ID
      │
      ├─ AUTO_APPROVE=true ──► [App Store Connect API]
      │                               ├─ 成功 → invited（已邀请）✓
      │                               └─ 失败 → failed（失败）✗  （管理员可重试）
      │
      └─ AUTO_APPROVE=false ─► pending（待处理）
                                    │
                           管理员点击「通过」
                                    │
                          [App Store Connect API]
                                    ├─ 成功 → invited ✓
                                    └─ 失败 → failed  ✗
```

其他状态：`rejected`（管理员拒绝）、`removed`（用户主动退出或管理员删除）。

---

## 安全说明

- `.env`、`keys/`、`data/` 均已加入 `.gitignore`，**不会提交到代码库**
- 生产环境建议将 `ADMIN_PATH` 设置为不易猜测的路径
- 接口限流：`/api/invite` 每 15 分钟最多 10 次；`/api/remove` 每 15 分钟最多 5 次
- 所有管理接口均需有效的 Session Cookie
- `/api/config` 为公开接口，不包含任何敏感信息

---

## License

MIT
