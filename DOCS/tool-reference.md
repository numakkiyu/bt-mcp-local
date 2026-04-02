# 工具参考

## 1. 说明

所有工具统一以 `bt_` 开头，分为两类：

- `safe`
- `dangerous`

推荐部署顺序如下：

```mermaid
flowchart LR
    A["bt_get_panel_info"] --> B["bt_detect_project_type"]
    B --> C["bt_recommend_stack"]
    C --> D["bt_validate_deploy_target"]
    D --> E["bt_upload_artifact"]
    E --> F["bt_deploy_plan"]
    F --> G["bt_deploy_release"]
    G --> H["bt_issue_ssl_certificate"]
```

## 2. Safe 工具

### 2.1 `bt_get_panel_info`

用途：

- 读取插件状态
- 读取 sidecar 状态
- 读取权限摘要

适合：

- 每次部署前先确认系统状态

### 2.2 `bt_list_sites`

用途：

- 分页读取站点列表

常用参数：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `search` | `string` | 站点名或备注关键词 |
| `limit` | `number` | 返回数量 |
| `page` | `number` | 页码 |

### 2.3 `bt_get_site`

用途：

- 读取单个站点详情

至少传入其一：

- `site_id`
- `site_name`

### 2.4 `bt_detect_project_type`

用途：

- 检测本地项目语言和框架
- 推断可能的部署方式
- 给出输出目录候选

常见识别结果：

- 静态站点
- Laravel
- React / Vite
- Next.js
- Nuxt
- Python Web

### 2.5 `bt_recommend_stack`

用途：

- 根据项目结构推荐宝塔部署方式

典型推荐结果：

| 项目类型 | 推荐方式 |
| --- | --- |
| 静态站点 | `static` |
| Laravel | `php` |
| Next.js | `docker` 或受控 Node 运行时 |
| Nuxt | `docker` |
| Python Web | `docker` 或反向代理 |

### 2.6 `bt_validate_deploy_target`

用途：

- 校验 sidecar 是否存活
- 校验面板 API key 是否配置
- 校验目标站点是否存在
- 返回推荐模式和检查结果

这一步不应跳过，因为它负责把“本地判断”与“服务端可执行状态”对齐。

### 2.7 `bt_create_site`

用途：

- 创建站点

默认行为：

- 不自动建库
- 不自动建 FTP

常见参数：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| `domain` | `string` | 主域名 |
| `site_name` | `string` | 站点名，默认等于域名 |
| `path` | `string` | 站点目录 |
| `project_type` | `string` | `PHP` 或 `HTML` 等 |
| `version` | `string` | PHP 版本编号 |

### 2.8 `bt_bind_domain`

用途：

- 为已有站点添加额外域名

### 2.9 `bt_upload_artifact`

用途：

- 上传本地构建产物到插件 `artifacts` 目录

限制：

- 本地文件必须位于 `BT_MCP_WORKSPACE_ROOTS`
- 文件不能超过 `BT_MCP_MAX_UPLOAD_BYTES`
- 上传对象必须是文件，不能是目录

### 2.10 `bt_deploy_plan`

用途：

- 根据站点名、产物路径、运行目录生成发布计划

特点：

- 不切换线上版本
- 适合客户端先解释再执行

### 2.11 `bt_deploy_release`

用途：

- 执行真实发布
- 切换 `current` 链接

### 2.12 `bt_list_deployments`

用途：

- 查询发布记录
- 查询回滚记录

适合：

- 排查最近一次部署是否成功
- 做线上异常回溯

### 2.13 `bt_issue_ssl_certificate`

用途：

- 为指定站点申请免费证书

注意：

- 一般要求域名已正确解析
- 插件端必须允许该证书申请流程

### 2.14 `bt_reload_service`

用途：

- 安全重载 Web 或 PHP 服务

说明：

- 不是危险的硬重启
- 常用于 `web`、`nginx`、`apache`、`php`

### 2.15 `bt_read_remote_file`

用途：

- 读取远端文本文件

注意：

- 只能访问插件 allowlist 允许的目录

### 2.16 `bt_write_remote_file`

用途：

- 写入远端文本文件

适合：

- 受控范围内的配置写入

### 2.17 `bt_tail_logs`

用途：

- 读取插件审计日志
- 读取 allowlist 允许的其他日志尾部

适合：

- 线上异常排查
- 部署结果核查

### 2.18 `bt_list_databases`

用途：

- 分页读取数据库列表

### 2.19 `bt_get_database_connection_info`

用途：

- 获取数据库连接信息

注意：

- 返回结果可能包含密码
- 客户端不应把该信息随意传播到日志或公开输出

### 2.20 `bt_list_software`

用途：

- 查询软件环境信息
- 确认 Nginx、Apache、PHP、MySQL 等是否就绪

## 3. Dangerous 工具

### 3.1 `bt_delete_site`

用途：

- 删除站点
- 可选删除站点目录、FTP、数据库

### 3.2 `bt_delete_database`

用途：

- 删除数据库

### 3.3 `bt_delete_remote_path`

用途：

- 删除远端文件或目录

### 3.4 `bt_rollback_release`

用途：

- 把 `current` 切回历史 release

## 4. 危险工具调用要求

调用 `dangerous` 工具前，必须同时满足：

1. 本地环境变量 `BT_MCP_PROFILE=dangerous`
2. 请求参数中显式传入 `confirm_high_risk=true`
3. 宝塔插件界面中对应高风险功能已开启

缺一不可。

## 5. 推荐使用模式

### 5.1 标准部署

1. `bt_get_panel_info`
2. `bt_detect_project_type`
3. `bt_recommend_stack`
4. `bt_validate_deploy_target`
5. `bt_upload_artifact`
6. `bt_deploy_plan`
7. `bt_deploy_release`
8. `bt_issue_ssl_certificate`

### 5.2 故障排查

1. `bt_get_panel_info`
2. `bt_list_deployments`
3. `bt_tail_logs`
4. `bt_read_remote_file`

在没有日志和状态证据之前，不建议直接进入回滚。

## 6. 参数使用建议

### 6.1 `site_id` 与 `site_name`

如果工具支持两者之一：

- 已知 ID 时优先传 `site_id`
- 不确定 ID 时先通过 `bt_list_sites` 查询

### 6.2 `project_path` 与 `local_path`

传入这类本地路径时：

- 使用绝对路径更稳
- 必须位于 `BT_MCP_WORKSPACE_ROOTS` 之内

### 6.3 `runtime_path`

常见值：

| 场景 | 建议值 |
| --- | --- |
| 普通静态站点 | `/` |
| Laravel | `/public` |
| 其他项目 | 根据推荐结果决定 |

## 7. 返回结果处理建议

- `structuredContent` 适合客户端做程序化判断
- `content.text` 适合直接给模型阅读
- 涉及密码、连接串或证书信息时，建议最小化输出
