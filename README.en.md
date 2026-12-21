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
| **Stuck in silent thinking loops**<br />The conversation only prints thinking and tool rows with no status update | **Step-level watch**: triggers one supervisor nudge after 2 consecutive tool-only assistant messages with no visible text (30s step cooldown) |
| **Long multi-minute turns exhaust a tiny cap early**<br />Complex 50+ step PTC turns burn a 3-whip budget in the first 90 seconds | **Consecutive circuit-breaker + generous turn cap**: `maxConsecutiveWhacks` (default `3`) resets every time the model speaks, while `maxWhacksPerTurn` (`12`) keeps long turns supervised; mid-turn human steers (`busyEnter: steer`) also refresh the quota |
| **Silent turn endings**<br />A turn wraps up and the user still hasn't seen a single line of text | **Turn-stopping interception**: hooks `agent/turn-stopping` (not throttled by the step cooldown) and steers once more so the loop runs an extra step to report |
| **PTC mode masks every tool as `run_code`**<br />Supervisor has no idea what tools are actually running | **Real PTC sub-tool awareness**: listens to `tool/ptc-dispatch-start` and passes sanitized real sub-tool names (`bash`, `read`, `glob`, etc.) to the supervisor |
| **What if the supervisor stalls, fails, or races a turn cancel?**<br />An auxiliary LLM call must never stall or leak into a new turn | **Strict cancellation & fallback**: per-turn `AbortController` cancelled on `turn/end` and `agent/disposed`, state-identity guard before steering, and built-in static fallback on failure/timeout |
| **Don't disturb background agents**<br />Subagents and side tasks shouldn't be asked to talk to the user | **Strict session isolation**: skips `subagent`, `side`, and any session with `delegationDepth > 0` |

---

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/workflow-en-dark.png" />
    <img src="./assets/workflow-en-light.png" width="100%" alt="Four-step horizontal workflow of dsh-whip-supervisor: Watch and Filter, Dual Triggers, Supervise and Clean, Steer Notice, backed by global Safety Valves" />
  </picture>
</p>

- **Step-level trigger** — listens to `assistant/message` and `tool/ptc-dispatch-start` on `session/event`. Any non-empty `text` block immediately resets both `silentStreak` and `consecutiveWhacks` (and aborts any stale in-flight step nudge). After `silentStepsBeforeWhip` (default `2`) consecutive tool-only steps and once `cooldownMs` (default `30000`) has elapsed, the plugin calls the supervisor.
- **Turn-stopping interception** — listens to `agent/turn-stopping`. If the turn produced assistant messages yet the last one still had no visible text (and neither `maxConsecutiveWhacks` nor `maxWhacksPerTurn` is exhausted), it steers immediately (**not blocked by the step `cooldownMs` cooldown**) so the agent runs another step.
- **Mid-turn user steer reset** — when a human `user/message` (`source.kind === "user"`, e.g. `busyEnter: steer`) arrives mid-turn after assistant activity, any stale in-flight step call is aborted and quotas reset for the new sub-task; plugin notices and system context messages are ignored.
- **Sanitized notice injection** — calls the supervisor route (default `deepseek-account / deepseek-flash`, `reasoningEffort: off`, configurable via the DSH Settings UI form or `cordis.patch.yml`) through `ctx.llm.stream()`, sanitizes the response, and injects it via `agent.steer()` with `source: { kind: "whip-supervisor", form: "notice" }`.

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

**Sanitization (`sanitizeNudge` & `sanitizeToolName`)**:
1. Tool names injected into the supervisor prompt have `\r` / `\n` / `\t` stripped and are truncated to 48 characters;
2. Collapses newlines and repeated whitespace into a single space;
3. Strips surrounding quotes and brackets (`"`, `'`, `“”`, `「」`, `『』`, `《》`, `*`);
4. Removes role prefixes (`监工:`, `监督者:`, `Supervisor:`, etc.) and bold `**` markers;
5. Truncates to `maxNudgeChars` (default `140`), falling back to built-in static text if empty.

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
- **Configured LLM route**: defaults to `provider: deepseek-account`, `model: deepseek-flash`, `reasoningEffort: off`. If you are not signed in to a DeepSeek account, switch `provider` and `model` in **DSH Settings** or `cordis.patch.yml` to any registered provider/gateway; if unconfigured or unavailable, the plugin seamlessly falls back to static Chinese nudges without failing.

---

## Configuration

The plugin exports a Schemastery `Config` schema so you can configure `provider`, `model`, limits, and cooldown directly in the **DeepSeek Harness Settings UI**, or override them in your profile's `cordis.patch.yml`:

> [!IMPORTANT]
> When overriding the default row in your profile's `cordis.patch.yml` with a matching `id: dsh-whip-supervisor`, **the override replaces the entire `config` object**.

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
    maxWhacksPerTurn: 12
    maxConsecutiveWhacks: 3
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

