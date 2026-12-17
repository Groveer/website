# Workflow：让 Pi 编排一组子代理

## 前言

上下文压缩解决的是「一个会话太长」的问题，但还有一类问题单靠一个会话结构上就吃力：**需要同时从很多角度看同一个代码库**。比如安全审计、全仓库找某个模式、重构前的依赖盘点、多视角 Review。

串行地让一个 Agent 做完这些，代价是每一步的中间结果都堆进同一个上下文；而且它已经形成的判断会影响下一步的视角。`pi-dynamic-workflows` 提供的思路来自 Claude Code 的 dynamic workflows：**模型写一段脚本，把工作 fan-out 给一组相互隔离的子代理，每个子代理只看到自己的任务，最后只把汇总结果带回父会话**。

本机 `settings.json` 的 `packages` 里启用了 `npm:pi-dynamic-workflows`，它注册一个 `workflow` 工具并在会话启动时激活。这篇文章讲它的脚本模型、可用全局函数、结构化输出和当前的能力边界。

---

## 它长什么样

模型写出的 Workflow 是一段普通 JavaScript。第一条语句必须是字面量 `meta` 导出（`name` 和 `description` 必填，`phases` 是可选的预期大纲），运行时用 `phase()` 标记当前阶段，用 `agent()` 启动子代理：

```js
export const meta = {
  name: 'inspect_project',
  description: 'Inspect a repository and summarize the main modules',
  phases: [
    { title: 'Scan' },
    { title: 'Analyze' },
  ],
}

phase('Scan')
const inventory = await agent('Inspect the repository structure.', {
  label: 'repo inventory',
})

phase('Analyze')
const summary = await agent(
  'Summarize the main modules from this inventory:\n' + inventory,
  { label: 'module summary' },
)

return { inventory, summary }
```

运行时的进度是内联显示的：

```text
◆ Workflow: inspect_project (3/3 done)
  ✓ Scan 1/1
    #1 ✓ repo inventory
  ✓ Analyze 2/2
    #2 ✓ source modules
    #3 ✓ final summary
```

`phase()` 是运行时调用的，阶段名可以在条件分支或循环里生成；被跳过的分支不会留下空白的进度行。按 `Esc` 可以取消正在运行的 workflow，活动子代理会中止并标记为 skipped。

`label` 是给每个 `agent()` 的短标签，在进度视图里显示。

---

## 可用的全局函数

| 全局 | 作用 |
| --- | --- |
| `agent(prompt, opts)` | 启动一个隔离的子代理，返回最终文本；传 `opts.schema` 时返回经过校验的对象 |
| `parallel(thunks)` | 并发执行一组 `() => agent(...)`，结果按输入顺序返回 |
| `pipeline(items, ...stages)` | 每个 item 顺序经过多个阶段，同时不同 item 之间并发；每个 stage 收到 `(prev, original, index)` |
| `phase(title)` | 标记当前阶段，用于实时进度分组 |
| `log(message)` | 追加一条 workflow 级别日志 |
| `args` | 工具调用时传入的可选 JSON 参数 |
| `cwd` / `process.cwd()` | 子代理使用的当前工作目录 |
| `budget` | token 预算追踪器，`{ total, spent(), remaining() }` |

注意 `parallel()` 接收的是 **thunk 函数数组**，不是 promise 数组：

```js
// 正确：传函数
const results = await parallel(
  files.map((file) => () => agent(`Check ${file} for X.`, { label: file }))
)
```

反过来，如果写成 `files.map(file => agent(...))`，`agent()` 会在进入 `parallel` 之前就被逐个启动，不是这里想要的并发语义。

---

## 确定性和沙箱边界

Workflow 脚本在 Node `vm` 沙箱里求值，为了可复现和缩小攻击面，故意禁掉了一批东西：

- `Date.now()`、`new Date()`
- `Math.random()`
- `require`、`import`、`fs`、网络 API
- `meta` 里的展开、计算属性、模板插值和函数调用

这意味着一份 workflow 对同样的输入和同样的文件状态，跑起来的分叉和阶段是确定的。需要随机性、时间或者文件访问时，把动作放进 `agent()` 的 prompt 里，由子代理用它自己的 coding tools 完成。

---

## 子代理是怎么跑的

