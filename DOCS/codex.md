# Codex 接入

## 1. 目标

本文说明如何在 Codex 中接入 `bt-mcp-local`，并通过 `AGENTS.md` 建立统一的部署工具链和安全约束。

## 2. 推荐文件

Codex 侧建议使用：

- `AGENTS.md`
- 本地 MCP server 配置

模板位置：

- `mcp/templates/codex/AGENTS.md`

## 3. 接入结构

```text
your-project/
├── AGENTS.md
└── mcp/
    ├── dist/
    └── .env
```

## 4. 接入步骤

### 第一步：构建 MCP 服务

```bash
cd mcp
npm install
cp .env.example .env
npm run build
```

### 第二步：合并 `AGENTS.md`

把 `mcp/templates/codex/AGENTS.md` 的内容合并到目标仓库的 `AGENTS.md` 中。

建议保留以下核心约束：

- 优先使用 `bt_*` 高层工具
- 保持固定部署顺序
- 危险工具必须显式确认
- 本地文件读取只能在工作区范围内进行

### 第三步：注册 MCP 服务

Codex 侧需要把本地 server 注册为 `stdio MCP`：

```text
command: node
args: /absolute/path/to/mcp/dist/index.js
```

如果客户端支持附加环境变量或读取 `.env`，应保证以下值已可用：

- `BT_MCP_GATEWAY_BASE_URL`
- `BT_MCP_KEY_ID`
- `BT_MCP_KEY_SECRET`
- `BT_MCP_WORKSPACE_ROOTS`

## 5. 推荐工作方式

```mermaid
flowchart TD
    A["Codex reads AGENTS.md"] --> B["Codex understands deployment rules"]
    B --> C["Codex calls bt_* MCP tools"]
    C --> D["bt-mcp-local forwards to BT plugin sidecar"]
    D --> E["Codex returns deployment result"]
```

## 6. 为什么 Codex 不单独维护 subagent 文件

Codex 这边更适合用两层约束：

1. 仓库级规则
2. MCP 工具集

原因是：

- `AGENTS.md` 已足够表达顺序和风险约束
- `bt_*` 工具已经把实际能力面收窄
- 不需要再额外引入一套 Claude 风格的 agent 文件

## 7. 验证

接入后，建议先执行下面三步：

1. `bt_get_panel_info`
2. `bt_detect_project_type`
3. `bt_validate_deploy_target`

如果这三步通过，再继续：

4. `bt_upload_artifact`
5. `bt_deploy_plan`
6. `bt_deploy_release`

## 8. 常见问题

### 8.1 Codex 能读取规则，但调用不到 MCP

通常是 MCP server 没有注册成功，检查：

- `node` 路径是否可用
- `dist/index.js` 是否存在
- 环境变量是否已传入

### 8.2 Codex 能调用 MCP，但路径越界

说明：

- 要读取的项目目录不在 `BT_MCP_WORKSPACE_ROOTS` 中

处理：

- 把目标仓库绝对路径加入工作区白名单

### 8.3 Codex 尝试调用危险工具失败

这是预期行为。危险工具需要：

1. 本地 `BT_MCP_PROFILE=dangerous`
2. 参数带 `confirm_high_risk=true`
3. 插件侧对应开关已开启