**Gentle mode (at most 3 whips per turn, 2 consecutive circuit-breaker, 60s cooldown)**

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
    maxConsecutiveWhacks: 1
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
    maxWhacksPerTurn: 12
    maxConsecutiveWhacks: 3
    timeoutMs: 12000
```

</details>

### Options reference

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enabled` | `boolean` | `true` | `false` disables nudges live without restart (`.volatile()`) |
| `provider` | `string` | `"deepseek-account"` | Registered DSH LLM provider for the supervisor |
| `model` | `string` | `"deepseek-flash"` | Supervisor model identifier |
| `reasoningEffort` | `string` | `"off"` | Forwarded when non-empty; auto-retried once without it on `UNSUPPORTED_REASONING_EFFORT`, or set `""` to omit |
| `maxTokens` | `number` | `160` | Supervisor max output tokens (min `16`) |
| `temperature` | `number` | `0.9` | Supervisor sampling temperature (`0`–`2`) |
| `timeoutMs` | `number` | `15000` | Supervisor call timeout in ms (min `1000`) |
| `maxWhacksPerTurn` | `number` | `12` | Hard cap on total nudges per turn (`0` disables steering) |
| `maxConsecutiveWhacks` | `number` | `3` | Max consecutive nudges while the model stays silent (min `1`); resets on visible text |
| `cooldownMs` | `number` | `30000` | Minimum interval between step-level nudges in ms (**step-level only; does not block `agent/turn-stopping`**) |
| `silentStepsBeforeWhip` | `number` | `2` | Consecutive tool-only steps before step-level nudge (min `1`) |
| `whipOnToolOnlyStep` | `boolean` | `true` | Enable step-level nudges (`false` keeps turn-end only) |
| `maxNudgeChars` | `number` | `140` | Max sanitized nudge length (min `10`) |
| `fallbackStep` | `string` | Built-in Chinese line | Static fallback when step-level supervisor call fails |
| `fallbackTurn` | `string` | Built-in Chinese line | Static fallback when turn-end supervisor call fails |

---

## Safety valves

Six built-in guardrails keep the plugin non-intrusive and rock-solid:

- **Two-tier rate & concurrency caps** — `maxWhacksPerTurn` (`12`) total cap + `maxConsecutiveWhacks` (`3`, reset on visible text) circuit-breaker, `cooldownMs` between step nudges, and at most one `inflight` supervisor request per session.
- **Anti-race cancellation** — each turn owns an `AbortController` cancelled immediately on `turn/end`, `agent/turn-stopping` signal abort, superseded `turn/start`, visible text arrival, or plugin disposal; before `agent.steer()`, the plugin re-verifies session state identity, turn number, and abort status so stale nudges never leak across turns.
- **Automatic memory cleanup** — listens to `agent/disposed` to abort in-flight calls and evict session state from the internal `states` Map.
- **Session isolation** — skips `origin === "subagent"`, `origin === "side"`, and any session with `delegationDepth > 0`.
- **Silent fallback** — automatically retries once without `reasoningEffort` on `UNSUPPORTED_REASONING_EFFORT`; other supervisor errors, timeouts, or empty outputs never throw and fall back to built-in static lines.
- **Live Settings UI & zero runtime deps** — all schema fields use `.volatile()` for live editing in DSH Settings (including toggling `enabled: false`); `@deepseek-ai/schemastery` is an optional host peer dependency only.

---

## Development

Zero runtime dependencies and no build step — the plugin is a single plain ESM file (`index.js`) with Node's native test runner using a fake Cordis context and stream:

```bash
npm test
# or: node --test test/index.test.mjs
```

All 20 unit tests cover:
- Module exports (`name`, `inject`, `DEFAULTS`, `buildConfigSchema`)
- Two consecutive tool-only steps triggering a sanitized step-level `notice` with generic system prompt
- Visible `text` resetting both `silentStreak` and `consecutiveWhacks` across long turns
- `maxConsecutiveWhacks` circuit-breaking stubborn silent loops
- `agent/turn-stopping` interception (fires on silent last message, skips when text exists)
- `maxWhacksPerTurn` per-turn hard cap
- `cooldownMs` throttling step-level nudges without blocking `agent/turn-stopping`
- Per-turn abort & anti-cross-turn steer race (`turn/end`, superseded `turn/start`, and mid-flight visible text)
- `agent/disposed` aborting in-flight requests and evicting session state
- Mid-turn human `user/message` steer resetting quota while ignoring non-user notices
- `tool/ptc-dispatch-start` real sub-tool capture & newline/length prompt sanitization
- Ignoring `subagent` / `side` sessions, static fallback on stream error or thrown exception, and aborted `turnSignal` handling

<details>
<summary><strong>Repository layout</strong></summary>

```text
dsh-whip-supervisor/
├── index.js              # Host-only plugin core (plain ESM, zero runtime deps)
├── cordis.patch.yml      # Bundle default config patch
├── locale/               # DSH storefront metadata (zh.json / en.json)
├── test/index.test.mjs   # 20 native Node unit tests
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
