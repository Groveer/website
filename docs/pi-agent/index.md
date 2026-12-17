# 前言

## 为什么要写这个专栏？

这两年做 AI 编程的人，多半都遇到过同一个问题：Claude Code、Codex、Cursor 一个接一个冒出来，功能都越来越强，但每换一个，配置、习惯、Workflow 就得重来一遍。

一开始想看清的只有一件事：**能不能有一个足够小的 Agent 内核，可以理解它、改它，并且把积累下来的 Skill、工具、工作流继续带走**？

Pi 让这条路看起来能走通。它官方定位就是「一个极简的终端 Coding Harness」，模型、工具、上下文、交互都可以往上搭；默认能力克制，缺的东西自己动手补。这恰好是值得在上面折腾的原因。

## 当前配置快照

这个专栏里的判断来自本机真实跑着的配置，而不是官方文档的摘抄。写这版更新时，本机的状态是：

| 项目 | 当前值 |
| --- | --- |
| Pi 版本 | `1.10.0` |
| 默认 Provider / 模型 | `groveer` / `group/flash`（reasoning: high） |
| 默认工具 | `read` / `bash` / `edit` / `write` + `ls` |
| 内建扩展 | `mcp`、`codemode`（MCP 自动激活） |
| Pi Packages | 8 个（上下文压缩、动态 Workflow、FFF 检索、SSH Remote 等） |
| MCP Servers | 2 个：`magpie`（Skills + 工具代理）、`web-search` |
| Skills | 无本地 Skills，全部从 `magpie` hub 按需加载 |
| 提示词与扩展 | `APPEND_SYSTEM.md`、`prompts/review.md`、`prompts/apply.md`、`extensions/bash-hint.ts` |

配置都放在 `~/.pi/agent` 目录下。

## 专栏涉及内容

这个专栏分六篇，从 Pi 本体讲到插件配置、统一管理模型与工具的 Magpie、两种编排机制（Codemode 与 Workflow），最后讲上下文管理。

- **[Pi 本体：极简 Agent Harness](./core)** 从「Pi 是什么、不是什么」讲起，把三层架构、默认工具集、内建扩展、Skill 加载策略和可迁移性说清楚。也会引用 Databricks、PointFive、Composio 三组公开数据，看 Pi 在 Token 效率、任务成本、执行速度上到底能省多少、又会多花在哪。
- **[插件与配置：本地实测的 Pi 扩展](./plugins)** 列出当前 `settings.json` 里启用的 8 个包、2 个 MCP Server，以及自定义的提示词、扩展和模型 Provider，逐个说明它们解决了什么具体痛点。
- **[Magpie：统一管理 AI API、MCP 与 Skill](./magpie)** 讲本机使用的 Magpie 网关：它怎么把订阅、API Key、本地模型和路由组统一成一套模型入口，用 MCP Router 和资源库管理 MCP 与 Skill，以及远程部署、密钥限额和本地脱敏。
- **[Codemode：把工具调用写成脚本](./codemode)** 讲 Pi 内建的 `codemode` 怎么让模型写脚本编排工具、只把结论带回上下文，它如何成为 MCP 的默认暴露层，以及 `magpie` Skills 为什么通过它加载。
- **[Workflow：让 Pi 编排一组子代理](./workflows)** 讲 `pi-dynamic-workflows` 的 `workflow` 工具：用一段 JS 脚本 fan-out 多个隔离的 Pi 子代理，再汇总结果。适合代码库审计、多视角 Review 和并行调研。
- **[Billion Context：上下文压缩与长会话](./billion-context)** 讲 `billion-context` 怎么在 Agent 与模型 API 之间增量压缩上下文，`compress` / `decompress` / `search_context` / `acp_status` 四个工具如何保持可逆与缓存友好，以及 `acp_delegate` 子代理面。

写这个专栏之前，先在 Pi 上实际使用了几个月，也踩过几次权限和沙箱的坑。专栏里出现的判断都来自这一段实测，而不是从官方文档里直接抄一段过来。

Pi 不是最完整的 Coding Agent，它开箱的状态甚至有些粗糙——没有默认沙箱、没有开箱即用的权限系统。但对想理解 Agent 是怎么跑、并且希望把工作流握在自己手里的人来说，这种「不完整但透明」反而是一种优势。

接下来的几篇文章会尽量用数据说话，也会把反例放上桌——如果一个 Benchmark 不能支持 Pi 的结论，也会写清楚。
