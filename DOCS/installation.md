# 安装与启动

## 1. 安装前检查

开始之前，请确认下面四项已经就绪：

| 项目 | 要求 |
| --- | --- |
| Node.js | `>= 20` |
| 宝塔插件 | 已安装 BT MCP 插件 |
| MCP 密钥 | 已在插件中创建 `key_id` 和 `secret` |
| Sidecar | 已在服务器端正常运行并可访问 |

## 2. 安装流程

```mermaid
flowchart TD
    A["Clone repository"] --> B["cd mcp"]
    B --> C["npm install"]
    C --> D["cp .env.example .env"]
    D --> E["Fill real config"]
    E --> F["npm run check"]
    F --> G["npm run build"]
    G --> H["npm run smoke:initialize"]
```

## 3. 安装依赖

```bash
cd /absolute/path/to/BT_MCP/mcp
npm install
```

## 4. 初始化配置

复制示例配置：

```bash
cp .env.example .env
```

建议优先修改下面几项：

- `BT_MCP_GATEWAY_BASE_URL`
- `BT_MCP_KEY_ID`
- `BT_MCP_KEY_SECRET`
- `BT_MCP_WORKSPACE_ROOTS`
- `BT_MCP_PROFILE`

示例：

```bash
BT_MCP_GATEWAY_BASE_URL=http://127.0.0.1:19527
BT_MCP_SIGN_PATH=/plugin
BT_MCP_KEY_ID=key_xxxxxxxxxxxxxxxx
BT_MCP_KEY_SECRET=replace_with_real_secret
BT_MCP_TIMEOUT_MS=10000
BT_MCP_WORKSPACE_ROOTS=/Users/yourname/work/project-a
BT_MCP_PROFILE=safe
BT_MCP_MAX_UPLOAD_BYTES=8388608
```

## 5. 类型检查与构建

```bash
npm run check
npm run build
```

用途说明：

- `npm run check`：只做 TypeScript 类型检查
- `npm run build`：把 `src/` 构建到 `dist/`

## 6. 初始化验证

执行：

```bash
npm run smoke:initialize
```

预期结果：

- 输出一段 JSON-RPC 初始化响应
- 响应中包含 `protocolVersion`
- 响应中包含 `tools`、`prompts`、`resources` 能力声明

这一步只验证 MCP 服务本身是否可正常初始化，不会真正调用宝塔 sidecar。

## 7. 启动方式

### 7.1 开发模式

适合改代码时使用：

```bash
npm run dev
```

### 7.2 构建后运行

适合客户端正式接入：

```bash
npm run start
```

对应的实际启动入口是：

```bash
node dist/index.js
```

## 8. 与客户端一起使用

启动 `bt-mcp-local` 的常见方式不是手工常驻执行，而是让 MCP 客户端按需拉起它。

例如：

- Claude Code 通过 `.mcp.json` 拉起
- Cursor 通过 `.cursor/mcp.json` 拉起
- Codex 通过客户端 MCP 配置拉起

因此正式环境下一般需要保证：

1. `dist/index.js` 已构建
2. `.env` 已填写
3. 客户端指向的路径与当前仓库一致

## 9. 启动成功后的验证顺序

建议按以下顺序做联调：

1. `npm run smoke:initialize`
2. 客户端侧执行 `initialize`
3. 调用 `bt_get_panel_info`
4. 调用 `bt_detect_project_type`
5. 调用 `bt_validate_deploy_target`

如果 `bt_get_panel_info` 失败，优先不要继续调部署工具。

## 10. 常见错误与处理

### 10.1 缺少环境变量

典型报错：

```text
Missing required environment variable: BT_MCP_GATEWAY_BASE_URL
```

处理方法：

1. 确认 `mcp/.env` 存在
2. 确认客户端已加载 `.env`
3. 确认没有把变量写到错误目录

### 10.2 客户端能连上 MCP，但工具调用失败

优先排查：

1. `BT_MCP_GATEWAY_BASE_URL` 是否正确
2. sidecar 是否真的在监听
3. `BT_MCP_KEY_ID` / `BT_MCP_KEY_SECRET` 是否与插件一致
4. 插件中该密钥是否处于启用状态

### 10.3 上传本地文件失败

常见原因：

- 文件不在 `BT_MCP_WORKSPACE_ROOTS` 范围内
- 文件大小超限
- 上传路径传成了目录而不是文件

### 10.4 客户端报找不到 `dist/index.js`

说明构建产物不存在，执行：

```bash
npm run build
```

然后再次检查客户端配置里的路径。
