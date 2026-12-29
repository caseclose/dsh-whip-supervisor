<div align="center">
  <img src="./icon.svg" width="92" height="92" alt="dsh-whip-supervisor icon" />
  <h1>dsh-whip-supervisor</h1>
  <p><strong>主模型沉默调工具、原地死循环、带报错草率收尾？让独立监工模型现场纠偏。</strong></p>
  <p>
    零依赖 Host-only 的 <a href="https://github.com/deepseek-ai">DeepSeek Harness</a>（DSH）运行时行为监工 ——<br />
    结合上下文现场快照、中英双语自动匹配、5 种人设预设、反敷衍水话、死循环打断、目标/验收收尾把关，<br />
    以及催促失败时的用户提醒、可选死循环暂停询问与一等公民 0-token 本地规则模式，通过 <code>agent.steer()</code> 注入精炼 <code>notice</code>。
  </p>
  <p>
    <a href="https://www.npmjs.com/package/dsh-whip-supervisor"><img src="https://img.shields.io/npm/v/dsh-whip-supervisor?style=flat-square&amp;logo=npm&amp;logoColor=white&amp;label=npm&amp;labelColor=18181B&amp;color=3A50F2" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/dsh-whip-supervisor"><img src="https://img.shields.io/badge/downloads-1.6k%2B-5C78FF?style=flat-square&amp;labelColor=18181B" alt="1.6k+ downloads" /></a>
    <a href="https://github.com/caseclose/dsh-whip-supervisor/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/caseclose/dsh-whip-supervisor/test.yml?style=flat-square&amp;logo=githubactions&amp;logoColor=white&amp;label=tests&amp;labelColor=18181B" alt="CI tests" /></a>
    <img src="https://img.shields.io/badge/DSH-0.3%20%7C%200.4-3A50F2?style=flat-square&amp;labelColor=18181B" alt="DSH 0.3 | 0.4" />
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
  <sub>左：无插件时连续只调工具、用户长时间看不到正文 &nbsp;·&nbsp; 右：启用后自动以 <code>notice</code> 注入上下文感知催促，界面渲染为提示行而非用户气泡</sub>
</p>

---

## 为什么需要它

| 常见痛点 | `dsh-whip-supervisor`（`v0.4.0`）的解法 |
| :--- | :--- |
| **长时间“深度求索中…”或单步慢命令干等**<br />连续调工具不写字，或一步 `bash` 跑超过一分钟没反馈 | **步数 + 耗时双维度监测**：连续 2 步无实质正文 **或** 沉默时长超过 `silentMsBeforeWhip`（默认 60s），自动注入现场催促（步级冷却 30s） |
| **“假开口”敷衍绕过监工**<br />主模型每步吐一句“让我看看 / Let me check”就骗过检测 | **反水话检测（`ignoreFillerText`）**：识别与工具调用伴生的短口水过渡语，不重置沉默计数，并明确告诉监工它在敷衍 |
| **原地死循环 / 鬼打墙重试**<br />主模型对着同一个报错反复重试 3~5 次，边道歉边撞墙 | **死循环打断（`doomLoopThreshold: 3`）**：监测相同工具参数连续重试或连续 `tool/result` 报错（即使中间有文字），带着脱敏报错摘要强制要求换思路或汇报卡点 |
| **静默收尾 或 带着未解决报错/未完成目标宣称“已完成”**<br />最后没写总结，或目标、验收清单、待办、子代理还没收齐就草率结案 | **三重收尾把关（`agent/turn-stopping`）**：无正文直接拦截催汇报；末次工具仍报错时走 PASS 验收；开启 `verifyGoalOnTurnEnd` 时再核对用户目标、DSH goal/todo、配置验收项与委派工作，粉饰完工则打回（监工异常 fail-open） |
| **监工“盲抽”说车轱辘话 / 英文会话突然插中文 / 想零成本启用**<br />只看工具名无法对症下药，连续催促重复原话，或不想为监工再花 token | **现场上下文快照 + 中英双语 + 5 种人设 + 一等公民 0-token 模式**：注入脱敏目标/报错与催促记忆；`localRuleMode: true` 时全程不调用监督 LLM，步级/收尾/死循环/验收全部走本地规则 |
| **PTC / Code 模式下全显示 `run_code` / 子代理或团队任务被丢下**<br />主会话长回合失灵，后台子代理静默收尾，或父会话在子任务未完成时宣称结束 | **PTC 子工具识别 + 子代理/委派工作盯梢**：监听 PTC/Code 子工具；`watchSubagents` 打断子代理死循环并拦截其静默收尾（只要求回报父 Agent）；`watchDelegatedWork` 在父会话收尾时核对未结束的 `subagent` / `job` / `team/task` |
| **连续催促无效或死循环熔断后默默放弃**<br />用户不知道监工已经停手 | **熔断告警 + 可选暂停询问**：`alertUserOnGiveUp` 实时派发 `whip-supervisor/alert` 并记录 `warn` 日志，同时通过 `agent.inject()` 排队一条 best-effort 会话上下文提示（DSH 中在下次 pre-step 生效，不唤醒空闲 driver）；`loopEscalation: ask-user` 时通过 `ctx.userQuestions.ask()` 暂停并请用户决定打断、暂停或放行 |

