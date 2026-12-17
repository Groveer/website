# Magpie：统一管理 AI API、MCP 与 Skill

## 前言

用 Pi 一段时间后，真正分散的往往不是 Agent 本身，而是它依赖的三类资源：

- 各家模型厂商的订阅、API Key、兼容接口和额度；
- 给 Agent 用的 MCP Server；
- 按需加载的 Skills。

每多一个 Agent（Pi、Claude Code、Codex、OpenCode……），这套配置就要再抄一遍。模型换一个，MCP 地址改一遍，Skill 目录复制一遍。**Magpie 想解决的就是这层重复劳动**：用一台网关把模型 API 管起来，用一份资源库把 MCP 和 Skill 管起来，再按每个 Agent 自己的格式写回去。

本文结合本机 Pi 的实际接入方式，讲清楚 Magpie 的定位、三块核心能力（AI API、MCP、Skill）、远程与 Docker、密钥与脱敏，以及它真实的边界。

> Magpie 是开源项目（MIT），官网与文档在 <https://usemagpie.ai/>，源码在 <https://github.com/yetone/magpie>。本文不照抄官方功能清单，只保留与当前 Pi 用法相关的部分。

---

## Magpie 是什么

Magpie 不是模型，也不是 Agent。它更像一套跑在本机或服务器上的 **AI Gateway + 资源库**：

```
┌──────────────────────────────────────────────┐
│  Agent：Pi / Claude Code / Codex / OpenCode  │
└───────────────────┬──────────────────────────┘
                    │ 模型 API + MCP
                    ▼
┌──────────────────────────────────────────────┐
│              Magpie（网关 + 资源库）           │
│  · 供应商与订阅   · 路由组与意图路由           │
│  · MCP Router    · Skills / Instructions      │
│  · 网关密钥 / 限额 / 本地脱敏                  │
└───────────────────┬──────────────────────────┘
                    ▼
       Claude / OpenAI / Gemini / DeepSeek /
       Kimi / GLM / 本地模型 / 自定义接口 …
```

几个关键事实：

- **默认网关地址**：本机 `127.0.0.1:3425`。本机程序不带密钥也能调用；来自其他电脑、容器或 CI 的请求需要网关密钥。
- **协议互转**：支持 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages、Gemini API 之间的转换，流式输出、工具调用和 reasoning 都会处理。Agent 用自己原生的协议即可，其余交给 Magpie。
- **模型命名**：单个模型写作 `provider/model`；路由组写作 `group/<id>`；远程 magpie 的模型写作 `<id>/…`。
- **配置落地**：给某个 Agent 选完模型后，Magpie 会按该 Agent 自己的配置格式写入，不要求 Agent 改用它私有的协议。

---

## 管理 AI API

### 1. 供应商：订阅、Key、本地模型和自定义 URL

Magpie 的「供应商」可以来自四类来源：

| 类型 | 例子 |
| --- | --- |
| 订阅登录 | Claude Pro/Max、ChatGPT Plus/Pro、Copilot、Gemini Code Assist、Antigravity 等 |
| 厂商 API Key | Anthropic、OpenAI、Gemini、DeepSeek、Kimi、GLM、MiniMax、Qwen 等 |
| 本地模型 | Ollama、LM Studio |
| 自定义兼容接口 | 任意 OpenAI 兼容（`/v1` 结尾）或 Anthropic 兼容（根地址）的中转/自建服务 |

供应商的密钥保存在服务端的 `~/.config/magpie/providers.json`（仅本人可读）。官方文档特别说明：**Magpie 不读取 shell 环境变量里的密钥**，添加了什么就用什么。多个账号可以挂在同一供应商下，按需勾选启用。

### 2. 路由组：把多个模型和账号合成一个名字

当同一个模型有多个来源（比如两个 ChatGPT 账号，或订阅 + API Key）时，可以把它们编成一个 `group/<id>` 给 Agent 选择：

