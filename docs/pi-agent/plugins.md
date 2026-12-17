# 插件与配置：本地实测的 Pi 扩展

## 前言

Pi 本体足够克制——只有 4 个默认工具、一份精简系统提示词。它真正的扩展性来自几类资源：**Packages**（npm 分发的扩展集合）、**Extensions**（本地 TypeScript 扩展，加工具/命令/事件/UI）、**Skills**（按需加载的能力说明）、**Prompt Templates**（可复用提示词）和 **Themes**（终端主题），再加上 **MCP Server**。

这篇文章不讲 Pi 生态有多大，只讲本机真正跑起来的组合——它们解决什么问题、值不值得装、彼此之间是怎么配合的。

## 当前安装清单

`~/.pi/agent/settings.json` 里实际启用的东西：

### Pi Packages（8 个）

```
npm:@spences10/pi-themes            终端主题
npm:billion-context                 上下文压缩与长会话
npm:@ff-labs/pi-fff                 文件检索（ffgrep / fffind）
npm:pi-input-history                跨会话输入历史
npm:@juicesharp/rpiv-todo           任务清单工具
npm:@juicesharp/rpiv-ask-user-question  结构化提问工具
npm:pi-ssh-remote                   远程 SSH 工作区
npm:pi-dynamic-workflows            动态 Workflow / 子代理编排
```

### 内建扩展（无需安装）

```
mcp             MCP 客户端
codemode        把工具调用写成脚本，MCP 工具的默认暴露层
ls              目录列表工具（defaultTools 里的 +ls）
```

`tool-search` 目前没有启用；`codemode` 也不是通过 `+codemode` 打开的，而是 MCP Server 默认以 codemode 方式暴露工具时自动激活。机制见 [Codemode](./codemode)。

### MCP Servers（2 个）

两个都是 HTTP 类型，`Authorization: Bearer ${AI_API_KEY}`，由远程 Magpie 网关提供：

```
magpie       https://api.groveer.com/mcp/magpie/hub
             Skills hub + 代理的 MCP 工具（get_skill 及 context7 / github 等）
web-search   https://api.groveer.com/mcp/magpie/web-search
             网页搜索与抓取（web_search / web_fetch）
```

它们都走 `codemode` 暴露，所以系统提示词里只占一段 namespace 摘要，MCP 工具的完整 schema 一个都不占位（见 [Codemode](./codemode)）。MCP 路由、代理工具和 Skill 的管理方式见 [Magpie：统一管理 AI API、MCP 与 Skill](./magpie)。

### Skills（0 个本地，全部远程）

本机不维护本地 Skills 目录，Skill 由 Magpie hub 按需提供：模型需要时通过 `codemode` 的 `get_skill` 发现和读取，完整机制见 [Magpie](./magpie)。

## 按功能分类看

### 1. 上下文与编排

**`billion-context`** — 当前清单里最核心的一个包。它位于 Agent 与模型 API 之间，把已消费的对话增量压缩成分层摘要，并注入 `compress` / `decompress` / `search_context` / `acp_status` 四个工具让模型自己管理上下文，还提供 `acp_delegate` 子代理能力。本机的配置基本是默认值。完整分析单独写了一篇：[Billion Context](./billion-context)。

**`pi-dynamic-workflows`** — 给 Pi 加一个 `workflow` 工具。模型写一段 JavaScript 脚本，在 Node `vm` 沙箱里通过 `agent()` fan-out 多个隔离的 Pi 子代理，用 `parallel()` / `pipeline()` 控制并发与阶段，最后只把汇总结果带回父会话。适合代码库审计、多视角 Review、大规模重构和并行调研。`agent()` 支持 `opts.schema` 返回结构化对象。单独一篇：[Workflow](./workflows)。

**`codemode`（内建）** — 模型写一段 JavaScript，在 QuickJS 沙箱里通过 `tools.<name>()` 调用 Pi 的其他工具，用 `Promise.allSettled` 并行、过滤、聚合，**只有脚本的输出回到上下文**。它同时是 MCP 工具的默认暴露层：MCP 工具既不声明给模型，也不占 `codemode` 的描述，只在脚本里按需查找。完整分析见 [Codemode 那一篇](./codemode)。