---

## 工作原理

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/workflow-zh-dark.png" />
    <img src="./assets/workflow-zh-light.png" width="100%" alt="dsh-whip-supervisor 四步横向工作流：监听与过滤、多维触发判定、上下文感知监督与清洗、安全注入与验收" />
  </picture>
</p>

- **步数 + 耗时双触发与反水话**：监听 `session/event` 中的 `user/message`、`assistant/message`、`tool/call`、`tool/result`、`tool/ptc-dispatch-start` 与 `tool/code-dispatch-start`。出现实质可见正文后立即清零 `silentStreak` 与 `consecutiveWhacks`（并中止过期的在途步级调用）；伴随工具调用的短口水话（如“让我看看”“好的，我再查一下”“Let me check”）默认不重置计数。连续沉默步数达到 `silentStepsBeforeWhip`（默认 `2`）或慢工具完成后沉默时长达到 `silentMsBeforeWhip`（默认 `60000ms`），通过 `cooldownMs`（默认 `30000ms`）即触发催促。
- **死循环实时打断**：连续 `doomLoopThreshold`（默认 `3`）次重复相同非空参数的工具调用，或连续 `3` 次 `tool/result` 报错，即使主模型在重试间隙输出了文字也会立即注入纠偏 `notice`；任意一次成功的 `tool/result` 立即清零连续报错计数。
- **收尾三把关（静默拦截 + 报错验收 + 目标/验收核对）**：监听 `agent/turn-stopping`（不受步级冷却限制）。若末条 assistant 无实质文字，立即拦截催汇报；若末条有文字但本轮末次工具仍为未解决报错且开启 `verifyOnToolError`，由监督模型判断是否已如实说明失败；若开启 `verifyGoalOnTurnEnd`，再核对用户目标、`goal/change`、`todo/write`、配置项 `acceptanceCriteria`、对话清单以及未完成的委派工作（输出 `PASS` 即放行，监督异常时严格 fail-open）。
- **催促失败提醒与可选死循环暂停**：连续催促达到 `maxConsecutiveWhacks` 或死循环熔断后，默认派发 `whip-supervisor/alert` 事件、记录 `warn` 日志，并经 `agent.inject()` 排队一条 best-effort 会话上下文提示（DSH 中不唤醒空闲 driver，仅下次 pre-step 生效）。`loopEscalation: ask-user` 时通过 Cordis `ctx.inject(['userQuestions'])` 优先调用 `ctx.userQuestions.ask()` 暂停并询问；服务不可用时回退为原有 steer 打断。
- **上下文快照、双语、人设与梯度升级**：`contextAware: true` 时向监督模型提供脱敏后的用户目标、工具目标参数（自动屏蔽 `Bearer` / `sk-` / `ghp_` / `API_KEY=...` 等凭据片段）、错误摘要与上一次催促记忆；按 `language: auto` 自动匹配中/英文输出；开启 `tieredEscalation: true` 时第 1 次连续步级提醒走 0ms / 0-token 本地上下文模板，第 2 次起升级调用监督 LLM。
- **中途插话重置与依从率统计**：收到真实人类 `user/message`（`source.kind === "user"`）时自动刷新本轮配额与上下文目标；`turn/end` 时对发生过介入的回合记录一行依从率（Compliance Rate）日志。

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
      "text": "你读完 src/auth.ts 跑了两遍 npm test 都没吭声，测试到底卡在哪个用例了？先向用户说清进展再继续。"
    }
  ],
  "source": {
    "kind": "whip-supervisor",
    "form": "notice",
    "summary": "监工：催主模型开口汇报进展"
  }
}
```

**清洗与脱敏管线**：
1. 拼入监督 prompt 前的工具名、目标路径/命令与错误摘要均剥离控制符/换行/反引号并截断，且自动脱敏 `Bearer`、`sk-*`、`ghp_*`、`*TOKEN=*`、`*API_KEY=*` 等常见敏感片段；
2. 监督输出折叠换行与多余空白，剥离首尾引号、角色前缀（如 `监工：`、`Supervisor:`）及 Markdown 加粗 `**`；
3. 按 `maxNudgeChars`（默认 `140`）截断；步级/收尾/死循环调用失败或输出为空时，自动按当前语言降级为内置静态回退文案（报错验收门禁则 fail-open 直接放行）。

</details>

---

## 快速安装

在 DSH 的插件管理器或 **Plugins 面板 → Add plugin** 中任选一种方式：

**1. 从 npm 安装（推荐）**

```text
plugin_manager({ action: "install_bundle", target: "dsh-whip-supervisor", enabled: true })
```

也可以在终端直接安装到 web profile：

```bash
dsh plugin --profile web add dsh-whip-supervisor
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