- 路由策略包括：智能（默认）、按顺序、用完再换、轮流、用量少优先、到期前用完、按权重、速度优先；
- 可以配置备用模型：额度用完、被限流或不可用时自动切换；
- 还能给路由组配置**意图路由**：每轮开始时让一个便宜的小模型判断用户意图，把合适的模型排到第一位。判断只在用户发消息时做一次，工具调用过程中不再重复判断。

这让上层 Agent 不需要理解「哪个账号还有额度」「哪个模型更适合写测试」，只需要认一个 `group/<id>`。

### 3. 给 Agent 选模型

官方支持 Claude Code、Codex、Gemini CLI、OpenCode、Pi、Cursor CLI 等一批 Agent。以 Pi 为例，Magpie 写入的是：

- 一个 provider 条目；
- 一个 `provider/model` 形式的模型选择；
- 有的话还包括推理强度（Pi 的思考等级）。

Agent 在启动时读取配置，所以改动从下一个会话生效；已经在跑的会话保持启动时的模型。

### 4. 本机 Pi 的接入方式

本机 Pi 的 `models.json` 只有一个 Provider `groveer`，指向远程网关：

```json
{
  "baseUrl": "https://api.groveer.com/v1",
  "api": "openai-responses",
  "apiKey": "$AI_API_KEY"
}
```

五个模型全部是 `group/` 前缀，与 Magpie 的路由组命名形式一致；从客户端看，它们对应服务端的路由组，而不是直接暴露某个厂商的单个模型（具体成员和路由策略保存在服务端）：

| 模型 ID | 显示名 | 输入 | 上下文窗口 | 最大输出 |
| --- | --- | --- | --- | --- |
| `group/max` | Max | text | 1,050,000 | 128,000 |
| `group/pro` | Pro | text | 1,000,000 | 128,000 |
| `group/flash` | Flash | text + image | 1,000,000 | 128,000 |
| `group/lite` | Lite | text + image | 512,000 | 65,535 |
| `group/test` | Test | text + image | 1,000,000 | 65,535 |

默认使用 `group/flash`，思考等级 `high`。Pi 侧只保存网关地址和从环境变量读取的凭据；上游用了哪些厂商、路由组里有哪些账号、额度如何分配，全部留在服务端，Pi 看不到也不需要看到。

---

## 管理 MCP

### 1. 资源库里的 MCP Server

Magpie 的资源库可以登记多个 MCP Server，既支持命令启动的本地 server，也支持 HTTP(S)/SSE 的远程 server。每个 server 可以单独处理：

- `${NAME}` 形式的变量；
- 只开放部分工具（关掉的工具既不列出也不执行）；
- OAuth 登录一次，之后复用；
- 不同工作目录下的启动命令。

默认情况下，这些 server 会按各 Agent 自己的格式分别写入每个 Agent 的 MCP 配置，一个 server 一个条目。

### 2. MCP Router：一个条目服务所有 Agent

打开 MCP 路由后，每个 Agent 配置里只保留一个名为 `magpie` 的 HTTP 条目：

```
http://127.0.0.1:3425/mcp/magpie/hub/<agent>
```

其他支持 MCP 的应用连接 `/mcp/magpie/hub`；如果应用不会自己按需发现工具，可以加 `?tools=on-demand`。Magpie 在网关里把调用转给资源库里的后端 server，模型看到的工具名是 `服务器__工具`。

这样做有三个直接收益：

1. **只配置一次**：同一个 server 不再在每个 Agent 里各写一遍；
2. **命令型 server 只跑一份**：由 `npx …`、`uvx …` 启动的 server 在 Magpie 里只运行一个实例，10 分钟没有调用会停掉，下次调用再启动；
3. **其他应用也能用**：编辑器、另一台电脑上的应用只要连上 Magpie，就能复用资源库里的 MCP。

工具数量上有一个细节：通过 MCP Router 拿到超过 10 个工具的 Agent，默认会得到 `find_tools` 和 `call_tool` 两个入口，按需查找和调用工具；但本身会搜索 MCP 工具的 Agent（包括 Pi、Claude Code、Codex 等）仍会拿到全部工具，由它自己的工具搜索或延迟暴露机制挡在每次请求之外。工具不超过 10 个时也直接拿全部工具。

