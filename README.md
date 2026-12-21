<div align="center">
  <img src="./icon.svg" width="92" height="92" alt="dsh-whip-supervisor icon" />
  <h1>dsh-whip-supervisor</h1>
  <p><strong>主模型只顾闷头调工具不说话？让另一个独立模型来抽它鞭子。</strong></p>
  <p>
    Host-only 的 <a href="https://github.com/deepseek-ai">DeepSeek Harness</a>（DSH）插件 —— 监听主会话沉默步骤与收尾时机，<br />
    请独立监督模型现场生成一句中文催促，通过 <code>agent.steer()</code> 作为 <code>notice</code> 注入上下文，让主模型立刻开口汇报。
  </p>
  <p>
    <a href="https://www.npmjs.com/package/dsh-whip-supervisor"><img src="https://img.shields.io/npm/v/dsh-whip-supervisor?style=flat-square&amp;logo=npm&amp;logoColor=white&amp;label=npm&amp;labelColor=18181B&amp;color=3A50F2" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/dsh-whip-supervisor"><img src="https://img.shields.io/npm/dm/dsh-whip-supervisor?style=flat-square&amp;label=downloads&amp;labelColor=18181B&amp;color=5C78FF" alt="npm downloads" /></a>
    <a href="https://github.com/caseclose/dsh-whip-supervisor/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/caseclose/dsh-whip-supervisor/test.yml?style=flat-square&amp;logo=githubactions&amp;logoColor=white&amp;label=tests&amp;labelColor=18181B" alt="CI tests" /></a>
    <img src="https://img.shields.io/badge/DSH-%5E0.3.0--rc.2-3A50F2?style=flat-square&amp;labelColor=18181B" alt="DSH ^0.3.0-rc.2" />
    <img src="https://img.shields.io/badge/Node-%3E%3D20-16A34A?style=flat-square&amp;logo=node.js&amp;logoColor=white&amp;labelColor=18181B" alt="Node >=20" />
    <img src="https://img.shields.io/badge/deps-0-16A34A?style=flat-square&amp;labelColor=18181B" alt="Zero dependencies" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-F59E0B?style=flat-square&amp;labelColor=18181B" alt="MIT license" /></a>
  </p>
  <p>
    <strong>简体中文</strong> · <a href="./README.en.md">English</a>
    &nbsp;&nbsp;|&nbsp;&nbsp;
    <a href="https://caseclose.github.io/dsh-whip-supervisor/"><strong>🌐 项目主页</strong></a> ·
    <a href="#为什么需要它">核心能力</a> ·
    <a href="#工作原理">工作原理</a> ·
    <a href="#快速安装">快速安装</a> ·
    <a href="#配置指南">配置指南</a> ·
    <a href="#安全阀">安全阀</a> ·
    <a href="#开发与测试">开发测试</a>
  </p>
</div>

<br />

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/preview-zh-dark.png" />
    <img src="./assets/preview-zh-light.png" width="100%" alt="dsh-whip-supervisor 启用前后对话流对比：连续两步沉默调工具后自动注入金色 notice，主模型立刻开口汇报进展" />
  </picture>
  <sub>左：无插件时连续只调工具、用户长时间看不到正文 &nbsp;·&nbsp; 右：启用后自动以 <code>notice</code> 注入催促，界面渲染为上下文提示行而非用户气泡</sub>
</p>

---

## 为什么需要它

| 常见痛点 | `dsh-whip-supervisor` 的解法 |
| :--- | :--- |
| **长时间“深度求索中…”**<br />对话里只不断刷出思考和工具调用行，用户不知道卡在哪 | **步级监测**：同一轮连续 2 步只调工具且无可见文字，自动请监工写一句催促（步级冷却 30s） |
| **长任务前两分钟就把配额打光**<br />复杂 PTC 长回合几十步，旧版固定 3 次打完后整轮彻底失声 | **连续无效熔断 + 长回合配额**：主模型开口即清零连续无效计数（默认 `maxConsecutiveWhacks: 3`），单轮硬上限 `12`，中途用户插话（`busyEnter: steer`）还会自动刷新配额 |
| **静默收尾**<br />一轮跑完了，界面上连一句总结文字都没有 | **收尾拦截**：在 `agent/turn-stopping` 时若最后一条 assistant 仍无文字，立即拦截再催一次（不受步级冷却限制） |
| **PTC 下工具名清一色都是 `run_code`**<br />监督模型看不到主模型实际在干什么 | **PTC 子工具感知**：监听 `tool/ptc-dispatch-start`，把真实子工具名（`bash`、`read`、`glob` 等，经防注入清洗截断）传给监督模型 |
| **担心监督模型慢、挂掉或跨轮误伤**<br />额外模型调用不能拖慢、打断主任务，更不能串到下一轮 | **严密取消与兜底**：每轮独立 `AbortController`、`turn/end` 与 `agent/disposed` 立即取消并清理状态；超时或异常静默回退内置静态文案 |
| **不想干扰子代理**<br />后台 `subagent` / `side` 本就不需要对用户说话 | **精准隔离**：自动跳过 `subagent`、`side` 以及 `delegationDepth > 0` 的委派会话 |

