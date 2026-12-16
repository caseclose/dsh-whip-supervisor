<div align="center">
  <img src="./icon.svg" width="92" height="92" alt="dsh-whip-supervisor icon" />
  <h1>dsh-whip-supervisor</h1>
  <p><strong>Main model only thinking and calling tools? Let a separate model whip it into talking.</strong></p>
  <p>
    A host-only <a href="https://github.com/deepseek-ai">DeepSeek Harness</a> (DSH) plugin — watches main-agent silent streaks and turn endings,<br />
    asks an independent supervisor model for a one-line Chinese nudge, and injects it via <code>agent.steer()</code> as a <code>notice</code>.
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
    <a href="./README.md">简体中文</a> · <strong>English</strong>
    &nbsp;&nbsp;|&nbsp;&nbsp;
    <a href="https://caseclose.github.io/dsh-whip-supervisor/?lang=en"><strong>🌐 Project Page</strong></a> ·
    <a href="#why-this-plugin">Why</a> ·
    <a href="#how-it-works">How it works</a> ·
    <a href="#installation">Install</a> ·
    <a href="#configuration">Config</a> ·
    <a href="#safety-valves">Safety</a> ·
    <a href="#development">Dev</a>
  </p>
</div>

<br />

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/preview-en-dark.png" />
    <img src="./assets/preview-en-light.png" width="100%" alt="Before and after comparison showing dsh-whip-supervisor injecting a context notice after two silent tool-only steps so the main model speaks up" />
  </picture>
  <sub>Left: consecutive tool-only steps leave the user with zero visible text &nbsp;·&nbsp; Right: supervisor injects a context <code>notice</code> (never a fake user bubble)</sub>
</p>

---

## Why this plugin

| Pain point | What `dsh-whip-supervisor` does |
| :--- | :--- |
| **Stuck in silent thinking loops**<br />The conversation only prints thinking and tool rows with no status update | **Step-level watch**: triggers one supervisor nudge after 2 consecutive tool-only assistant messages with no visible text |
| **Silent turn endings**<br />A turn wraps up and the user still hasn't seen a single line of text | **Turn-stopping interception**: hooks `agent/turn-stopping` and steers once more so the loop runs an extra step to report |
| **Hard-coded prompts feel robotic**<br />Static reminders repeat the same line regardless of context | **Context-aware nudges**: passes the silent streak count, total steps/tool calls, and recent tool names to the supervisor model |
| **What if the supervisor fails or hangs?**<br />An auxiliary LLM call must never stall or break the main task | **Non-blocking fallback**: enforces a 15s timeout, cancels on turn abort / dispose, and falls back to built-in static lines |
| **Don't disturb background agents**<br />Subagents and side tasks shouldn't be asked to talk to the user | **Strict session isolation**: skips `subagent`, `side`, and any session with `delegationDepth > 0` |

---

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/workflow-en-dark.png" />
    <img src="./assets/workflow-en-light.png" width="100%" alt="Four-step horizontal workflow of dsh-whip-supervisor: Watch and Filter, Dual Triggers, Supervise and Clean, Steer Notice, backed by global Safety Valves" />
  </picture>
</p>

- **Step-level trigger** — listens to `assistant/message` on `session/event`. Any non-empty `text` block immediately resets `silentStreak`. After `silentStepsBeforeWhip` (default `2`) consecutive tool-only messages and once `cooldownMs` (default `30000`) has elapsed, the plugin calls the supervisor.
- **Turn-stopping interception** — listens to `agent/turn-stopping`. If the turn produced assistant messages yet the last one still had no visible text (and the per-turn cap has not been reached), it steers once more so the agent runs another step.
- **Sanitized notice injection** — calls the supervisor route (default `deepseek-account / deepseek-flash`, `reasoningEffort: off`) through `ctx.llm.stream()`, sanitizes the response, and injects it via `agent.steer()` with `source: { kind: "whip-supervisor", form: "notice" }`. The UI renders it as a context-injection line rather than a user bubble.

<details>
<summary><strong>Inspect injected <code>notice</code> payload &amp; sanitization pipeline</strong></summary>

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

**Sanitization (`sanitizeNudge`)**:
1. Collapses newlines and repeated whitespace into a single space;
2. Strips surrounding quotes and brackets (`"`, `'`, `“”`, `「」`, `『』`, `《》`, `*`);
3. Removes role prefixes (`监工:`, `监督者:`, `Supervisor:`, etc.) and bold `**` markers;
4. Truncates to `maxNudgeChars` (default `140`), falling back to built-in static text if empty.

</details>

---

## Installation

Choose any source from the DSH plugin manager or **Plugins panel → Add plugin**:

**1. From npm (recommended)**

```text
plugin_manager({ action: "install_bundle", target: "dsh-whip-supervisor", enabled: true })
```

**2. Directly from GitHub**

```text
plugin_manager({ action: "install_bundle", target: "github:caseclose/dsh-whip-supervisor", enabled: true })
```

**3. From a local checkout**

```text
plugin_manager({ action: "install_bundle", target: "/path/to/dsh-whip-supervisor", enabled: true })
```

> [!TIP]
> With HMR enabled, a newly installed bundle activates **without restarting**. Toggle it with `set_bundle` on `dsh-whip-supervisor`, or uninstall with `remove_bundle`.

### Requirements