- **DeepSeek Harness**：`>=0.3.0-rc.2 <0.5.0-0`（已完整适配并验证 `0.4.0-rc.1` Session V4 与 `0.3.x`），Node.js `>=20`。
- **可用监督模型**：插件默认路由为 `provider: deepseek-account`、`model: deepseek-flash`、`reasoningEffort: off`。如果你未登录 DeepSeek 账号，可在 **DSH 设置页表单** 或 `cordis.patch.yml` 中改为任意已注册的 LLM provider / model；未配置或调用失败时自动降级到对应语言的静态回退文案，绝不抛错。

---

## 配置指南

插件导出原生 **Schemastery `Config` schema**（全部字段声明 `.volatile()`，支持 `language` / `persona` / `loopEscalation` 下拉枚举），可直接在 DeepSeek Harness 设置页实时热改，也可以在 profile 的 `cordis.patch.yml` 中声明式覆盖：

> [!IMPORTANT]
> 在 profile 的 `cordis.patch.yml` 中用相同 `id: dsh-whip-supervisor` 覆盖时，**匹配项会整体替换 `config`**，建议保留所需字段。

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: deepseek-account   # 任意已注册的 DSH llm provider
    model: deepseek-flash
    reasoningEffort: off
    language: auto               # auto | zh | en
    persona: whip                # whip | pm | gentle | strict | custom
    contextAware: true
    tieredEscalation: false      # true 时第 1 鞭走 0-token 本地模板，第 2 鞭起调监督 LLM
    maxTokens: 160
    temperature: 0.9
    timeoutMs: 15000
    maxWhacksPerTurn: 12
    maxConsecutiveWhacks: 3
    cooldownMs: 30000
    silentStepsBeforeWhip: 2
    silentMsBeforeWhip: 60000
    whipOnToolOnlyStep: true
    ignoreFillerText: true
    doomLoopThreshold: 3
    verifyOnToolError: true
    verifyGoalOnTurnEnd: true
    acceptanceCriteria: ""
    alertUserOnGiveUp: true
    loopEscalation: steer          # steer | ask-user
    localRuleMode: false           # true = 全程 0-token 本地规则，不调用监督 LLM
    watchSubagents: false
    watchDelegatedWork: true
    maxNudgeChars: 140