### 3. 本机 Pi 的 MCP 配置

本机 Pi 在 `mcp.json` 里配置了两个 HTTP Server，均使用 `Authorization: Bearer ${AI_API_KEY}`：

```text
magpie       https://api.groveer.com/mcp/magpie/hub
             Skills hub + 代理的 MCP 工具（get_skill 及 context7 / github 等）
web-search   https://api.groveer.com/mcp/magpie/web-search
             网页搜索与抓取（web_search / web_fetch）
```

当前 hub 上可见的代理工具包括 `get_skill`、context7 的文档查询、GitHub 相关工具、`magpie_image` 的图片/视频生成，以及 `magpie_vision` 的图片分析。两个 Server 在 Pi 里都按默认的 `codemode` 方式暴露——完整工具 schema 不进入系统提示词，模型写脚本时按名字调用。这套机制见 [Codemode](./codemode)。

### 4. Magpie 自带的 MCP 服务

除了代理资源库里的 server，Magpie 也提供自己的服务，例如图片生成、图片识别、联网搜索等。这些服务由 Magpie 自己实现，不受「命令型 server 只在主机本机可用」的限制：只要网关密钥允许，远程调用方也能在密钥的模型/额度限制内使用。

---

## 管理 Skill

### 1. Skill 是什么、从哪里来

在 Magpie 的语境里，一个 Skill 就是一个带 `SKILL.md` 的文件夹。可以从这些地方添加：

- GitHub 仓库、任意 git 仓库；
- 本地目录；
- Magpie 的 Skill 市场（官方维护了一批）；
- 社区或自己写的 Skill。

分发方式有链接（默认 symlink，Windows 用 junction）和复制两种；每个 Skill 可以单独勾选给哪些 Agent。这样同一份 Skill 不必为每个 Agent 复制一份，更新源目录即可生效。

### 2. 不落地也能用：通过 MCP Router 远程加载

开启 MCP Router 后，Agent 不需要把 Skill 安装到本地目录。Magpie 会在 MCP 的工具列表里给出 `get_skill`，Agent 先获取 Skill 列表和简介，再按需读取 `SKILL.md` 及其它文件。

本机 Pi 正是这样用的：

- 不维护 `~/.pi/agent/skills` 等本地 Skills 目录；
- 模型通过 `codemode` 命名空间里的 `get_skill` 发现和读取 Skill；
- 系统提示词里的 `APPEND_SYSTEM.md` 规定了固定的五步使用流程，避免模型乱猜 Skill 名或把 Skill 文件写到别处。

这带来一个很重要的性质：**Skill 再多，也不会在每轮请求里占满上下文**。启动时看到的只是 Skill 名称与简介，真正需要时才读完整内容。

### 3. 当前 Pi 里的五步规则

`APPEND_SYSTEM.md` 的「Magpie skills and tools」一节把使用方式写成了显式规则：

1. **Discover**：用 `tools.<ns>__get_skill({})` 列出 Skills 名称和简介；只有在不确定有哪些工具时，才调 `describeNamespace("<ns>")`；
2. **Load**：匹配任务或用户点名的 Skill，用 `get_skill({ name })` 加载；每个任务一次，除非用户要求或领域变化；只使用需要的工具；
3. **Stay remote**：读 Skill 文件用 `get_skill({ name, file })`，不把 Skill 存到任何 Agent 配置目录；Skill 里的脚本在临时目录运行；
4. **Precedence**：已加载的 `SKILL.md` 覆盖这些默认规则；多个 Skill 冲突时，更具体的优先；加载前先说明 `Loading skill: <name>.`，不声称加载了未加载的 Skill；
5. **Fail open**：没有匹配或出错时直接继续，用一行说明情况，不编造 Skill 名。

这段规则的作用是把「Skill 怎么发现、怎么加载、冲突听谁的」从隐性习惯变成每次都在系统提示词里的显式约束。`APPEND_SYSTEM.md` 的另一节是语言规则：默认用简体中文回复，代码、路径、命令和报错保持原文。

### 4. 当前 hub 上的 Skills

