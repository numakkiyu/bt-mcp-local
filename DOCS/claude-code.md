# Claude Code 接入

## 1. 目标

本文说明如何将 `bt-mcp-local` 接入 Claude Code，并在仓库内建立统一的宝塔部署规则。

## 2. 需要的文件

建议使用以下项目级文件：

- `.mcp.json`
- `CLAUDE.md`
- `.claude/agents/bt-deploy-planner.md`
- `.claude/agents/bt-release-guard.md`

模板目录：

- `mcp/templates/claude/`

## 3. 接入结构

```text
your-project/
├── .mcp.json
├── CLAUDE.md
├── .claude/
│   └── agents/
│       ├── bt-deploy-planner.md
│       └── bt-release-guard.md
└── mcp/
    ├── dist/
    └── .env
```

## 4. 接入步骤

### 第一步：构建本地 MCP 服务

```bash
cd mcp
npm install
cp .env.example .env
npm run build
```

### 第二步：复制 Claude 模板

把以下文件复制到目标仓库：

- `mcp/templates/claude/.mcp.json`
- `mcp/templates/claude/CLAUDE.md`
- `mcp/templates/claude/.claude/agents/`

### 第三步：检查 `.mcp.json`

模板内容会以项目级方式注册 `bt-mcp-local`：

```json
{
  "mcpServers": {
    "bt-mcp-local": {
      "command": "node",
      "args": ["./mcp/dist/index.js"]
    }
  }
}
```

若 `mcp/` 目录不在仓库根目录，应将路径改为实际位置。

## 5. 每个文件的作用

### 5.1 `.mcp.json`

作用：

- 告诉 Claude Code 如何启动本地 MCP 服务

### 5.2 `CLAUDE.md`

作用：

- 固定宝塔部署的优先调用顺序
- 约束危险操作必须显式确认
- 约束 Claude 优先使用 `bt_*` 高层工具

### 5.3 `bt-deploy-planner.md`

作用：

- 负责标准部署
- 负责项目检测、方案推荐、目标校验、上传和发布

适用场景：

- 新站点上线
- 已有站点更新

### 5.4 `bt-release-guard.md`

作用：

- 负责发布异常和运行时问题排查
- 强制先读状态、发布记录和日志，再给出结论

适用场景：

- 502
- 白屏
- 证书失败
- 发布后站点不可用

## 6. 推荐工作方式

```mermaid
flowchart TD
    A["User asks Claude to deploy"] --> B["Claude follows CLAUDE.md"]
    B --> C["Use bt-deploy-planner"]
    C --> D["Call bt_* tools in standard order"]
    D --> E["Return deployment result"]
```

发生异常时：

```mermaid
flowchart TD
    A["User reports deployment issue"] --> B["Use bt-release-guard"]
    B --> C["Read panel status"]
    C --> D["Read deployment records"]
    D --> E["Read logs and config"]
    E --> F["Return evidence-based diagnosis"]
```

## 7. 常见改法

### 7.1 只保留项目级 Claude 规则

如果仓库已经有自己的 `CLAUDE.md`，建议把 BT MCP 规则合并进去，而不是重复维护两份互相冲突的规则。

### 7.2 agent 文件要不要改名字

可以改，但建议保留当前命名，因为它们的职责边界已经很清楚：

- `bt-deploy-planner`
- `bt-release-guard`

### 7.3 是否允许 Claude 直接使用危险工具

不建议。

推荐策略：

- 默认仅开放 `safe` 工具给 Claude
- 危险工具只在明确人工确认时开放

## 8. 接入完成后的验证

建议按以下顺序执行验证：

1. `bt_get_panel_info`
2. `bt_detect_project_type`
3. `bt_validate_deploy_target`

如果前三步正常，再让它执行上传与发布。
