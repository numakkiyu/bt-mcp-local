# BT MCP Local

![Node.js >=20](https://img.shields.io/badge/node-%3E%3D20-339933?style=flat-square&logo=node.js&logoColor=white)
![MCP Transport stdio](https://img.shields.io/badge/mcp-stdio-0A7CFF?style=flat-square)
![Risk Profile safe by default](https://img.shields.io/badge/risk_profile-safe_default-2E8B57?style=flat-square)
![Platform BT Linux Panel](https://img.shields.io/badge/platform-BT%20Linux%20Panel-1677FF?style=flat-square)

`bt-mcp-local` 是运行在开发者本机的 `stdio MCP` 服务，用于把 Claude Code、Cursor、Codex 等客户端的部署指令，安全地转发到宝塔 Linux 面板插件 sidecar，再由插件调用宝塔内部能力完成站点部署、证书签发、日志读取和环境检查。

它不是原始面板 API 代理，也不是通用运维后门。这个服务只暴露一组经过约束的高层 `bt_*` 工具，用来让模型在可控范围内完成部署任务。

## 版本兼容

| 项目 | 版本要求 | 说明 |
| --- | --- | --- |
| Node.js | `>= 20` | 本地运行 `bt-mcp-local` |
| MCP Transport | `stdio` | 面向 Claude Code、Cursor、Codex 等客户端 |
| 宝塔面板 | Linux Panel | 当前文档面向 Linux 面板插件 |
| 风险档位 | `safe` / `dangerous` | 默认 `safe` |

## 配套插件

- [BT MCP Plugin](https://github.com/numakkiyu/bt-mcp-plugin)

## 适用场景

- 为 Claude Code、Codex、Cursor 提供直接操作宝塔 Linux 面板的能力
- 把“构建产物上传 + 站点发布 + 证书申请”串成标准流程
- 为轻量服务器提供比浏览器自动化更稳的部署链路
- 在默认安全模式下，屏蔽删除、回滚、删库等高风险能力

## 核心特性

- 标准 `stdio MCP` 服务，可被主流编码客户端直接接入
- 统一高层工具集，避免模型直接拼装原始面板接口
- 本地项目检测，自动识别静态站点、Laravel、Next.js、Nuxt、Python 等常见类型
- 工具分级暴露，默认仅开放 `safe` 工具
- 与宝塔插件侧密钥、签名、时间窗口和白名单路径联动
- 支持 Claude Code、Cursor、Codex 三类客户端模板
- 可独立打包为运行包和客户端资产包，便于开源发布

## 架构总览

```mermaid
flowchart LR
    A["AI Client\nClaude Code / Cursor / Codex"] --> B["bt-mcp-local\nstdio MCP server"]
    B --> C["BT Plugin Sidecar\nHTTP + Signature"]
    C --> D["BT Plugin\nPython main class"]
    D --> E["BT Linux Panel\nSites / SSL / Logs / Services"]
```

## 架构分层

| 层级 | 组件 | 主要职责 |
| --- | --- | --- |
| Client | Claude Code / Cursor / Codex | 发起 MCP 调用 |
| Local | `bt-mcp-local` | 工具编排、本地路径限制、签名转发 |
| Gateway | BT sidecar | 验签、路由、请求转发 |
| Server | BT plugin + panel | 站点、发布、证书、日志、软件环境能力 |

## 默认工作流

```mermaid
flowchart TD
    A["bt_get_panel_info"] --> B["bt_detect_project_type"]
    B --> C["bt_recommend_stack"]
    C --> D["bt_validate_deploy_target"]
    D --> E["bt_upload_artifact"]
    E --> F["bt_deploy_plan"]
    F --> G["bt_deploy_release"]
    G --> H["bt_issue_ssl_certificate"]
```

## 目录结构

```text
mcp/
├── src/                     # TypeScript 源码
├── dist/                    # 构建输出
├── templates/               # Claude / Cursor / Codex 接入模板
├── DOCS/                    # 技术文档与使用文档
├── releases/                # 打包输出
├── .env.example             # 环境变量模板
├── build-packages.sh        # 打包脚本
└── README.md                # 当前文档
```

## 快速开始

### 1. 环境要求

- Node.js 20 或更高版本
- 已安装 BT MCP 宝塔插件
- 已在插件中创建 MCP 专用密钥
- 已确认 sidecar 可访问

### 2. 安装依赖

```bash
cd /absolute/path/to/BT_MCP/mcp
npm install
cp .env.example .env
```

### 3. 填写 `.env`

最小可运行配置如下：

```bash
BT_MCP_GATEWAY_BASE_URL=http://127.0.0.1:19527
BT_MCP_SIGN_PATH=/plugin
BT_MCP_KEY_ID=key_xxxxxxxxxxxxxxxx
BT_MCP_KEY_SECRET=replace_with_real_secret
BT_MCP_TIMEOUT_MS=10000
BT_MCP_WORKSPACE_ROOTS=/absolute/path/to/your/project
BT_MCP_PROFILE=safe
BT_MCP_MAX_UPLOAD_BYTES=8388608
```

### 4. 检查并构建

```bash
npm run check
npm run build
```

### 5. 验证 MCP 初始化

```bash
npm run smoke:initialize
```

如果输出包含 `protocolVersion`、`tools`、`prompts`、`resources`，说明本地 MCP 服务本身已可正常初始化。

### 6. 启动服务

开发模式：

```bash
npm run dev
```

构建后运行：

```bash
npm run start
```

## 接入方式

### Claude Code

- 使用 `templates/claude/.mcp.json`
- 使用 `templates/claude/CLAUDE.md`
- 使用 `templates/claude/.claude/agents/`

### Cursor

- 使用 `templates/cursor/.cursor/mcp.json`
- 使用 `templates/cursor/.cursor/rules/bt-mcp.mdc`

### Codex

- 使用 `templates/codex/AGENTS.md`
- 在客户端里注册 `node dist/index.js` 作为 `stdio MCP`

详细接入步骤见：

- [接入Claude Code](./DOCS/claude-code.md)
- [接入Cursor](./DOCS/cursor.md)
- [接入Codex](./DOCS/codex.md)

## 工具分级

### Safe

默认暴露，适合日常部署：

- 面板状态读取
- 站点读取
- 项目识别
- 部署建议
- 目标校验
- 产物上传
- 发布计划
- 执行发布
- 申请免费证书
- 日志读取
- 软件环境读取

### Dangerous

默认关闭，仅在明确需要时打开：

- 删除站点
- 删除数据库
- 删除远端路径
- 回滚发布

危险工具需要三层同时放行：

1. 本地 `BT_MCP_PROFILE=dangerous`
2. 调用参数带上 `confirm_high_risk=true`
3. 宝塔插件后台开启对应高风险开关

## 推荐部署顺序

### 静态站点

1. 本地构建
2. 上传构建产物
3. 生成发布计划
4. 执行发布
5. 申请证书

### Laravel

1. 检测项目类型
2. 推荐 PHP 站点
3. 确认运行目录为 `/public`
4. 上传产物
5. 发布

### Next.js / Nuxt / Python

1. 检测项目类型
2. 优先采用 Docker 或受控运行时
3. 校验目标环境
4. 再执行后续部署

## 安全模型

```mermaid
flowchart TD
    A["Client requests a tool"] --> B{"Tool risk level"}
    B -->|safe| C["Call allowed if key and signature are valid"]
    B -->|dangerous| D{"Local profile = dangerous?"}
    D -->|No| X["Reject"]
    D -->|Yes| E{"confirm_high_risk = true?"}
    E -->|No| X
    E -->|Yes| F{"Plugin switch enabled?"}
    F -->|No| X
    F -->|Yes| C
```

安全边界包括：

- 本地工作区根目录限制
- 上传文件大小限制
- sidecar 密钥签名校验
- 插件端时间窗口校验
- 插件端白名单路径限制
- 高风险工具三层确认

详细说明见 [DOCS/security.md](./DOCS/security.md)。

## 打包输出

```bash
npm run package:all
```

输出位于 `releases/`：

- `bt-mcp-local-server-v<version>.zip`
- `bt-mcp-client-assets-v<version>.zip`
- `SHA256SUMS.txt`

详细说明见 [DOCS/packaging.md](./DOCS/packaging.md)。

## 常见问题

### 1. 启动时报缺少环境变量

先检查：

- `mcp/.env` 是否存在
- 变量名是否拼写正确
- 客户端是否正确加载了 `envFile`

### 2. 能初始化，但工具调用失败

优先排查：

1. `BT_MCP_GATEWAY_BASE_URL` 是否正确
2. 插件 sidecar 是否启动
3. `BT_MCP_KEY_ID` 和 `BT_MCP_KEY_SECRET` 是否与插件一致
4. 插件端是否已配置 MCP 密钥

### 3. 本地文件无法上传

通常是以下原因：

- 文件不在 `BT_MCP_WORKSPACE_ROOTS` 内
- 文件超过 `BT_MCP_MAX_UPLOAD_BYTES`
- 传入的是目录而不是文件

### 4. 模型无法调用危险工具

需要同时满足：

- 本地 profile 改成 `dangerous`
- 调用参数里显式传 `confirm_high_risk=true`
- 插件里开启对应危险功能

## 文档索引

- [DOCS/README.md](./DOCS/README.md)
- [DOCS/architecture.md](./DOCS/architecture.md)
- [DOCS/installation.md](./DOCS/installation.md)
- [DOCS/configuration.md](./DOCS/configuration.md)
- [DOCS/tool-reference.md](./DOCS/tool-reference.md)
- [DOCS/claude-code.md](./DOCS/claude-code.md)
- [DOCS/cursor.md](./DOCS/cursor.md)
- [DOCS/codex.md](./DOCS/codex.md)
- [DOCS/packaging.md](./DOCS/packaging.md)
- [DOCS/security.md](./DOCS/security.md)

## 开发与维护

常用命令：

```bash
npm run check
npm run build
npm run dev
npm run start
npm run smoke:initialize
npm run package:all
```

发布前建议执行：

```bash
npm run check
npm run build
npm run smoke:initialize
npm run package:all
```

## 说明

当前 `mcp/` 文档以“本地 MCP 服务”视角编写。宝塔插件本体、面板 UI、sidecar 进程管理和高风险开关的说明，建议在仓库根目录或 `plugin/` 文档中单独维护，避免混淆本地端和服务器端职责。