```text
user prompt
  → Pi 模型写出一段 workflow 脚本
  → workflow 工具解析并在 vm 沙箱中运行
  → 脚本调用 agent() / parallel() / pipeline()
  → 每个 agent() 启动一个内存中的 Pi 子会话
  → 快照以紧凑进度流回进度视图
  → 最终结构化结果返回给父助手
```

每个 `agent()` 都是一个全新的内存 Pi 子会话，带着标准 coding tools（`read` / `bash` / `edit` / `write` 等），可以像正常 Pi 回合一样读文件、跑命令、调用结构化输出工具。父会话不会看到每个子代理读了哪些文件，只收到 `agent()` 的返回值。

这正是它省上下文的地方：**读文件的中间量留在子代理的局部上下文里，父会话只拿它真正需要的结果**。

---

## 结构化输出

给 `opts.schema` 传一个 JSON Schema，子代理会返回经过校验的对象：

```js
const finding = await agent('Find security-sensitive files.', {
  label: 'security scan',
  schema: {
    type: 'object',
    properties: {
      paths: { type: 'array', items: { type: 'string' } },
      reason: { type: 'string' },
    },
    required: ['paths', 'reason'],
  },
})
```

底层实现是一个 `terminate: true` 的 Pi `structured_output` 工具，子代理调用它之后立刻结束，不需要额外一轮 assistant 回复。对需要把多个子代理结果拼成表格、排序或二次分析的 workflow 来说，这比让模型自己从自由文本里解析 JSON 可靠。

---

## 适合什么、不适合什么

**适合：**

- **仓库审计**：先并行盘点模块，再对可疑模块做二次分析；
- **多视角 Review**：安全、正确性、可维护性分别交给不同子代理，最后汇总去重；
- **大规模重构前的调研**：并行读多个模块的调用关系；
- **fan-out research**：多个独立问题并行查资料。

**不适合：**

- **必须共享同一个上下文判断的任务**：子代理相互隔离，父会话只看到返回值；
- **强顺序依赖的流水线**：`pipeline()` 仍然可以让 item 之间并发，但单一链路上的步骤共享不了子代理的内部状态；
- **需要持久化和恢复的长任务**：README 明确说当前是原型，还没有持久化/可恢复的运行，也没有 `/workflows` 管理器；`Esc` 取消后不会自动续跑。

---

## 和 Codemode、billion-context 的分工

这三个东西常被混在一起，区别其实是层次：

| 机制 | 作用范围 | 典型用途 |
| --- | --- | --- |
| [Codemode](./codemode) | 单个 Agent 会话内 | 用脚本编排工具与 MCP 调用，吃掉中间结果 |
| **Workflow** | 多个隔离的子代理会话 | 并行探索、多视角 Review、批量审计 |
| [Billion Context](./billion-context) | 长会话的历史 | 增量压缩已消费的上下文，保持会话可继续 |

一个 workflow 的子代理本身运行在 Pi 里，也可以使用 `codemode` 和 `billion-context`；只是父会话与子代理之间只交换返回值，不共享历史。

---

## 当前配置与已知限制

- 安装包：`npm:pi-dynamic-workflows`（在 `settings.json` 的 `packages` 里）；
- 工具：`workflow`，会话启动时激活；
- 沙箱：Node `vm`，禁用 `Date.now` / `new Date` / `Math.random` / `require` / `import` / `fs` / 网络；
- 子代理：内存 Pi 子会话，带标准 coding tools；
- 已知限制：原型状态，没有持久化/可恢复运行，没有 `/workflows` 管理器；`Esc` 取消会把活动子代理标记为 skipped。

如果你只需要从一个长仓库里抽一点结论，`codemode` + `pi-fff` 往往就够；当你开始需要「同时问三个独立问题，并且不想让它们的中间过程互相污染」时，才值得上 `workflow`。

---

## 结语

`pi-dynamic-workflows` 把「分治」这件事从口头技巧变成了 Pi 的一个原生工具：脚本定义分叉与汇总，`agent()` 负责隔离上下文，`parallel()` / `pipeline()` 控制并发，`schema` 保证返回可组合。

它也是当前配置里最「重」的一块——每次 `agent()` 都是一个完整的模型会话，fan-out 的并发和总 token 都要自己控制。项目里自带的 `budget` 追踪器和阶段进度视图就是为这个准备的：**先算清要花多少，再决定分出去几个子代理**。

下一篇讲 [Billion Context](./billion-context)，看长会话里的上下文是怎么被增量压缩和按需还原的。
