# Cursor 接入

## 1. 目标

本文说明如何在 Cursor 中注册 `bt-mcp-local`，并用规则文件约束 Cursor 在宝塔任务中优先走 `bt_*` 高层工具。

## 2. 需要的文件

- `.cursor/mcp.json`
- `.cursor/rules/bt-mcp.mdc`

模板位置：

- `mcp/templates/cursor/`

## 3. 接入结构

```text
your-project/
├── .cursor/
│   ├── mcp.json
│   └── rules/
│       └── bt-mcp.mdc
└── mcp/
    ├── dist/
    └── .env
```

## 4. 接入步骤

### 第一步：准备本地 MCP 服务

```bash
cd mcp
npm install
cp .env.example .env
npm run build
```

### 第二步：复制 Cursor 模板

复制：

- `mcp/templates/cursor/.cursor/mcp.json`
- `mcp/templates/cursor/.cursor/rules/bt-mcp.mdc`

### 第三步：核对 `mcp.json`

模板内容示例：

```json
{
  "mcpServers": {
    "bt-mcp-local": {
      "type": "stdio",
      "command": "node",
      "args": ["${workspaceFolder}/mcp/dist/index.js"],
      "envFile": "${workspaceFolder}/mcp/.env"
    }
  }
}
```

关键点：

- 使用 `stdio`
- 指向 `dist/index.js`
- 自动加载 `${workspaceFolder}/mcp/.env`

若目录结构不同，需要同步修改路径配置。

## 5. 规则文件的作用

`bt-mcp.mdc` 负责：

- 指定站点部署的固定步骤
- 要求优先使用 `bt_*` 高层工具
- 限制删除、回滚、删库等高风险行为

建议保持：

```yaml
alwaysApply: true
```

这样 Cursor 在宝塔任务里不会轻易偏离既定流程。

## 6. 推荐使用方式

```mermaid
flowchart TD
    A["Open project in Cursor"] --> B["Cursor loads .cursor/mcp.json"]
    B --> C["Cursor starts bt-mcp-local"]
    C --> D["Rule file constrains deployment behavior"]
    D --> E["Cursor calls bt_* tools"]
```

## 7. 推荐验证步骤

接入完成后，建议先执行以下三项验证：

1. 读取 `bt_get_panel_info`
2. 调用 `bt_detect_project_type`
3. 调用 `bt_validate_deploy_target`

确认三个结果都正常，再继续做：

- 上传产物
- 生成发布计划
- 执行发布

## 8. 常见问题

### 8.1 Cursor 没有启动 MCP

优先检查：

- `.cursor/mcp.json` 是否位于仓库根目录
- `args` 路径是否正确
- `dist/index.js` 是否已经构建

### 8.2 环境变量没有生效

优先检查：

- `envFile` 是否指向 `${workspaceFolder}/mcp/.env`
- `.env` 是否真的存在
- `.env` 中是否包含必要字段

### 8.3 Cursor 还是在写原始面板接口

说明：

- 规则文件没有生效，或者被其他规则覆盖

处理：

- 保持 `bt-mcp.mdc` 为 `alwaysApply`
- 不要再写一份与之冲突的部署规则
