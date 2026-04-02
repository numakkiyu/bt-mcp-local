# 打包与发布

## 1. 目标

`mcp/` 子项目被设计成可以独立打包和发布，方便：

- 仓库内联调
- GitHub Release 分发
- 用户只下载运行包或只下载客户端资产包

## 2. 产物类型

当前打包输出分为两类：

### 2.1 服务端运行包

适用对象：

- 需要直接运行 `bt-mcp-local` 的开发者或团队

包含内容：

- `dist/`
- `README.md`
- `DOCS/`
- `.env.example`
- 运行所需元数据文件

### 2.2 客户端接入资产包

适用对象：

- 只想把 Claude、Cursor、Codex 模板接入到自己项目的人

包含内容：

- Claude 模板
- Cursor 模板
- Codex 模板
- `DOCS/`
- `.env.example`

## 3. 打包流程

```mermaid
flowchart TD
    A["Run npm run package:all"] --> B["Execute build-packages.sh"]
    B --> C["Prepare temporary package directories"]
    C --> D["Copy dist / docs / templates"]
    D --> E["Generate zip archives"]
    E --> F["Generate SHA256SUMS.txt"]
```

## 4. 打包命令

```bash
cd /absolute/path/to/BT_MCP/mcp
npm run package:all
```

或直接：

```bash
./build-packages.sh
```

## 5. 输出目录

输出位于：

```text
mcp/releases/
```

典型文件：

- `bt-mcp-local-server-v0.2.0.zip`
- `bt-mcp-client-assets-v0.2.0.zip`
- `SHA256SUMS.txt`

## 6. GitHub Release 建议

发布时建议一并上传：

1. `bt-mcp-local-server-v<version>.zip`
2. `bt-mcp-client-assets-v<version>.zip`
3. `SHA256SUMS.txt`
4. 当前版本更新说明

Release 说明建议包含：

- 本次新增工具或行为变化
- 是否变更环境变量
- 是否变更客户端模板
- 是否变更高风险工具策略

## 7. 发布前检查清单

建议每次发布前执行：

```bash
npm run check
npm run build
npm run smoke:initialize
npm run package:all
```

同时人工确认：

- `README.md` 已更新
- `DOCS/` 已同步
- `templates/` 与当前实现一致
- 版本号已正确变更

## 8. 版本管理建议

建议遵循以下规则：

- 新增工具或新增环境变量：提高次版本号
- 修复文档或轻微兼容性问题：提高补丁号
- 改动危险工具策略或不兼容配置：提高主版本号

## 9. 开源发布建议

如果作为 GitHub 开源项目发布，建议仓库根目录再补齐：

- License
- Changelog
- Security policy
- Issue template
- Pull request template

`mcp/` 当前文档已经适合作为子项目发布说明，但仓库级开源治理文件仍建议单独维护。