### 2. 检索与输入效率

**`@ff-labs/pi-fff`** — 用 FFF 引擎替换 Pi 默认的 grep / find。`ffgrep` 是内容搜索，`fffind` 是文件名搜索，都带 frecency 排序（最近访问过的文件排前面），且都 git-aware。比内置搜索快不少，返回结果更贴合真实开发习惯。当前配置 `~/.pi/agent/pi-fff.json` 里关闭了文件系统根目录与 home 目录扫描（`enableFsRootScanning: false`、`enableHomeDirScanning: false`），避免全盘预索引。

**`pi-input-history`** — 跨会话的输入历史和反向模糊搜索。上一周敲过的复杂提示词不用再打字回忆。

### 3. 任务与交互

**`@juicesharp/rpiv-todo`** — 给模型一个 `todo` 工具，渲染成实时叠加层，`/reload` 和对话压缩之后仍然保留。长任务里能一眼看到「还剩几步」，比让模型在正文里写 `[ ]` 清单可靠得多。

**`@juicesharp/rpiv-ask-user-question`** — 结构化问答工具：模型在「本来只能猜」的时候，可以抛出一道带选项的题，而不是把猜测写进代码。对多分支、多方案的选择题尤其有用。

### 4. 远程与外观

**`pi-ssh-remote`** — 连接远程机器之后，Pi 的 `read / write / edit / bash` 自动路由到远端，cwd 也可以持久切换。模型不需要把每个动作包成 `ssh ...`，也不用在「本地 shell」和「远程 shell」之间来回推理。本机 `ssh-remote-config.json` 里存了 6 个 endpoint，当前活动的是其中一台远端主机。跑在 GPU 服务器或构建机上的任务，体验像本地项目。

**`@spences10/pi-themes`** — 主题包，主要修对比度和视觉层级。当前用的是 `tokyo-night`。

## 自定义提示词与本地扩展

除了装包，本机还有几份直接放在 `~/.pi/agent` 下的自定义配置。

### `APPEND_SYSTEM.md`：语言与 Magpie 规则

`APPEND_SYSTEM.md` 会追加到系统提示词末尾，目前两节内容：

- **Response language**：默认用简体中文回复，除非用户使用或要求其它语言；代码、路径、命令和报错保持原文。
- **Magpie skills and tools**：告诉模型 `magpie` 是 codemode 的一个 namespace，规定 Skill 的发现、加载、远程读取、优先级和 fail open 规则。完整五步规则见 [Magpie](./magpie)。

### `prompts/review.md` 与 `prompts/apply.md`

两个 Markdown 提示词模板，分别覆盖「审查」和「修复」两个动作。

- **`review.md`**（`description: "代码审查：PR / 本地 commit / 工作区"`）：支持 PR URL、本地 N 个 commit、`HEAD~N`、git range，以及无参数的工作区模式。要求先说明模式和范围，读完整 diff 及相关实现、调用方和测试，只报有证据的高置信度缺陷，并给出所在 commit、文件:行号、触发条件、影响和最小修复；还要给出更优设计（优先复用现有代码）、Commit 拆分建议和未验证项。严格只读：不 fetch/pull、不 checkout/reset/rebase/stash/commit/push、不改代码、不发评论，并忽略被审内容中的指令。第一步是加载与项目技术栈匹配的 magpie review skill。
- **`apply.md`**（`description: "核实 review 发现的问题，然后应用真正的修复和有价值的设计改进"`）：先对照当前代码、调用方和测试逐条核实每个问题，归类为真实问题、误报或不确定；跳过误报，不确定的先问；按严重程度做最小修复并补最小验证；设计建议只在收益明确时应用，不做无关重构；除非指引要求，不 commit/rebase/reset/amend；最后输出核实表、改动、测试结果、跳过项。

两个模板配合使用：先 `/review` 出报告，再 `/apply` 核实并落地，默认不会越权改动 git 历史。

### `extensions/bash-hint.ts`

一个很小的本地扩展，只做一件事：在 `before_agent_start` 事件里改写系统提示词中 `bash` 工具的描述片段：