```

### 常用预设速查

<details>
<summary><strong>展开 5 套常用配置预设（纯本地 0-token / 专业 PM 省钱档 / 温和提醒 / 仅收尾验收 / 自定义网关）</strong></summary>

<br />

**纯本地规则 0-token 档（不调用监督 LLM，适合费用敏感场景）**

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    localRuleMode: true
    language: auto
    verifyOnToolError: true
    verifyGoalOnTurnEnd: true
    alertUserOnGiveUp: true
    doomLoopThreshold: 3
```

**专业 PM + 省钱梯度档（第 1 鞭 0-token 本地提醒，第 2 鞭升级 PM 语气监督 LLM）**

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: deepseek-account
    model: deepseek-flash
    reasoningEffort: off
    language: auto
    persona: pm
    tieredEscalation: true
    contextAware: true
    doomLoopThreshold: 3
    verifyOnToolError: true
```

**温和提醒（每轮最多 3 次，连续 2 次熔断，60 秒冷却）**

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: deepseek-account
    model: deepseek-flash
    reasoningEffort: off
    persona: gentle
    maxWhacksPerTurn: 3
    maxConsecutiveWhacks: 2
    cooldownMs: 60000
    silentStepsBeforeWhip: 3
    silentMsBeforeWhip: 90000
```

**仅收尾兜底与死循环防护（平时安静，只在静默/报错收尾或死循环时出手）**

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: deepseek-account
    model: deepseek-flash
    reasoningEffort: off
    whipOnToolOnlyStep: false
    doomLoopThreshold: 3
    verifyOnToolError: true
    maxWhacksPerTurn: 4
    maxConsecutiveWhacks: 2
```

**切换自定义网关 / 其它 provider + 自定义人设提示词**

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: my-gateway         # 替换为 profile 中已注册的 provider 名称
    model: fast-chat-model
    reasoningEffort: ""          # 留空则不透传 reasoningEffort
    persona: custom
    customSystemPrompt: "你是冷静务实的工程架构师，只输出一句简短提醒，要求主模型立刻向用户同步阶段结论与风险。"
    timeoutMs: 12000
```

</details>

### 完整配置项（32 项全 `.volatile()` 热更新）

