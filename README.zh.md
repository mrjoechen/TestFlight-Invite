# TestFlight Invite

**[English](./README.md)**

一个自托管的 TestFlight 内测邀请服务。用户填写 Apple ID 即可申请加入内测，服务器自动通过 App Store Connect API 完成邀请流程。

![Node.js](https://img.shields.io/badge/Node.js-18%2B-brightgreen) ![License](https://img.shields.io/badge/license-MIT-blue)

---

## 功能

- **邀请申请** — 用户填写 Apple ID（可附昵称）提交申请
- **自动通过** — 可配置用户提交后立即调用 API 发送邀请，或由管理员手动审核
- **主动退出** — 用户可随时自助将自己的 Apple ID 从测试组移除
- **管理后台** — 查看所有申请、按状态筛选、通过 / 拒绝 / 删除、导出 CSV
- **多语言** — 中文 / English，自动跟随浏览器语言，支持手动切换
- **深色模式** — 跟随系统主题，支持手动切换
- **灵活配置** — App 名称、Logo、管理后台路径、自动通过开关均通过环境变量配置

## 项目结构

```
testflight-invite/
├── server.js               # Express 入口
├── db.js                   # SQLite 数据库（better-sqlite3）
├── appstore.js             # App Store Connect API 客户端（JWT 认证）
├── routes/
│   ├── invite.js           # POST /api/invite   POST /api/remove
│   └── admin.js            # 管理后台路由（路径可配置）
├── views/
│   ├── index.html          # 用户邀请页
│   ├── admin.html          # 管理后台
│   └── admin-login.html    # 管理员登录
├── public/
│   ├── style.css           # 共享样式（CSS 变量 + 深色模式）
│   └── i18n.js             # 中 / 英翻译
├── .env.example            # 配置模板
└── package.json
```

## 快速开始

### 1. 克隆 & 安装依赖

```bash
git clone https://github.com/YOUR_USERNAME/testflight-invite.git
cd testflight-invite
npm install
```

### 2. 配置环境变量

```bash
cp .env.example .env
```

编辑 `.env`，填写以下配置：

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `PORT` | 服务端口 | `3000` |
| `SESSION_SECRET` | Session 加密密钥，请使用随机长字符串 | — |
| `ADMIN_PASSWORD` | 管理后台登录密码 | — |
| `ADMIN_PATH` | 管理后台 URL 路径段 | `admin` |
| `APP_NAME` | 邀请页显示的 App 名称 | `TestFlight 内测` |
| `APP_LOGO_URL` | App 图标，支持远程 URL 或本地文件路径（绝对 / 相对均可） | *(默认 SVG)* |
| `AUTO_APPROVE` | `true` = 提交后立即调用 API；`false` = 管理员手动审核 | `false` |
| `ASC_API_KEY_ID` | App Store Connect API Key ID | — |
| `ASC_ISSUER_ID` | App Store Connect Issuer ID | — |
| `ASC_PRIVATE_KEY_PATH` | 下载的 `.p8` 私钥文件路径 | — |
| `ASC_APP_ID` | App Store Connect 中的 App ID | — |
| `ASC_BETA_GROUP_ID` | 目标内测组 ID | — |

**获取 App Store Connect 凭证：**

1. 前往 [App Store Connect → Users and Access → Integrations → API Keys](https://appstoreconnect.apple.com/access/integrations/api)，创建 API Key 并下载 `.p8` 文件。
2. 通过以下接口查询 `ASC_BETA_GROUP_ID`：
   ```
   GET https://api.appstoreconnect.apple.com/v1/apps/{appId}/betaGroups
   ```

### 3. 启动

```bash
# 生产环境
npm start

# 开发模式（文件变更自动重启，需 Node.js 18.11+）
npm run dev
```

- 邀请页：`http://localhost:3000`
- 管理后台：`http://localhost:3000/<ADMIN_PATH>`

## 工作流程

### 自动通过（`AUTO_APPROVE=true`）

```
用户提交 Apple ID
  → 写入数据库（pending）
  → 立即调用 App Store Connect API
      POST /v1/betaTesters           创建 Beta Tester 并加入测试组
      POST /v1/betaTesterInvitations 发送 TestFlight 邀请邮件
  → 状态更新为 invited（失败则为 failed）
```

### 手动审核（`AUTO_APPROVE=false`）

```
用户提交 Apple ID
  → 写入数据库（pending）
管理员登录后台 → 点击「通过」
  → 调用 App Store Connect API
  → 状态更新为 invited（失败则为 failed）
```

### 用户主动退出

```
用户点击邀请页底部「退出内测」
  → 填写 Apple ID、选择退出原因、可选填写反馈
  → 确认移除
  → 服务器通过 API 将该 tester 从测试组移除
  → 状态更新为 removed
```

## API 文档

### 公开接口

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/` | 邀请页面 |
| `POST` | `/api/invite` | 提交 Apple ID 申请邀请 |
| `POST` | `/api/remove` | 自助从测试组移除 |
| `GET` | `/api/config` | 获取页面配置（App 名称、Logo、是否自动通过） |

### 管理接口（需登录，路径前缀由 `ADMIN_PATH` 决定）

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/<path>` | 管理后台页面 |
| `GET` | `/<path>/login` | 登录页面 |
| `POST` | `/<path>/login` | 登录验证 |
| `POST` | `/<path>/logout` | 退出登录 |
| `GET` | `/<path>/api/invites` | 获取申请列表（支持 `?status=` 筛选） |
| `POST` | `/<path>/api/invites/:id/approve` | 通过 / 重试（调用 ASC API） |
| `PUT` | `/<path>/api/invites/:id/status` | 更新状态（如标记拒绝） |
| `DELETE` | `/<path>/api/invites/:id` | 删除记录并从测试组移除 |
| `GET` | `/<path>/api/export` | 导出全量 CSV |
| `GET` | `/<path>/api/settings` | 获取运行时设置 |
| `PUT` | `/<path>/api/settings` | 更新运行时设置（自动通过开关） |

## 申请状态

| 状态 | 说明 |
|------|------|
| `pending` | 已提交，等待处理 |
| `invited` | API 调用成功，邀请邮件已发送 |
| `failed` | API 调用失败，可重试 |
| `rejected` | 管理员已拒绝 |
| `removed` | 已从测试组移除 |

## 安全说明

- `.env` 和 `.p8` 私钥文件已在 `.gitignore` 中排除，**请勿提交到版本库**
- 数据库文件 `data.db`（含 WAL 文件）同样被忽略，包含真实用户数据
- 生产环境请为 `SESSION_SECRET` 设置足够长的随机字符串
- `/api/invite` 限流：10 次 / 15 分钟；`/api/remove` 限流：5 次 / 15 分钟
- 生产环境建议通过反向代理（Nginx / Caddy）启用 HTTPS

## License

MIT