---

## 工作原理

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/workflow-zh-dark.png" />
    <img src="./assets/workflow-zh-light.png" width="100%" alt="dsh-whip-supervisor 四步横向工作流：监听与过滤、双触发判定、独立监督与清洗、安全注入开口，以及底部全局安全阀" />
  </picture>
</p>

- **步级触发**：监听 `session/event` 中的 `assistant/message` 与 `tool/ptc-dispatch-start`。一旦消息出现非空 `text` 块，立即清零 `silentStreak` 与 `consecutiveWhacks`（并中止过期的在途步级调用）；若仅含 `tool-call` 且连续达到 `silentStepsBeforeWhip`（默认 `2`）步、通过 `cooldownMs`（默认 `30000`）步级冷却，且未触及连续熔断或单轮上限，则触发监督调用。
- **收尾拦截**：监听 `agent/turn-stopping`。若本轮确实产出过 assistant 消息但最后一条仍无可见文字，且未触及 `maxConsecutiveWhacks` / `maxWhacksPerTurn` 上限，立即再次拦下（**不受 `cooldownMs` 步级冷却限制**）——`agent.steer()` 会驱动主循环多跑一步开口汇报。
- **中途插话重置**：当运行中途收到真实人类 `user/message`（`source.kind === "user"`，例如 `busyEnter: steer` 追加新需求）时，自动中止旧在途步级请求并重置沉默与催促配额；`whip-supervisor` 自身 notice 与 `runtime-context` 等系统消息不会误触发重置。
- **清洗与注入**：监督模型（默认 `deepseek-account / deepseek-flash`，`reasoningEffort: off`，可在 DSH 插件设置页表单或 `cordis.patch.yml` 中修改）通过 `ctx.llm.stream()` 生成文本，经清洗后包装成 `source: { kind: "whip-supervisor", form: "notice" }` 注入主模型上下文，UI 将其显示为上下文注入行而不是伪造用户气泡。

<details>
<summary><strong>查看实际注入的 <code>notice</code> 消息结构与文本清洗规则</strong></summary>

<br />

```json
{
  "id": "<uuid>",
  "role": "user",
  "content": [
    {
      "type": "text",
      "text": "连续 6 步只调工具没说话，立刻用一两句中文汇报进展。"
    }
  ],
  "source": {
    "kind": "whip-supervisor",
    "form": "notice",
    "summary": "监工：催主模型开口汇报进展"
  }
}
```

**清洗管线（`sanitizeNudge` & `sanitizeToolName`）**：
1. 拼入监督 prompt 前的工具名先剥离 `\r` / `\n` / `\t` 并截断至 48 字符，防止换行注入；
2. 监督输出折叠所有换行与连续空白为单个空格；
3. 去除首尾引号与包裹符号（`"`、`'`、`“”`、`「」`、`『』`、`《》`、`*`）；
4. 剥离可能冒出的角色前缀（如 `监工：`、`监督者：`、`Supervisor:`）及 Markdown 加粗 `**`；
5. 按 `maxNudgeChars`（默认 `140`）截断；若清洗后为空则自动降级为内置静态回退文案。

</details>

---

## 快速安装

在 DSH 的插件管理器或 **Plugins 面板 → Add plugin** 中任选一种方式：

**1. 从 npm 安装（推荐）**

```text
plugin_manager({ action: "install_bundle", target: "dsh-whip-supervisor", enabled: true })
```

**2. 直接从 GitHub 安装**

```text
plugin_manager({ action: "install_bundle", target: "github:caseclose/dsh-whip-supervisor", enabled: true })
```

**3. 从本地目录安装**

```text
plugin_manager({ action: "install_bundle", target: "/path/to/dsh-whip-supervisor", enabled: true })
```

> [!TIP]
> 开启 HMR 时，新安装的 bundle **无需重启**即可热生效。可用 `set_bundle` 临时开关 `dsh-whip-supervisor`，或用 `remove_bundle` 彻底卸载。