当前 Magpie hub 上挂着一批供不同任务使用的 Skill，既包括开发流程类（如 `skill-review`、`skill-forge`），也包括文档类（如 `html-ppt`），以及 Qt/C++/QML 相关的一组 Skill。它们都不在本地目录里，而是随任务按需拉取。

---

## 资源库：把 Instructions、MCP、Skill 接到各 Agent

Magpie 把这些分散配置集中在一个「资源库」里：

- 资源库数据在服务端的 `~/.config/magpie/library.json`（可用 `$XDG_CONFIG_HOME/magpie` 覆盖），Skill 等文件在 `library/` 目录；
- 支持的资源包括 Instructions、MCP Server、Skills、Hooks、Subagents 等；
- 同步时按每个 Agent 自己的文件和格式写入；写入 Instructions 时用标记包住，避免覆盖用户自己的内容：

```html
<!-- magpie:begin · written by magpie from its Library -->
...
<!-- magpie:end -->
```

- 自动保留最近 30 份备份；
- 用 `magpie library` 查看同步状态，`magpie library sync` 手动同步；MCP 路由可用 `magpie library mcp router on/off` 开关。

这里的设计原则是：**Magpie 只负责写各 Agent 自己的配置，不在 Agent 外面再套一层运行时中间层**。Agent 仍然是原来的 Agent，只是它的模型、MCP 和 Skill 来源由 Magpie 统一管理。

---

## 远程 Magpie、Docker 与密钥

### 1. 一台网关服务多台电脑

Magpie 支持局域网共享：保存供应商和登录状态的那台电脑充当主网关，其他电脑把它添加为一个「Remote magpie」供应商（CLI：`magpie provider add remote-magpie <key> url=... id=office`）。之后：

- 模型以 `office/…` 出现，路由组以 `office/group/…` 出现；
- 请求按 Agent 使用的 API 原样转发，只由主网关在必要时转换一次协议；
- 用量、额度、价格和会话由主网关统计，本机也能看到带远程名字的卡片；
- 本机的 Magpie 仍然存在，负责配置本机 Agent，只是模型供应商来自另一台电脑。

### 2. 网关密钥与权限边界

远程调用方需要网关密钥（`sk-magpie-key-…`），每个密钥可以独立限制：

- 每日、每周或每月消耗上限；
- 可用的模型和账号；
- MCP 可用的服务器范围；
- 是否只允许 MCP（`magpie gateway-key models <id> none`）；
- 是否允许管理 API、是否允许签发短期密钥。

短期密钥通过 `/v1/magpie/keys` 签发，有效期 1 分钟到 30 天，可限制模型、token 数、花费或只读；支持 GitHub Actions OIDC 换取临时密钥。管理 API 在 `/v1/magpie/admin/` 下，可以管理提供商、账号、网关密钥和路由组。

远程 MCP 的权限也受密钥约束：命令型 server 运行在主机本机，只开放给不限模型、账号和花费的网关密钥；以本机用户身份操作的服务器只留在主机上；Magpie 自带的图片、图片识别和联网搜索服务可以在密钥限制内开放给远程调用方。

### 3. Docker 部署

官方镜像为 `ghcr.io/yetone/magpie`：

- 端口 `3425` 是网关，`3430` 是 Web 管理页面；
- 数据卷挂载到 `/config`；
- 容器内以非 root 用户（uid `65532`）运行；
- 容器里的 Magpie 不论是否开启共享，都会向容器外的调用方要求网关密钥。

如果只是在本机多开几个 Agent，不一定需要 Docker；需要给局域网、NAS 或 CI 共用时，再考虑远程部署。

---

## 本地脱敏

Magpie 可以在请求离开本机前做一层脱敏，默认关闭，只在请求经过 Magpie 网关时生效：