| 选项 | 类型 | 默认值 | 说明 |
| :--- | :--- | :--- | :--- |
| `enabled` | `boolean` | `true` | 设为 `false` 时即时停用所有鞭策注入（支持设置页热切换） |
| `provider` | `string` | `"deepseek-account"` | 监督模型所属的 DSH LLM provider |
| `model` | `string` | `"deepseek-flash"` | 监督模型 ID |
| `reasoningEffort` | `string` | `"off"` | 非空时透传；遇 `UNSUPPORTED_REASONING_EFFORT` 自动去掉后重试一次，设 `""` 可省略 |
| `language` | `"auto" \| "zh" \| "en"` | `"auto"` | 催促语言：`auto` 自动匹配用户本轮提问语言，也可锁定中文或英文 |
| `persona` | `"whip" \| "pm" \| "gentle" \| "strict" \| "custom"` | `"whip"` | 监工人设预设（暴躁监工 / 专业 PM / 温和提醒 / 强硬甲方 / 自定义） |
| `customSystemPrompt` | `string` | `""` | 当 `persona: "custom"` 时使用的自定义监督系统提示词 |
| `contextAware` | `boolean` | `true` | 向监督模型提供脱敏用户目标、近期工具目标/报错、上一次催促记忆与升级提示 |
| `tieredEscalation` | `boolean` | `false` | 开启后第 1 次连续步级提醒走 0ms / 0-token 本地模板，第 2 次起升级调监督 LLM |
| `maxTokens` | `number` | `160` | 监督模型最大输出 token（下限 `16`） |
| `temperature` | `number` | `0.9` | 监督模型采样温度（`0`–`2`） |
| `timeoutMs` | `number` | `15000` | 单次监督调用超时毫秒数（下限 `1000`） |
| `maxWhacksPerTurn` | `number` | `12` | 单轮催促硬上限（设为 `0` 等效停用注入） |
| `maxConsecutiveWhacks` | `number` | `3` | 主模型未开口前的连续催促熔断上限（下限 `1`）；出现实质正文即清零 |
| `cooldownMs` | `number` | `30000` | 步级与死循环催促最小间隔毫秒数（**不阻塞 `agent/turn-stopping` 收尾把关**） |
| `silentStepsBeforeWhip` | `number` | `2` | 触发步级催促所需的连续沉默工具步数（下限 `1`） |
| `silentMsBeforeWhip` | `number` | `60000` | 沉默耗时阈值（毫秒，慢工具完成后即使未达步数也触发；`0` 关闭） |
| `whipOnToolOnlyStep` | `boolean` | `true` | 是否启用步级沉默催促（关闭后仍保留收尾把关与死循环检测） |
| `ignoreFillerText` | `boolean` | `true` | 伴随工具调用的短口水过渡话（如“让我看看”“Let me check”）不重置沉默计数 |
| `doomLoopThreshold` | `number` | `3` | 连续相同参数工具调用或连续工具报错的打断阈值（`0` 关闭） |
| `verifyOnToolError` | `boolean` | `true` | 末次工具仍为未解决报错时，在 `turn-stopping` 运行 PASS 收尾验收（异常 fail-open） |
| `verifyGoalOnTurnEnd` | `boolean` | `true` | 收尾时核对用户目标、DSH goal/todo、验收清单与未完成委派工作（异常 fail-open） |
| `acceptanceCriteria` | `string` | `""` | 可选显式验收标准/清单（支持换行、分号或条目列表） |
| `alertUserOnGiveUp` | `boolean` | `true` | 连续催促失败或死循环熔断时派发 `whip-supervisor/alert`、记录 `warn`，并经 `agent.inject()` 排队 best-effort 会话提示 |
| `loopEscalation` | `"steer" \| "ask-user"` | `"steer"` | 死循环升级策略：默认 steer 打断；`ask-user` 时通过 DSH `userQuestions` 暂停并询问用户 |
| `localRuleMode` | `boolean` | `false` | 一等公民 0-token 本地规则模式：全程不调用监督 LLM |
| `watchSubagents` | `boolean` | `false` | 可选子代理督导（打断死循环并拦截静默收尾，只要求回报父 Agent，绝不催其对用户说话） |
| `watchDelegatedWork` | `boolean` | `true` | 父会话收尾时核对尚未结束的子代理、job 与 team task |
| `maxNudgeChars` | `number` | `140` | 清洗后催促文案的最大截断长度（下限 `10`） |
| `fallbackStep` | `string` | 内置双语文案 | 步级监督失败时的静态回退文案（未修改时按语言自动切换中/英） |
| `fallbackTurn` | `string` | 内置双语文案 | 静默收尾监督失败时的静态回退文案（未修改时按语言自动切换中/英） |
| `fallbackDoomLoop` | `string` | 内置双语文案 | 死循环打断监督失败时的静态回退文案（未修改时按语言自动切换中/英） |

---

## 安全阀

插件围绕“**绝不干扰主任务、绝不失控刷屏、绝不跨轮串扰、绝不泄露凭据**”设计了 6 道保护机制：