### 前置条件

- **DeepSeek Harness**：`0.3.0-rc.2` 或兼容的 `0.3.x`（已通过 `engines.dsh` 声明），Node.js `>=20`。
- **可用监督模型**：插件默认路由为 `provider: deepseek-account`、`model: deepseek-flash`、`reasoningEffort: off`。如果你未登录 DeepSeek 账号，建议在 **DSH 设置页表单** 或 `cordis.patch.yml` 中改为自己已配置的任意 LLM provider / model（自建网关、第三方兼容接口等）；未配置或调用失败时会自动降级到内置静态中文催促文案，绝不报错。

---

## 配置指南

插件已导出原生 **Schemastery `Config` schema**，可直接在 DeepSeek Harness 插件设置页的表单里修改 `provider`、`model`、上限与冷却时间；也可以通过 profile 的 `cordis.patch.yml` 声明式覆盖：

> [!IMPORTANT]
> 在你 profile 的 `cordis.patch.yml` 中用相同 `id: dsh-whip-supervisor` 覆盖时，**匹配项会整体替换 `config`**，建议保留你需要的全部字段。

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
    maxWhacksPerTurn: 12
    maxConsecutiveWhacks: 3
    cooldownMs: 30000
    silentStepsBeforeWhip: 2
    whipOnToolOnlyStep: true
    maxNudgeChars: 140
    # fallbackStep / fallbackTurn 可自定义监督失败时的静态回退文案
```

### 常用预设速查

<details>
<summary><strong>展开 3 套常用配置预设（温和提醒 / 仅收尾兜底 / 第三方自定义网关）</strong></summary>

<br />

**温和提醒（每轮最多 3 次，连续 2 次熔断，60 秒冷却）**

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: deepseek-account
    model: deepseek-flash
    reasoningEffort: off
    maxWhacksPerTurn: 3
    maxConsecutiveWhacks: 2
    cooldownMs: 60000
    silentStepsBeforeWhip: 3
```

**仅收尾兜底（过程完全不打扰，只在静默结束前拦一次）**

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: deepseek-account
    model: deepseek-flash
    reasoningEffort: off
    whipOnToolOnlyStep: false
    maxWhacksPerTurn: 1
    maxConsecutiveWhacks: 1
```

**切换自定义网关 / 其它 provider**

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: my-gateway         # 替换为 profile 中已注册的 provider 名称
    model: fast-chat-model
    reasoningEffort: ""          # 留空则不向该 provider 透传 reasoningEffort
    maxWhacksPerTurn: 12
    maxConsecutiveWhacks: 3
    timeoutMs: 12000
```

</details>

### 完整配置项

| 选项 | 类型 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `enabled` | `boolean` | `true` | 设为 `false` 时即时停用所有鞭策注入（支持设置页热切换） |
| `provider` | `string` | `"deepseek-account"` | 监督模型所属的 DSH LLM provider |
| `model` | `string` | `"deepseek-flash"` | 监督模型 ID |
| `reasoningEffort` | `string` | `"off"` | 非空字符串时透传给监督模型；遇到不支持该参数的模型（`UNSUPPORTED_REASONING_EFFORT`）自动去掉后重试一次，也可直接设为空串 `""` 省略 |
| `maxTokens` | `number` | `160` | 监督模型最大输出 token（下限 `16`） |
| `temperature` | `number` | `0.9` | 监督模型采样温度（`0`–`2`） |
| `timeoutMs` | `number` | `15000` | 单次监督调用超时毫秒数（下限 `1000`） |
| `maxWhacksPerTurn` | `number` | `12` | 单轮催促硬上限（设为 `0` 等效停用注入） |
| `maxConsecutiveWhacks` | `number` | `3` | 主模型未开口前的连续催促熔断上限（下限 `1`）；出现可见 `text` 立即清零 |
| `cooldownMs` | `number` | `30000` | 步级催促最小时间间隔（毫秒；**仅约束步级触发，不阻塞 `agent/turn-stopping` 收尾拦截**） |
| `silentStepsBeforeWhip` | `number` | `2` | 触发步级催促所需的连续无文字工具步数（下限 `1`） |
| `whipOnToolOnlyStep` | `boolean` | `true` | 是否启用步级催促（关闭后仅保留收尾拦截） |
| `maxNudgeChars` | `number` | `140` | 清洗后催促文案的最大截断长度（下限 `10`） |
| `fallbackStep` | `string` | 内置中文文案 | 步级监督调用失败/超时/空回复时的静态回退文案 |
| `fallbackTurn` | `string` | 内置中文文案 | 收尾拦截调用失败/超时/空回复时的静态回退文案 |