- **遮什么**：API Key、私钥、Token、密码，可选邮箱、手机号、身份证号、银行卡号等个人信息，以及自定义词（人名、项目代号、主机名等）；
- **怎么遮**：替换成 `{{API_KEY_xxxxxxxx}}` 这类「类型 + 带密钥哈希」的占位符；同一个值每次得到同一个占位符，因此不会破坏多轮对话的前缀缓存；回复到达 Agent 前再把占位符换回原值，所以 Agent 和文件里拿到的仍是真值；
- **怎么处理**：每类敏感值可选「脱敏」「提醒」或「拦截」；还能用本地小模型发现规则识别不到的自由文本信息；
- **配置与记录**：设置写在 `~/.config/magpie/settings.json`（如 `redact`、`redactPersonal`、`redactWords`），脱敏记录在 `~/.config/magpie/masking`，只保存类型和摘要，不保存原值。

需要注意它的边界：绕过 Magpie 直接请求厂商的 Agent 不在保护范围内；Agent 必须比较、解码或区分的值应放进「从不脱敏」，否则占位符反而会影响任务；带签名的 thinking 块等内容不会被改写。

---

## 本机配置总览

把前面的接入方式合起来，本机 Pi 与 Magpie 的关系可以概括为：

```
Pi（~/.pi/agent）
├── models.json
│   └── provider groveer → https://api.groveer.com/v1
│       ├── api: openai-responses
│       ├── apiKey: $AI_API_KEY
│       └── group/max · group/pro · group/flash · group/lite · group/test
├── mcp.json
│   ├── magpie     → https://api.groveer.com/mcp/magpie/hub
│   └── web-search → https://api.groveer.com/mcp/magpie/web-search
├── mcp.json 中的工具默认 codemode 暴露
├── APPEND_SYSTEM.md
│   └── 中文回复规则 + Magpie Skill 五步规则
└── 无本地 skills 目录，Skill 全部来自 magpie hub
```

本机没有安装本地的 magpie 程序，也没有 `~/.config/magpie` 配置目录；Pi 是通过远程网关 `api.groveer.com` 接入的。因此：

- 供应商、订阅、路由组、额度统计和脱敏规则都不在这台机器的 Pi 配置里；
- Pi 只持有网关地址、Bearer 凭据（`$AI_API_KEY`）和一份模型清单；
- 要改模型路由、增删 Skill、管理 MCP 或查看用量，需要去服务端的 Magpie 管理页面或 CLI。

---

## 诚实的边界

Magpie 把配置集中起来，也带来一些必须正视的限制：

- **它是单点**：所有请求经过 Magpie，Magpie 没运行或网络不通，模型 API 和 MCP 都会受影响；远程接入还多一层网络延迟。
- **权限跟着密钥走**：共享网关的密钥不止能调模型，还可能调到主机上的 MCP 命令型 server；文档明确提醒只把这类密钥给信任的人，并尽量按需限制模型、额度和 MCP 范围。
- **工具暴露仍要配合 Agent 自身机制**：MCP Router 的按需加载对不会自己搜索工具的 Agent 有效；对 Pi 这类会延迟暴露工具的 Agent，真正省上下文的是 Pi 的 `codemode`，两者是叠加关系而不是替代关系。
- **Skill 来源需要信任**：Skill 是可以指示模型执行操作的文件；从远程 hub 加载 Skill，并不比安装本地 Skill 更安全，只是更好管理。来源不明的 Skill 仍然要读完再用。
- **脱敏不是万能的**：只覆盖经过网关的请求，规则之外的信息和需要原样比较的值仍可能暴露。
- **远程/共享配置不由客户端可见**：Pi 侧看到的是 `group/...` 名字，具体的成员、账号、额度和故障转移策略都在服务端；排查问题时需要看服务端的路由日志和用量页。

---

## 结语

Magpie 最值得借鉴的地方，是把「模型来源」「工具来源」「能力说明」从每个 Agent 的私有配置里抽出来，放回一个统一管理的层：模型用路由组拼，MCP 用一个网关转发，Skill 按需要远程读取，密钥和额度有边界，敏感信息可以在出口脱敏。

对只用 Pi 一个 Agent、一个模型的人来说，它可能显得重；但只要开始同时用两三个 Agent，或者需要把订阅、API Key 和本地模型混着用，这层统一管理的价值就会立刻显现。它解决的从来不是「哪个模型更强」，而是**别再为每个 Agent 重复配置同一批资源**。
