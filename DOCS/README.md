# BT MCP 文档索引

本文档集面向 `mcp/` 子项目，覆盖本地 MCP 服务的架构、安装、配置、客户端接入、安全模型和打包发布。

首次接入时，建议按下面顺序阅读：

1. [架构说明](./architecture.md)
2. [安装与启动](./installation.md)
3. [配置说明](./configuration.md)
4. [工具参考](./tool-reference.md)
5. 根据客户端选择一篇接入文档

### 客户端接入

- [Claude Code 接入方式](./claude-code.md)
- [Cursor 接入方式](./cursor.md)
- [Codex 接入方式](./codex.md)

### 发布与安全

- [打包与发布](./packaging.md)
  说明运行包、客户端资产包的生成方式和发布检查项。
- [安全与风险控制](./security.md)
  说明工作区限制、签名校验、高风险工具放行条件和上线建议。

## 配套入口

- 项目总览页：[README.md](../README.md)
- MCP 模板目录：[../templates](../templates)
- 服务源码目录：[../src](../src)

## 文档约定

- 本文档中的“本地端”指运行 `bt-mcp-local` 的开发者机器
- “服务端”指安装了宝塔插件和 sidecar 的 Linux 面板机器
- “危险工具”指会删除、回滚或破坏线上状态的操作