---

## 安全阀

插件围绕“**绝不干扰主任务、绝不失控刷屏、绝不跨轮串扰**”设计了 6 道保护机制：

- **双层频次与并发限制**：单轮总上限 `maxWhacksPerTurn`（默认 `12`）+ 连续无效熔断 `maxConsecutiveWhacks`（默认 `3`，开口即重置）；步级触发受 `cooldownMs` 冷却约束；单会话同时最多仅允许 1 个在途监督请求（`inflight`）。
- **防跨轮竞态与完整取消链路**：每轮维护独立 `AbortController`，结合 `timeoutMs`、外部 `signal`（含 `agent/turn-stopping` hook 的取消信号）、主模型提前开口、中途用户插话及插件 `dispose`；`turn/end`、收尾取消或切轮时立即中止在途请求，并在 `agent.steer()` 前再次校验状态归属与轮次号，杜绝旧轮催促注入新轮。
- **会话销毁内存回收**：监听 `agent/disposed`，及时中止在途请求并从内部 `states` Map 删除该会话，长驻运行零泄漏。
- **会话精准隔离**：自动忽略 `origin === "subagent"`、`origin === "side"` 以及 `delegationDepth > 0` 的派生会话。
- **故障静默降级**：监督模型遇到 `UNSUPPORTED_REASONING_EFFORT` 时自动去掉 `reasoningEffort` 重试一次；其余错误、超时或空输出永不向上抛错，自动回退内置静态中文催促文案。
- **设置页热改与零依赖**：全部配置字段均声明 `.volatile()` 支持 DSH 设置页实时热改（`enabled: false` 即时停用）；零运行时外部依赖（`@deepseek-ai/schemastery` 仅为可选宿主 peer）。

---

## 开发与测试

零运行时依赖、无需构建步骤：整个插件就是一个纯 ESM 文件 `index.js`，测试使用 Node 原生测试运行器配合模拟的 Cordis context 与流式响应：

```bash
npm test
# 或直接执行：node --test test/index.test.mjs
```

20 项单元测试全面覆盖：
- 模块导出契约（`name` / `inject` / `DEFAULTS` / `buildConfigSchema`）
- 连续两步 tool-only 触发步级催促、文本清洗、`notice` 结构与通用系统提示词
- 出现可见 `text` 后重置 `silentStreak` 与 `consecutiveWhacks`（长回合持续有效）
- 顽固沉默达到 `maxConsecutiveWhacks` 后自动熔断
- `agent/turn-stopping` 收尾拦截（无文字拦截 / 已有文字放行）
- `maxWhacksPerTurn` 单轮总硬上限
- `cooldownMs` 步级冷却生效且不阻塞 `agent/turn-stopping`
- `turn/end`、切轮 `turn/start` 与在途期间主模型开口的取消及防跨轮注入校验
- `agent/disposed` 中止在途调用并释放 `states` 状态
- 中途人类 `user/message` steer 重置配额且忽略非用户 notice
- `tool/ptc-dispatch-start` 真实子工具名采集与工具名去换行截断防注入
- 忽略 `subagent` / `side` 会话、监督流报错与抛异常静态回退、外部 `signal` 中止拒绝注入

<details>
<summary><strong>项目目录结构</strong></summary>

```text
dsh-whip-supervisor/
├── index.js              # Host-only 插件核心实现（纯 ESM，零运行时依赖）
├── cordis.patch.yml      # Bundle 默认配置补丁
├── locale/               # DSH 插件商店中英文元信息（zh.json / en.json）
├── test/index.test.mjs   # 20 项 Node 原生单元测试
├── docs/                 # GitHub Pages 项目展示主页
├── assets/               # 图标与 README 双主题预览图
└── icon.svg              # 插件矢量图标
```

</details>

---

## 更新日志与许可证

- 更新记录详见 [CHANGELOG.md](./CHANGELOG.md)
- 交互式演示与可视化配置器请访问 **[项目主页](https://caseclose.github.io/dsh-whip-supervisor/)**
- 问题反馈与建议欢迎提交 [GitHub Issue](https://github.com/caseclose/dsh-whip-supervisor/issues)
- 本项目基于 [MIT](./LICENSE) 协议开源 © caseclose

> This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.

<p align="center">
  <br />
  <sub>如果它替你抽醒了闷头干活的主模型，欢迎点个 ⭐ Star 支持一下。</sub>
</p>