- **双层频次与并发限制**：单轮总上限 `maxWhacksPerTurn`（`12`）+ 连续无效熔断 `maxConsecutiveWhacks`（`3`，实质开口即清零）；步级与死循环受 `cooldownMs` 冷却约束；单会话单并发 `inflight`。
- **防跨轮竞态与完整取消链路**：每轮维护独立 `AbortController`，结合 `timeoutMs`、外部 `signal`（含 `agent/turn-stopping` hook 取消信号）、主模型提前开口、中途用户插话及插件 `dispose`；注入前二次校验会话状态归属、轮次号与 epoch，杜绝跨轮串扰。
- **提示词防注入与凭据脱敏**：工具名、参数目标、报错摘要与用户目标均剥离换行/控制符/反引号并截断，自动脱敏 `Bearer`、`sk-*`、`ghp_*`、`API_KEY=*` 等常见密钥模式。
- **精准会话隔离与 Fail-open 验收**：默认跳过 `subagent` 与 `side` 会话；即使开启 `watchSubagents`，`side` 会话仍严格忽略，且子代理仅启用死循环看门狗、静默收尾回报父 Agent 与 `verifyOnToolError` 检查（绝不催其对用户说话）；报错收尾验收门禁在监督模型异常时严格 fail-open 放行。
- **会话销毁零泄漏与故障静默降级**：监听 `agent/disposed` 清理状态与待消费目标；遇 `UNSUPPORTED_REASONING_EFFORT` 自动去掉后重试一次；超时或异常静默降级静态文案。
- **全字段热更新与零运行时依赖**：32 项配置均声明 `.volatile()` 支持 DSH 设置页实时生效，核心仅单文件纯 ESM，零运行时外部依赖。

---

## 开发与测试

零运行时依赖、无需构建步骤：整个插件就是一个纯 ESM 文件 `index.js`，测试使用 Node 原生测试运行器配合模拟的 Cordis context 与流式响应：

```bash
npm test
# 或直接执行：node --test test/index.test.mjs
```

**70 项单元测试**全面覆盖：
- 模块导出契约、`buildConfigSchema`（含 `z.union` / `z.const` 枚举与全字段 `.volatile()`）
- 步级沉默触发、长回合开口清零、连续无效熔断、`maxWhacksPerTurn` 硬上限、`cooldownMs` 冷却边界
- `agent/turn-stopping` 静默收尾拦截、取消信号竞态、`turn/end` / 切轮 / 提前开口 / `agent/disposed` 清理
- 中途人类 `user/message` steer 配额刷新、`user/message` 先于 `turn/start` 的意图捕获
- 中英双语自动匹配与手动覆盖、上下文现场快照与敏感凭据自动脱敏、上一次催促记忆防重复
- 5 种人设预设与 `customSystemPrompt`、0-token 一级梯度提醒（`tieredEscalation`）
- 慢工具耗时触发（`silentMsBeforeWhip`）、反口水敷衍话检测（`ignoreFillerText`）
- 死循环打断（相同参数重复调用 + 连续 `tool/result` 报错）、`tool/ptc-dispatch-start` & `tool/code-dispatch-start` & `tool/ptc-dispatch` 完整识别
- DSH `0.4.0-rc.1` 专项：`agent/paused` / `agent/resumed` 审批暂停冻结计时、`assistant/message` `interrupted: true` 忽略、PTC 内层报错防外层 `run_code` 掩盖、记账/等待轮询工具（`todo_write` / `wait_agent` / `job_output` 等）豁免、V4 `tool/result` 与 `origin: "rewind"` 会话兼容
- `verifyOnToolError` 收尾验收（假完工拦截 / `PASS` 放行 / 异常 fail-open / 报错已修复跳过）
- 可选子代理死循环看门狗（`watchSubagents`）与 `side` 会话严格隔离、回合依从率汇总日志、`UNSUPPORTED_REASONING_EFFORT` 自动重试
- 目标/验收收尾门禁（`verifyGoalOnTurnEnd`）、催促失败用户提醒、`loopEscalation: ask-user`、委派工作盯梢与 `localRuleMode` 全程 0-token

<details>
<summary><strong>项目目录结构</strong></summary>

```text
dsh-whip-supervisor/
├── index.js              # Host-only 插件核心实现（纯 ESM，零运行时依赖）
├── cordis.patch.yml      # Bundle 默认配置补丁
├── locale/               # DSH 插件商店中英文元信息（zh.json / en.json）
├── test/index.test.mjs   # 70 项 Node 原生单元测试
├── scripts/              # DSH 版本兼容与插件市场状态巡检脚本
├── docs/                 # GitHub Pages 项目展示主页与交互式配置器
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
  <sub>如果它替你抽醒了闷头干活或陷入死循环的主模型，欢迎点个 ⭐ Star 支持一下。</sub>
</p>
