# dsh-whip-supervisor

<p align="center">
  <img src="./icon.svg" width="88" height="88" alt="dsh-whip-supervisor icon" />
</p>

<p align="center"><b>Main model only thinking and calling tools? Let another model whip it into talking.</b></p>

<p align="center">
  <a href="https://www.npmjs.com/package/dsh-whip-supervisor"><img src="https://img.shields.io/npm/v/dsh-whip-supervisor?color=3F7CF6&label=npm" alt="npm version" /></a>
  <a href="https://www.npmjs.com/package/dsh-whip-supervisor"><img src="https://img.shields.io/npm/dm/dsh-whip-supervisor?color=3F7CF6" alt="npm downloads" /></a>
  <a href="https://github.com/caseclose/dsh-whip-supervisor/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/caseclose/dsh-whip-supervisor/test.yml?label=tests" alt="tests" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-F59E0B.svg" alt="MIT license" /></a>
  <img src="https://img.shields.io/badge/DSH-%5E0.3.0--rc.2-7C3AED.svg" alt="DSH ^0.3.0-rc.2" />
</p>

<p align="center">
  <a href="./README.md">简体中文</a> · <b>English</b>
</p>

---

> **TL;DR**: a host-only [DeepSeek Harness](https://github.com/deepseek-ai) (DSH) plugin. When the main model keeps thinking and calling tools for several steps without writing any user-visible text, the plugin asks a **separate supervisor model** for a one-line Chinese nudge and injects it into the main model's context as a `notice` via `agent.steer()` — whipping it into speaking up.

## ✨ What it solves

| Pain | What the plugin does |
| --- | --- |
| The main model sits at "deep thinking…" for ages; the list only shows thinking/tool rows | One supervisor nudge after two consecutive silent tool-only steps |
| The turn is about to end and the user still saw no text | `agent/turn-stopping` interception nudges once more so the loop runs another step |
| Hard-coded nudges feel robotic and ignore the situation | The supervisor sees how many silent steps and which tools were just called, then writes a targeted line |
| The supervisor model fails or times out | Falls back to built-in static lines; the main flow is never blocked |
| Don't want to disturb subagents | Skips `subagent` / `side` sessions and sessions with `delegationDepth > 0` |

## ⚙️ How it works

```mermaid
flowchart TD
    A[main agent emits assistant/message] --> B{has visible text block?}
    B -- yes --> C[reset silent streak]
    B -- no, tool-call only --> D[silent streak +1]
    D --> E{streak >= 2<br/>and cooldown passed?}
    E -- yes --> F[call supervisor model<br/>ctx.llm.stream]
    E -- no --> G[wait for next step]
    F --> H[sanitize into one line]
    H --> I[agent.steer notice]
    I --> J[main model sees nudge next step and speaks]
    K[agent/turn-stopping<br/>last message still has no text] --> F
```

- **Step-level trigger** — after `silentStepsBeforeWhip` (default `2`) consecutive assistant messages in the same turn that contain tool calls but no non-empty `text` block, the plugin asks the supervisor model for a nudge. Throttled by `cooldownMs` (default `30000`).
- **Turn-stopping interception** — on `agent/turn-stopping`, if the last assistant message of the turn still has no visible text (and the turn did produce assistant messages), the plugin nudges once more; steering there makes the loop run another step.
- **Injected shape** — the supervisor's text is sanitized (quotes / prefixes / bold stripped, collapsed to one line, truncated to `maxNudgeChars`) and injected as a `role: "user"` message with `source: { kind: "whip-supervisor", form: "notice" }`; the UI renders it as a context-injection line rather than a user bubble.

### Injected message

```json
{
  "id": "<uuid>",
  "role": "user",
  "content": [{ "type": "text", "text": "连续 6 步只调工具没说话，立刻用一两句中文汇报进展。" }],
  "source": { "kind": "whip-supervisor", "form": "notice", "summary": "监工：催主模型开口汇报进展" }
}
```

## 📦 Install

**From npm** (DSH plugin manager or Plugins panel → Add plugin):

```text
plugin_manager({ action: "install_bundle", target: "dsh-whip-supervisor", enabled: true })
```

**Directly from GitHub**:

```text
plugin_manager({ action: "install_bundle", target: "github:caseclose/dsh-whip-supervisor", enabled: true })
```

**From a local checkout**:

```text
plugin_manager({ action: "install_bundle", target: "/path/to/dsh-whip-supervisor", enabled: true })
```

> With HMR enabled, a newly installed bundle activates without restarting the app. Toggle it off with `set_bundle` on `dsh-whip-supervisor`, or remove it with `remove_bundle`.

### Requirements

- DeepSeek Harness `0.3.0-rc.2` or compatible `0.3.x` (declared via `engines.dsh`).
- An LLM provider/model registered in your DSH profile that the supervisor can call through `ctx.llm.stream()`. The bundle defaults to `provider: deepseek-account`, `model: deepseek-flash`, `reasoningEffort: off`; override it with any provider you have configured.

## 🔧 Configuration

The bundle's `cordis.patch.yml` inserts one row; override it from your profile's `cordis.patch.yml` with a matching `id` (**a matching override replaces the whole `config`**):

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

| Option | Default | Meaning |
| --- | --- | --- |
| `enabled` | `true` | `false` registers no listeners at all |
| `provider` / `model` | `deepseek-account` / `deepseek-flash` | supervisor LLM route |
| `reasoningEffort` | `off` | passed to the supervisor route when non-empty |
| `maxTokens` / `temperature` | `160` / `0.9` | supervisor sampling |
| `timeoutMs` | `15000` | supervisor call timeout |
| `maxWhacksPerTurn` | `3` | hard cap per turn |
| `cooldownMs` | `30000` | min gap between step-level nudges |
| `silentStepsBeforeWhip` | `2` | consecutive silent tool-only steps before a step-level nudge |
| `whipOnToolOnlyStep` | `true` | enable step-level nudges |
| `maxNudgeChars` | `140` | truncation limit for the supervisor text |
| `fallbackStep` / `fallbackTurn` | built-in Chinese lines | static text used when the supervisor fails |

Want it gentler? Set `maxWhacksPerTurn: 1` and `cooldownMs: 60000`.

## 🛡️ Safety valves

- at most `maxWhacksPerTurn` nudges per turn; step-level nudges respect `cooldownMs`; one in-flight supervisor request per session;
- only acts on a main agent with `status === "running"`;
- skips `subagent` / `side` sessions and sessions with `delegationDepth > 0`;
- supervisor call has a timeout and is cancelled on turn abort or plugin dispose;
- supervisor errors never throw — they fall back to static text;
- `enabled: false` registers nothing.

## 🧪 Development

No dependencies or build step. The plugin is plain ESM (`index.js`) with a unit-test suite that uses a fake Cordis context and a fake stream:

```bash
node --test test/index.test.mjs
```

The 10 tests cover: step-level trigger after two consecutive silent tool-only steps and the injected message shape, text resetting the streak, turn-stopping interception, no interception when the last message had text, per-turn cap, ignoring subagent sessions, static fallback on supervisor error / thrown exception, and no steer on an aborted turn signal.

## 📄 License

[MIT](./LICENSE) © caseclose

---

<p align="center">
  <sub>If it whipped your model into talking, give it a ⭐.</sub>
</p>