- **DeepSeek Harness**: `0.3.0-rc.2` or compatible `0.3.x` (declared in `engines.dsh`), Node.js `>=20`.
- **Configured LLM route**: an LLM provider/model registered in your DSH profile callable via `ctx.llm.stream()`. Defaults to `provider: deepseek-account`, `model: deepseek-flash`, `reasoningEffort: off`; override with any registered provider or custom gateway.

---

## Configuration

> [!IMPORTANT]
> The bundle's `cordis.patch.yml` inserts a default row. When overriding it in your profile's `cordis.patch.yml` with a matching `id: dsh-whip-supervisor`, **the override replaces the entire `config` object**.

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: deepseek-account   # any registered DSH llm provider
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
    # fallbackStep / fallbackTurn override the built-in static fallback lines
```

### Ready-to-use presets

<details>
<summary><strong>Expand 3 common presets (Gentle mode / Turn-end safety net only / Custom gateway)</strong></summary>

<br />

**Gentle mode (at most 1 whip per turn, 60s cooldown)**

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: deepseek-account
    model: deepseek-flash
    reasoningEffort: off
    maxWhacksPerTurn: 1
    cooldownMs: 60000
    silentStepsBeforeWhip: 3
```

**Turn-end safety net only (silent during steps, catch silent endings)**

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
```

**Custom gateway / alternative provider**

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: my-gateway         # your registered DSH provider id
    model: fast-chat-model
    reasoningEffort: ""          # empty omits reasoningEffort
    timeoutMs: 12000
```

</details>

### Options reference

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enabled` | `boolean` | `true` | `false` registers no listeners at all |
| `provider` | `string` | `"deepseek-account"` | Registered DSH LLM provider for the supervisor |
| `model` | `string` | `"deepseek-flash"` | Supervisor model identifier |
| `reasoningEffort` | `string` | `"off"` | Forwarded when non-empty; set `""` to omit |
| `maxTokens` | `number` | `160` | Supervisor max output tokens (min `16`) |
| `temperature` | `number` | `0.9` | Supervisor sampling temperature |
| `timeoutMs` | `number` | `15000` | Supervisor call timeout in ms (min `1000`) |
| `maxWhacksPerTurn` | `number` | `3` | Hard cap per turn (`0` disables steering) |
| `cooldownMs` | `number` | `30000` | Minimum interval between step-level nudges (ms) |
| `silentStepsBeforeWhip` | `number` | `2` | Consecutive tool-only steps before step-level nudge (min `1`) |
| `whipOnToolOnlyStep` | `boolean` | `true` | Enable step-level nudges (`false` keeps turn-end only) |
| `maxNudgeChars` | `number` | `140` | Max sanitized nudge length (min `10`) |
| `fallbackStep` | `string` | Built-in Chinese line | Static fallback when step-level supervisor call fails |
| `fallbackTurn` | `string` | Built-in Chinese line | Static fallback when turn-end supervisor call fails |

---

## Safety valves

Six built-in guardrails keep the plugin non-intrusive and rock-solid:

- **Rate & concurrency caps** — hard cap of `maxWhacksPerTurn` per turn, `cooldownMs` between step nudges, and at most one `inflight` supervisor request per session.
- **Running-state check** — only steers a main agent whose `status === "running"`.
- **Session isolation** — skips `origin === "subagent"`, `origin === "side"`, and any session with `delegationDepth > 0`.
- **Cancellable lifecycle** — combines `timeoutMs`, turn `AbortSignal`, and plugin disposal so in-flight calls abort cleanly and never steer stale turns.
- **Silent fallback** — supervisor errors, timeouts, or empty outputs never throw; built-in static lines take over automatically.
- **Zero-cost disable** — setting `enabled: false` registers zero event listeners.

---

## Development

Zero runtime dependencies and no build step — the plugin is a single plain ESM file (`index.js`) with Node's native test runner using a fake Cordis context and stream:

```bash
npm test
# or: node --test test/index.test.mjs
```

All 10 unit tests cover:
- Module exports (`name`, `inject`)
- Two consecutive tool-only steps triggering a sanitized step-level `notice`
- Visible `text` resetting `silentStreak`
- `agent/turn-stopping` interception (fires on silent last message, skips when text exists)
- `maxWhacksPerTurn` hard cap
- Ignoring `subagent` / `side` sessions
- Static fallback on supervisor stream error and synchronous thrown exception
- Aborted `turnSignal` refusing to steer

<details>
<summary><strong>Repository layout</strong></summary>

```text
dsh-whip-supervisor/
├── index.js              # Host-only plugin core (plain ESM, zero deps)
├── cordis.patch.yml      # Bundle default config patch
├── locale/               # DSH storefront metadata (zh.json / en.json)
├── test/index.test.mjs   # 10 native Node unit tests
├── docs/                 # GitHub Pages showcase site
├── assets/               # Storefront icon & dual-theme README visuals
└── icon.svg              # Vector plugin icon
```

</details>

---

## Changelog & License

- Release history: [CHANGELOG.md](./CHANGELOG.md)
- Interactive showcase & YAML config builder: **[Project Page](https://caseclose.github.io/dsh-whip-supervisor/?lang=en)**
- Feedback & bug reports: [GitHub Issues](https://github.com/caseclose/dsh-whip-supervisor/issues)
- Licensed under [MIT](./LICENSE) © caseclose

> This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.

<p align="center">
  <br />
  <sub>If it whipped your silent model into talking, consider giving it a ⭐ Star.</sub>
</p>
