# dsh-whip-supervisor

<p align="center">
  <img src="./icon.svg" width="88" height="88" alt="dsh-whip-supervisor icon" />
</p>

<p align="center"><b>主模型只顾闷头干活不说话？让另一个模型来抽它鞭子。</b></p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-whip-supervisor"><img src="https://img.shields.io/npm/v/dsh-whip-supervisor?color=3F7CF6&label=npm" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/dsh-whip-supervisor"><img src="https://img.shields.io/npm/dm/dsh-whip-supervisor?color=3F7CF6" alt="npm downloads" /></a>
  <a href="https://github.com/caseclose/dsh-whip-supervisor/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/caseclose/dsh-whip-supervisor/test.yml?label=tests" alt="tests" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-F59E0B.svg" alt="MIT license" /></a>
  <img src="https://img.shields.io/badge/DSH-%5E0.3.0--rc.2-7C3AED.svg" alt="DSH ^0.3.0-rc.2" />
</p>

<p align="center">
  <b>简体中文</b> · <a href="./README.en.md">English</a>
</p>

---

> **一句话**：一个 Host-only 的 [DeepSeek Harness](https://github.com/deepseek-ai)（DSH）插件。当主模型连续好几步只思考、调工具，却不在回复里写任何用户可见的文字时，插件会请一个**独立的监督模型**生成一句中文催促，通过 `agent.steer()` 作为 `notice` 注入主模型上下文——把它抽到开口汇报为止。

## ✨ 它解决什么

| 痛点 | 这个插件做的事 |
| --- | --- |
| 主模型"深度求索中…"十几分钟，列表里只有思考/工具调用行 | 连续两步无可见文字就触发一次监督催促 |
| 一轮要结束了，用户还是没看到任何文字 | `agent/turn-stopping` 收尾拦截，再催一次，让循环多跑一步 |
| 自己写死催促文案太机械、不贴现场 | 监督模型看到"连续几步、刚调了什么工具"，现场生成一句针对性催促 |
| 监督模型挂了/超时怎么办 | 自动回退到内置静态催促文案，绝不阻塞主流程 |
| 不想影响子代理 | 跳过 `subagent` / `side` 会话与 `delegationDepth > 0` 的会话 |

## ⚙️ 工作方式

```mermaid
flowchart TD
    A[主 agent 产生 assistant/message] --> B{有可见 text 块?}
    B -- 有 --> C[清零连续沉默计数]
    B -- 无, 只有 tool-call --> D[沉默计数 +1]
    D --> E{连续沉默 ≥ 2 步<br/>且过了冷却?}
    E -- 是 --> F[调用监督模型<br/>ctx.llm.stream]
    E -- 否 --> G[等待下一步]
    F --> H[清洗成一行中文]
    H --> I[agent.steer 注入 notice]
    I --> J[主模型下一步看到催促并开口]
    K[agent/turn-stopping<br/>本轮最后一条仍无文字] --> F
```

- **步级触发**：同一轮内连续 `silentStepsBeforeWhip`（默认 `2`）条 assistant 消息带工具调用但没有任何非空 `text` 块时，请求监督模型写一句催促；受 `cooldownMs`（默认 `30000`）冷却限制。
- **收尾拦截**：`agent/turn-stopping` 时，如果本轮最后一条 assistant 消息仍然没有可见文字（且本轮确实产生过 assistant 消息），再拦一次；此时 steer 会让循环多跑一步。
- **注入形态**：监督模型的输出会被清洗（去引号/前缀/加粗、压成一行、截断到 `maxNudgeChars`），包成 `role: "user"`、`source: { kind: "whip-supervisor", form: "notice" }` 的消息注入；界面把它渲染为 context 注入行，而不是用户气泡。

### 注入的消息长这样

```json
{
  "id": "<uuid>",
  "role": "user",
  "content": [{ "type": "text", "text": "连续 6 步只调工具没说话，立刻用一两句中文汇报进展。" }],
  "source": { "kind": "whip-supervisor", "form": "notice", "summary": "监工：催主模型开口汇报进展" }
}
```

## 📦 安装

**从 npm 安装**（DSH 插件管理器或 Plugins 面板 → Add plugin）：

```text
plugin_manager({ action: "install_bundle", target: "dsh-whip-supervisor", enabled: true })
```

**直接从 GitHub 安装**：

```text
plugin_manager({ action: "install_bundle", target: "github:caseclose/dsh-whip-supervisor", enabled: true })
```

**从本地检出安装**：

```text
plugin_manager({ action: "install_bundle", target: "/path/to/dsh-whip-supervisor", enabled: true })
```

> 开启 HMR 时，新安装的 bundle 无需重启即可生效。用 `set_bundle` 关掉 `dsh-whip-supervisor`，或用 `remove_bundle` 卸载。

### 前置条件

- DeepSeek Harness `0.3.0-rc.2` 或兼容的 `0.3.x`（已通过 `engines.dsh` 声明）。
- DSH profile 里注册了一个可用的 LLM provider/model，插件通过 `ctx.llm.stream()` 调用它。bundle 默认 `provider: deepseek-account`、`model: deepseek-flash`、`reasoningEffort: off`；可在 profile 里覆盖为任何你配置好的 provider（比如自建的网关、混元等）。

## 🔧 配置

bundle 自带的 `cordis.patch.yml` 只插入一行配置；在你自己 profile 的 `cordis.patch.yml` 里用相同 `id` 覆盖它（**匹配的覆盖会整体替换 `config`**）：

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: deepseek-account   # 任意已注册的 DSH llm provider
    model: deepseek-flash
    reasoningEffort: off
    maxTokens: 160
    temperature: 0.9
    timeoutMs: 15000
    maxWhacksPerTurn: 3
    cooldownMs: 30000
    silentStepsBeforeWhip: 2
    whipOnToolOnlyStep: true
    maxNudgeChars: 140
    # fallbackStep / fallbackTurn 可覆盖内置静态回退文案
```

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 设为 `false` 时不注册任何监听 |
| `provider` / `model` | `deepseek-account` / `deepseek-flash` | 监督模型路由 |
| `reasoningEffort` | `off` | 非空时透传给监督模型 |
| `maxTokens` / `temperature` | `160` / `0.9` | 监督模型采样参数 |
| `timeoutMs` | `15000` | 监督调用超时 |
| `maxWhacksPerTurn` | `3` | 每轮硬上限 |
| `cooldownMs` | `30000` | 步级催促最小间隔 |
| `silentStepsBeforeWhip` | `2` | 连续几步无文字才触发步级催促 |
| `whipOnToolOnlyStep` | `true` | 是否启用步级催促 |
| `maxNudgeChars` | `140` | 监督文案截断长度 |
| `fallbackStep` / `fallbackTurn` | 内置中文文案 | 监督失败时的静态回退文案 |

想温和一点？把 `maxWhacksPerTurn` 设为 `1`、`cooldownMs` 设为 `60000`。

## 🛡️ 安全阀

- 每轮最多 `maxWhacksPerTurn` 次催促；步级催促受 `cooldownMs` 限制；每个会话同一时刻最多一个监督请求在飞；
- 只对 `status === "running"` 的主 agent 生效；
- 跳过 `subagent` / `side` 会话以及 `delegationDepth > 0` 的会话；
- 监督调用带超时，并随 turn abort 或插件卸载取消；
- 监督模型报错永不抛出——自动回退到静态文案；
- `enabled: false` 时什么都不注册。

## 🧪 开发与测试

零依赖、无需构建：插件就是一个纯 ESM 的 `index.js`，测试用假的 Cordis context 和假的 stream：

```bash
node --test test/index.test.mjs
```

10 个用例覆盖：连续两步无文字触发步级催促及注入消息结构、可见文字重置计数、收尾拦截、收尾有文字不拦、每轮上限、忽略子代理会话、监督返回 error / 抛异常回退静态文案、turn abort 不注入。

## 📄 许可证

[MIT](./LICENSE) © caseclose

---

<p align="center">
  <sub>如果它替你抽醒了主模型，给个 ⭐ 吧。</sub>
</p>
