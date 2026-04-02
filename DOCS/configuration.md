# 配置说明

## 1. 配置目标

`bt-mcp-local` 的所有运行参数都通过环境变量控制。推荐做法是在 `mcp/.env` 中维护，再由客户端在启动 MCP 时自动加载。

## 2. 推荐配置模板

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

## 3. 环境变量一览

| 变量名 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `BT_MCP_GATEWAY_BASE_URL` | 是 | 无 | 宝塔 sidecar 基础地址 |
| `BT_MCP_SIGN_PATH` | 是 | `/plugin` | 参与签名的请求路径 |
| `BT_MCP_KEY_ID` | 是 | 无 | 插件生成的 MCP 密钥 ID |
| `BT_MCP_KEY_SECRET` | 是 | 无 | 与密钥 ID 对应的 secret |
| `BT_MCP_TIMEOUT_MS` | 否 | `10000` | sidecar HTTP 请求超时 |
| `BT_MCP_WORKSPACE_ROOTS` | 是 | 无 | 允许读取的本地工作区根目录 |
| `BT_MCP_PROFILE` | 否 | `safe` | 工具暴露档位 |
| `BT_MCP_MAX_UPLOAD_BYTES` | 否 | `8388608` | 本地上传文件大小上限 |

## 4. 各配置项详细说明

### 4.1 `BT_MCP_GATEWAY_BASE_URL`

作用：

- 指向 sidecar 服务的基础地址
- 所有 MCP 工具最终都会通过这个地址访问服务端

示例：

```bash
BT_MCP_GATEWAY_BASE_URL=http://127.0.0.1:19527
```

建议：

- 如果 sidecar 部署在面板同机，优先使用本地回环地址
- 不建议随意暴露到公网

### 4.2 `BT_MCP_SIGN_PATH`

作用：

- 指定请求签名使用的 path
- 需要与 sidecar 端验签逻辑保持一致

默认值：

```bash
/plugin
```

如果插件侧没有修改签名路由，保持默认即可。

### 4.3 `BT_MCP_KEY_ID`

作用：

- 告诉插件本次请求使用哪一把 MCP 密钥

建议：

- 为 MCP 单独创建一把密钥
- 不要复用管理员用途的其他密钥

### 4.4 `BT_MCP_KEY_SECRET`

作用：

- 与 `BT_MCP_KEY_ID` 配套，用于本地生成签名

建议：

- 只保存在本地 `.env`
- 不要写入客户端规则文件
- 不要提交到 Git 仓库

### 4.5 `BT_MCP_TIMEOUT_MS`

作用：

- 控制本地 MCP 调用 sidecar 时的 HTTP 超时

默认值：

```bash
10000
```

建议：

- 轻量服务器上可从 `10000` 起步
- 若网络跨机房，适当增大到 `15000` 或 `20000`

### 4.6 `BT_MCP_WORKSPACE_ROOTS`

作用：

- 控制哪些本地目录允许被 MCP 工具访问

受影响工具：

- `bt_detect_project_type`
- `bt_recommend_stack`
- `bt_upload_artifact`

支持多路径，分隔符可为：

- 逗号
- 分号
- 换行

示例一：

```bash
BT_MCP_WORKSPACE_ROOTS=/Users/a/project-a,/Users/a/project-b
```

示例二：

```bash
BT_MCP_WORKSPACE_ROOTS=/Users/a/project-a;/Users/a/project-b
```

建议：

- 只填写需要让模型读取的项目目录
- 不要把整个用户目录直接加入白名单

### 4.7 `BT_MCP_PROFILE`

可选值：

- `safe`
- `dangerous`

说明：

- `safe`：默认档，只暴露安全工具
- `dangerous`：额外暴露删除、回滚等危险工具

建议：

- 生产环境默认使用 `safe`
- 仅在明确需要时临时切换为 `dangerous`

### 4.8 `BT_MCP_MAX_UPLOAD_BYTES`

作用：

- 限制 `bt_upload_artifact` 可上传的本地文件大小

默认值：

```bash
8388608
```

即约 8 MB。

建议：

- 轻量服务器保持默认值或适当上调
- 如果要上传更大构建产物，应确认带宽与 sidecar 处理能力

## 5. 读取顺序

服务启动时会按约定读取环境变量，通常优先来源如下：

1. 当前进程直接传入的环境变量
2. 当前目录下的 `.env`
3. 某些客户端声明的 `envFile`

实践上建议统一使用 `mcp/.env`，并让客户端在其 MCP 配置中显式加载。

## 6. 配置示例

### 6.1 单项目配置

```bash
BT_MCP_WORKSPACE_ROOTS=/Users/dev/work/my-site
BT_MCP_PROFILE=safe
```

适合：

- 单一仓库
- 日常开发部署

### 6.2 多项目配置

```bash
BT_MCP_WORKSPACE_ROOTS=/Users/dev/work/site-a,/Users/dev/work/site-b,/Users/dev/work/site-c
BT_MCP_PROFILE=safe
```

适合：

- 本地需要同时操作多个项目

### 6.3 临时高风险配置

```bash
BT_MCP_PROFILE=dangerous
```

注意：

仅改本地 profile 还不够，危险工具仍然需要：

1. 参数里传 `confirm_high_risk=true`
2. 插件侧高风险开关已开启

## 7. 配置排错

### 7.1 配置正确但依然提示验签失败

优先检查：

- `BT_MCP_KEY_ID` 是否匹配
- `BT_MCP_KEY_SECRET` 是否被复制错
- `BT_MCP_SIGN_PATH` 是否与插件端一致
- 本地时间是否明显偏移

### 7.2 项目检测总是报路径越界

说明：

- 传入的 `project_path` 或 `local_path` 不在 `BT_MCP_WORKSPACE_ROOTS` 范围内

处理：

- 把目标项目目录加入 `BT_MCP_WORKSPACE_ROOTS`
- 或改为在白名单范围内执行
