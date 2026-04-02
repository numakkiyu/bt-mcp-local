# 安全与风险控制

## 1. 设计目标

`bt-mcp-local` 的目标不是“让模型获得一切服务器权限”，而是让模型在受控边界内完成部署工作。

系统的核心原则是：

- 只暴露必要能力
- 明确区分安全工具和危险工具
- 同时约束本地端和服务端
- 默认拒绝高风险动作

## 2. 安全边界总览

```mermaid
flowchart TD
    A["Local client request"] --> B["Workspace path restriction"]
    B --> C["Upload size restriction"]
    C --> D["Signed HTTP request"]
    D --> E["Key / timestamp / signature verification"]
    E --> F["Plugin-side allowlist"]
    F --> G["Risk switch verification"]
    G --> H["BT panel action"]
```

## 3. 本地端限制

### 3.1 工作区限制

本地文件读取受到 `BT_MCP_WORKSPACE_ROOTS` 限制。

受影响工具：

- `bt_detect_project_type`
- `bt_recommend_stack`
- `bt_upload_artifact`

作用：

- 防止模型读取任意本地目录
- 防止误上传工作区外文件

### 3.2 上传大小限制

上传文件受到 `BT_MCP_MAX_UPLOAD_BYTES` 限制。

作用：

- 避免轻量服务器和 sidecar 被超大文件压垮
- 降低误上传大体积构建目录的风险

## 4. 传输链路限制

### 4.1 密钥标识

每次请求都需要带：

- `X-BT-MCP-KEY`

### 4.2 时间戳

每次请求都需要带：

- `X-BT-MCP-TIMESTAMP`

作用：

- 限制重放攻击窗口

### 4.3 签名

每次请求都需要带：

- `X-BT-MCP-SIGNATURE`

作用：

- 保证请求来源可信
- 防止中途篡改 payload

## 5. 服务端限制

### 5.1 Sidecar 验签

sidecar 负责：

- 校验 key 是否存在
- 校验时间戳是否在允许窗口内
- 校验签名是否匹配

只有三项全部通过，请求才会继续进入插件主逻辑。

### 5.2 白名单路径

即使 MCP 工具允许读写远端文件，最终仍受插件 allowlist 限制。

作用：

- 防止模型任意读写系统关键路径
- 防止误删非受控目录

## 6. 高风险工具控制

危险工具不是仅靠“模型自觉”控制，而是三层同时限制。

```mermaid
flowchart TD
    A["Dangerous tool request"] --> B{"BT_MCP_PROFILE=dangerous"}
    B -->|No| X["Reject"]
    B -->|Yes| C{"confirm_high_risk=true"}
    C -->|No| X
    C -->|Yes| D{"Plugin high-risk switch enabled"}
    D -->|No| X
    D -->|Yes| E["Allow execution"]
```

必须同时满足：

1. 本地 `BT_MCP_PROFILE=dangerous`
2. 调用参数 `confirm_high_risk=true`
3. 插件中对应危险功能开关已启用

## 7. 为什么采用三层确认

原因如下：

- 防止模型误调用危险接口
- 防止本地配置被误切成危险模式后直接失控
- 防止插件端全量开放导致任何客户端都能调用危险行为

## 8. 生产环境建议

推荐做法：

- 为 MCP 单独创建密钥，不与管理员日常操作共用
- 生产环境默认使用 `safe`
- 危险功能开关默认关闭
- 定期轮换 `BT_MCP_KEY_SECRET`
- 仅把需要操作的项目目录加入 `BT_MCP_WORKSPACE_ROOTS`

不推荐做法：

- 把整个用户主目录设为工作区根
- 长期开启 `dangerous`
- 使用管理员通用密钥作为 MCP 密钥

## 9. 日志与审计建议

建议至少记录：

- 哪个客户端发起操作
- 调用了哪个 `bt_*` 工具
- 调用时间
- 目标站点
- 是否属于危险工具
- 是否执行成功

这样在出现线上问题时，可以快速追溯是谁、在什么时候、通过哪条链路触发了操作。

## 10. 安全结论

`bt-mcp-local` 的安全性，不来自“模型很聪明”，而来自：

- 工具面收窄
- 本地路径限制
- 上传大小限制
- 签名认证
- 插件 allowlist
- 高风险三层确认

这也是它比纯浏览器自动化更适合长期生产接入的核心原因。
