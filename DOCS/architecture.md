# 架构说明

## 1. 文档目标

本文说明 `bt-mcp-local` 的系统结构、调用方向、职责边界和风险控制位置，用于帮助开发者在阅读源码或部署系统前先建立整体认识。

## 2. 系统角色

`bt-mcp-local` 所在体系一共包含四层：

1. AI 客户端
2. 本地 MCP 服务
3. 宝塔插件 sidecar
4. 宝塔插件主逻辑和面板内部能力

```mermaid
flowchart LR
    A["AI Client\nClaude Code / Cursor / Codex"] --> B["Local MCP\nbt-mcp-local"]
    B --> C["BT Sidecar\nSigned HTTP"]
    C --> D["BT Plugin\nPython"]
    D --> E["BT Panel Internal Capabilities"]
```

## 3. 调用链

一次标准调用的路径如下：

```mermaid
sequenceDiagram
    participant Client as AI Client
    participant MCP as bt-mcp-local
    participant Sidecar as BT Sidecar
    participant Plugin as BT Plugin
    participant Panel as BT Panel

    Client->>MCP: MCP tools/call
    MCP->>MCP: Validate local input and workspace scope
    MCP->>Sidecar: Signed HTTP request
    Sidecar->>Sidecar: Verify key, timestamp, signature
    Sidecar->>Plugin: Route request
    Plugin->>Panel: Execute BT action
    Panel-->>Plugin: Result
    Plugin-->>Sidecar: JSON payload
    Sidecar-->>MCP: HTTP response
    MCP-->>Client: MCP tool result
```

## 4. 设计目标

`bt-mcp-local` 的设计目标如下：

- 客户端只看到少量高层工具
- 本地端只负责项目判断、参数整理和签名转发
- sidecar 只负责认证和路由
- 插件只负责实际调用面板能力

## 5. 组件职责

### 5.1 AI 客户端

负责：

- 发起 MCP 调用
- 读取 prompt、resource、tool schema
- 按仓库规则决定调用顺序

不负责：

- 直接拼装宝塔原始接口
- 绕过 `bt_*` 高层工具

### 5.2 本地 MCP 服务

源码位置：

- `src/server/`
- `src/tools/`
- `src/prompts/`
- `src/resources/`
- `src/utils/`

负责：

- 实现 `stdio MCP`
- 暴露工具、prompt、resource
- 检查本地工作区范围
- 检查上传文件大小
- 检测项目类型并推荐部署模式
- 将请求签名后转发给 sidecar

不负责：

- 直接管理宝塔面板进程
- 绕过插件直接操作服务器

### 5.3 宝塔插件 sidecar

默认地址示例：

- `http://127.0.0.1:19527`

负责：

- 验证 `X-BT-MCP-KEY`
- 验证 `X-BT-MCP-TIMESTAMP`
- 验证 `X-BT-MCP-SIGNATURE`
- 统一把请求转交给插件主逻辑

### 5.4 宝塔插件

负责：

- 站点管理
- 发布流程管理
- 免费证书申请
- 日志读取
- 软件环境读取
- 高风险功能开关控制

## 6. 数据边界

```mermaid
flowchart TD
    A["Local project files"] --> B["Workspace root filter"]
    B --> C["bt-mcp-local"]
    C --> D["Signed request body"]
    D --> E["BT sidecar"]
    E --> F["Plugin allowlist / risk switch"]
    F --> G["BT panel capability"]
```

关键边界如下：

- 本地文件读取受 `BT_MCP_WORKSPACE_ROOTS` 限制
- 本地上传受 `BT_MCP_MAX_UPLOAD_BYTES` 限制
- 远端文件读写受插件 allowlist 限制
- 危险工具受本地 profile 和插件开关双重限制

## 7. 工具分层设计

### 7.1 Safe 工具

面向正常部署和排障，默认暴露：

- 状态读取
- 站点读取
- 项目检测
- 方案推荐
- 目标校验
- 上传产物
- 发布计划
- 执行发布
- 申请证书
- 安全重载
- 日志读取

### 7.2 Dangerous 工具

默认不暴露：

- 删除站点
- 删除数据库
- 删除远端路径
- 回滚发布

这些工具必须经过明确放行，因为它们会改变线上状态，且具有不可逆风险。

## 8. 标准部署链路

```mermaid
flowchart TD
    A["Read panel status"] --> B["Detect local project"]
    B --> C["Recommend deployment stack"]
    C --> D["Validate deployment target"]
    D --> E{"Site exists?"}
    E -->|No| F["Create site"]
    E -->|Yes| G["Upload artifact"]
    F --> G
    G --> H["Generate release plan"]
    H --> I["Execute release"]
    I --> J["Issue SSL certificate"]
```

该链路的特点如下：

- 先检测项目，避免一开始就选错部署方式
- 先验证面板和 sidecar 状态，避免发布中途才发现配置缺失
- 先计划再执行，便于客户端给出更清晰的解释

## 9. 代码入口

如需阅读源码，建议按下面顺序进行：

1. `src/index.ts`
2. `src/server/app.ts`
3. `src/tools/index.ts`
4. `src/clients/btPluginClient.ts`
5. `src/utils/localProject.ts`
6. `src/prompts/index.ts`
7. `src/resources/index.ts`

## 10. 设计结论

`bt-mcp-local` 的核心价值不在“多一个代理层”，而在于：

- 让模型只能看到有限且清晰的工具面
- 把部署判断和面板调用分成两个阶段
- 用签名、白名单、risk profile 限制潜在误操作
- 为开源接入提供统一的客户端模板和文档