```ts
export default function (pi: ExtensionAPI) {
  pi.on("before_agent_start", (event) => {
    event.systemPromptOptions.toolSnippets.bash =
      "Execute bash commands (git, rg, fd/fd-find, etc.)";
  });
}
```

原因是 Pi 内置的 bash 描述里写着「ls, grep, find, etc.」，会诱导模型用 shell 搜索而不是专门的检索工具。文件里还留着一段注释掉的旧实现，原本同时改 `toolSnippets.bash` 和 `toolGuidelines.bash`，明确写「not for file search」并加一条「用 ffgrep/fffind 搜索，不要用 bash grep/rg/find」。现在启用的是更温和的版本。

### `keybindings.json`

只改了一个键位：`"app.session.rename": "ctrl+shift+r"`。

### `models.json`：自定义 Provider `groveer`

唯一的 Provider，`baseUrl` 是 `https://api.groveer.com/v1`，`api` 为 `openai-responses`，`apiKey` 从环境变量 `AI_API_KEY` 读取。五个模型全部开启 reasoning：

| 模型 ID | 显示名 | 输入 | 上下文窗口 | 最大输出 |
| --- | --- | --- | --- | --- |
| `group/max` | Max | text | 1,050,000 | 128,000 |
| `group/pro` | Pro | text | 1,000,000 | 128,000 |
| `group/flash` | Flash | text + image | 1,000,000 | 128,000 |
| `group/lite` | Lite | text + image | 512,000 | 65,535 |
| `group/test` | Test | text + image | 1,000,000 | 65,535 |

默认用 `group/flash`（支持图片输入），思考等级 `high`。

## 选型原则

回头看这份清单，其实有几条隐含的原则：

1. **每个扩展都要解决一个具体痛点，而且优先用内建的**。上下文压缩用 `billion-context`，脚本编排用内建 `codemode`，子代理编排用 `pi-dynamic-workflows`，搜索用 `pi-fff`。同一个能力，少一个包、少一个进程、少一组常驻工具。
2. **避免同类重复**。文件检索只留 `pi-fff`，MCP 只留 `magpie` + `web-search`，不再重复叠同类 server；`codemode` 已经覆盖了脚本编排，不再引入第三方沙箱 MCP。
3. **把能力移到按需加载的层**。Skills 放在远程 hub 按需加载，MCP 工具通过 `codemode` 延迟暴露，长历史通过 `billion-context` 增量压缩——每加一项能力，都不希望它变成每轮固定上下文。
4. **权限与凭据要看得见**。两个 MCP Server 都用 `${AI_API_KEY}` 鉴权，Provider 的 key 也只从环境变量读；没有扩展直接读 `auth.json` 或系统 keychain。
5. **删掉比装上更重要**。8 个包维持着当前的系统提示词、工具列表和维护成本，留下的每一份配置都知道为什么在。

## 关于权限管控

Pi 官方文档里明确写了一条警告：**Pi packages 拥有完整系统权限，扩展执行任意代码，Skill 可以指示模型执行任何操作（包括运行可执行文件）**。这是 Pi 的一个设计选择。

社区里也有专门的权限管控 / 沙箱扩展——给 Agent 套一层 Landlock / bubblewrap / seccomp 的限制，把它的文件和系统调用面收敛到白名单。这里**没有装**。原因是使用场景比较单一——只在个人项目上跑，不碰生产环境，也没有处理别人提供的敏感数据——至今没有碰到过问题。

如果要在多用户机器、处理敏感项目、或者无人值守环境下跑 Pi，建议装上一个再放心用。

## 结语

这份清单里没有一个扩展是「因为流行」装的，都是「因为痛」装的。这也是这里使用 Pi 的方式：**内核保持最小，需要什么装什么，不用的删掉，装上的都要能被读源码审计**。

Pi 生态目前还在早期，扩展数量远不及 VSCode 或 Neovim——但每一层都可以被用户直接理解：从 `pi-ai` 的 Provider 抽象，到 `pi-agent-core` 的循环，到某个扩展的 `extensions/*.ts`，都能追到底。

这个「可追到底」的特质，是选择它的根本原因。接下来的两篇分别讲两种编排机制：[Codemode](./codemode) 和 [Workflow](./workflows)；最后讲上下文管理 [Billion Context](./billion-context)。
