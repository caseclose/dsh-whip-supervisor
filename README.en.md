<div align="center">
  <img src="./icon.svg" width="92" height="92" alt="dsh-whip-supervisor icon" />
  <h1>dsh-whip-supervisor</h1>
  <p><strong>Main model working in silence, stuck in a doom-loop, or closing on an error? Let a separate supervisor steer it back on track.</strong></p>
  <p>
    A zero-dependency host-only <a href="https://github.com/deepseek-ai">DeepSeek Harness</a> (DSH) runtime behavioral supervisor —<br />
    combining context-aware snapshots, automatic zh/en language matching, 5 persona presets, anti-filler detection,<br />
    doom-loop interruption, goal/acceptance wrap-up checks, user alerts, and a first-class 0-token local-rule mode via <code>agent.steer()</code> notices.
  </p>
  <p>
    <a href="https://www.npmjs.com/package/dsh-whip-supervisor"><img src="https://img.shields.io/npm/v/dsh-whip-supervisor?style=flat-square&amp;logo=npm&amp;logoColor=white&amp;label=npm&amp;labelColor=18181B&amp;color=3A50F2" alt="npm version" /></a>
    <a href="https://www.npmjs.com/package/dsh-whip-supervisor"><img src="https://img.shields.io/badge/downloads-2.4k%2B-5C78FF?style=flat-square&amp;labelColor=18181B" alt="2.4k+ downloads" /></a>
    <a href="https://github.com/caseclose/dsh-whip-supervisor/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/caseclose/dsh-whip-supervisor/test.yml?style=flat-square&amp;logo=githubactions&amp;logoColor=white&amp;label=tests&amp;labelColor=18181B" alt="CI tests" /></a>
    <img src="https://img.shields.io/badge/DSH-0.3%20%7C%200.4-3A50F2?style=flat-square&amp;labelColor=18181B" alt="DSH 0.3 | 0.4" />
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
    <img src="./assets/preview-en-light.png" width="100%" alt="Before and after comparison showing dsh-whip-supervisor injecting a context notice after silent tool-only steps so the main model speaks up" />
  </picture>
  <sub>Left: consecutive tool-only steps leave the user with zero visible text &nbsp;·&nbsp; Right: supervisor injects a context-aware <code>notice</code> (never a fake user bubble)</sub>
</p>

---

## Why this plugin

| Pain point | What `dsh-whip-supervisor` (`v0.4.0`) does |
| :--- | :--- |
| **Silent tool loops & long blocking commands**<br />Only spinners/tool rows appear, or a single slow `bash` runs for >1 minute | **Step + elapsed-time dual watch**: fires after `silentStepsBeforeWhip` (default `2`) consecutive silent steps **or** once elapsed silence passes `silentMsBeforeWhip` (`60s`) when a tool completes (30s step cooldown) |
| **Hollow filler phrases bypass naive text checks**<br />Model says `"Let me check."` / `"让我看看"` every step to dodge nudges | **Anti-filler detection (`ignoreFillerText`)**: short transitional phrases paired with tool calls do not reset `silentStreak` and are called out in the supervisor prompt |
| **Doom-loops / thrashing on repeated errors**<br />Model retries the same failing command 3–5 times while rambling in between | **Doom-loop breaker (`doomLoopThreshold: 3`)**: detects repeated identical tool calls (even with text in between) and consecutive `tool/result` errors, injecting a targeted pivot notice with sanitized error context |
| **Silent endings OR premature "Done!" with unfinished goals**<br />Turn closes with zero text, or declares victory while tests, todos, checklists, or subagents are still open | **Triple `agent/turn-stopping` guards**: intercepts silent closes; runs a PASS-capable error gate; then `verifyGoalOnTurnEnd` checks the user goal, DSH goal/todo snapshots, `acceptanceCriteria`, and delegated work (fail-open on supervisor outage) |
| **Generic repetitive nudges, Chinese-only prompts, or token cost**<br />Blind prompts repeat themselves, break English sessions, or spend extra supervisor tokens | **Context snapshots + auto zh/en + 5 personas + first-class 0-token mode**: redacted goal/error memory, auto language matching, and `localRuleMode: true` to run every nudge and wrap-up check locally with zero supervisor LLM calls |
| **PTC / Code mode masks tools as `run_code` & unfinished delegated work**<br />Sub-tools are hidden, subagents wrap up silently, or the parent closes while children/jobs/team tasks are still open | **PTC sub-tool awareness + subagent/delegated-work watch**: `watchSubagents` breaks child loops and silent wrap-ups (report back to the parent only); `watchDelegatedWork` flags unfinished `subagent` / `job` / `team/task` items on parent wrap-up |
| **Supervisor silently gives up after failed nudges**<br />The user never learns that intervention stopped | **Circuit-breaker alerts + optional loop pause**: `alertUserOnGiveUp` emits `whip-supervisor/alert`, logs a warning, and queues a best-effort session notice via `agent.inject()` (next pre-step in DSH; does not wake an idle driver); `loopEscalation: ask-user` pauses through `ctx.userQuestions.ask()` so the user can break, pause, or continue |

---

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/workflow-en-dark.png" />
    <img src="./assets/workflow-en-light.png" width="100%" alt="Four-step horizontal workflow of dsh-whip-supervisor: Watch and Filter, Multi-Dimensional Triggers, Context-Aware Supervise and Clean, Race-Safe Steer Notice" />
  </picture>
</p>

- **Step + time silence watch & anti-filler** — listens to `user/message`, `assistant/message`, `tool/call`, `tool/result`, `tool/ptc-dispatch-start`, and `tool/code-dispatch-start` on `session/event`. Substantive visible text immediately resets `silentStreak` and `consecutiveWhacks` (and aborts stale in-flight step calls). Short hollow filler paired with tool calls does not reset silence when `ignoreFillerText: true`. Triggers once `silentStepsBeforeWhip` (`2`) is reached or `silentMsBeforeWhip` (`60000ms`) elapses after a slow tool completes (throttled by `cooldownMs: 30000`).
- **Doom-loop breaker** — interrupts `doomLoopThreshold` (`3`) repeated identical non-empty tool calls or `3` consecutive `tool/result` errors, even if the model emitted visible text between retries; any successful `tool/result` resets `errorStreak`.
- **Triple turn-stopping guards** — hooks `agent/turn-stopping` (never throttled by `cooldownMs`). Silent final messages are caught immediately; unresolved tool errors run a PASS-capable gate; `verifyGoalOnTurnEnd` then checks the user goal, `goal/change`, `todo/write`, `acceptanceCriteria`, conversation checklists, and unfinished delegated work (`PASS` allows close; supervisor failure fails open).
- **Give-up alerts & optional loop pause** — after `maxConsecutiveWhacks` or a doom-loop circuit-breaker, the plugin emits `whip-supervisor/alert`, logs a warning, and queues a best-effort session notice via `agent.inject()` (next pre-step in DSH; does not wake an idle driver). `loopEscalation: ask-user` acquires `userQuestions` via Cordis `ctx.inject(['userQuestions'])` and falls back to steer when that service is missing.
- **Context-aware bilingual prompts, personas & tiered escalation** — `contextAware: true` feeds sanitized user intent, recent tool targets (with automatic redaction of `Bearer`, `sk-`, `ghp_`, `API_KEY=...`), error excerpts, and previous notice memory. `language: auto` matches English or Chinese prompts automatically; `tieredEscalation: true` serves the 1st consecutive step nudge from a 0ms / 0-token local template before escalating to the supervisor LLM.
- **Mid-turn human steer reset & compliance telemetry** — mid-turn human `user/message` steers refresh quotas and goal context; `turn/end` logs a one-line compliance summary whenever whips occurred.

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
      "text": "You read src/auth.ts and ran npm test twice without speaking — summarize what failed before trying the next edit."
    }
  ],
  "source": {
    "kind": "whip-supervisor",
    "form": "notice",
    "summary": "Supervisor: nudged main model to share progress"
  }
}
```

**Sanitization & redaction pipeline**:
1. Tool names, extracted targets, error excerpts, and user goal snippets have control chars/newlines/backticks stripped, secrets redacted (`Bearer`, `sk-*`, `ghp_*`, `*TOKEN=*`, `*API_KEY=*`), and lengths capped;
2. Supervisor output collapses whitespace/newlines, strips surrounding quotes, role prefixes (`Supervisor:`, `监工:`), and bold `**` markers;
3. Truncates to `maxNudgeChars` (`140`); step, turn, and doom-loop failures fall back silently to language-matched built-in static lines (while `verify` fails open).

</details>

---

## Installation

Choose any source from the DSH plugin manager or **Plugins panel → Add plugin**:

**1. From npm (recommended)**

```text
plugin_manager({ action: "install_bundle", target: "dsh-whip-supervisor", enabled: true })
```

Or install into the web profile from a terminal:

```bash
dsh plugin --profile web add dsh-whip-supervisor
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

- **DeepSeek Harness**: `>=0.3.0-rc.2 <0.5.0-0` (verified on both `0.4.0-rc.1` Session V4 and `0.3.x`), Node.js `>=20`.
- **Configured LLM route**: defaults to `provider: deepseek-account`, `model: deepseek-flash`, `reasoningEffort: off`. Switch `provider` and `model` in **DSH Settings** or `cordis.patch.yml` to any registered provider/gateway; if unavailable, the plugin seamlessly falls back to language-matched static nudges without crashing.

---

## Configuration

The plugin exports a Schemastery `Config` schema (all 32 fields `.volatile()`, with native `language` / `persona` / `loopEscalation` dropdown enums) for live editing in the **DeepSeek Harness Settings UI**, or declarative overrides in your profile's `cordis.patch.yml`:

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
    language: auto               # auto | zh | en
    persona: whip                # whip | pm | gentle | strict | custom
    contextAware: true
    tieredEscalation: false      # true = 0-token local tap on 1st step nudge, LLM on 2nd+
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
    localRuleMode: false           # true = fully local 0-token rules, never call the supervisor LLM
    watchSubagents: false
    watchDelegatedWork: true
    maxNudgeChars: 140
```

### Ready-to-use presets

<details>
<summary><strong>Expand 5 ready-to-use presets (0-token local rules / PM low-cost tiered / Gentle / Guardrails-only / Custom gateway)</strong></summary>

<br />

**Pure local-rule 0-token mode (no supervisor LLM calls)**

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

**Pragmatic Tech Lead + 0-token first tap**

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

**Gentle mode (at most 3 whips per turn, 2 consecutive circuit-breaker, 60s cooldown)**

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

**Turn-end & doom-loop guardrails only (silent during healthy steps)**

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

**Custom gateway + custom supervisor persona**

```yaml
- id: dsh-whip-supervisor
  name: dsh-whip-supervisor
  config:
    enabled: true
    provider: my-gateway         # your registered DSH provider id
    model: fast-chat-model
    reasoningEffort: ""          # empty omits reasoningEffort
    persona: custom
    customSystemPrompt: "You are a concise engineering lead. Output one short sentence asking the assistant to report concrete status and blockers."
    timeoutMs: 12000
```

</details>

### Options reference (all 32 fields `.volatile()`)

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `enabled` | `boolean` | `true` | `false` disables nudges live without restart |
| `provider` | `string` | `"deepseek-account"` | Registered DSH LLM provider for the supervisor |
| `model` | `string` | `"deepseek-flash"` | Supervisor model identifier |
| `reasoningEffort` | `string` | `"off"` | Forwarded when non-empty; auto-retried once without it on `UNSUPPORTED_REASONING_EFFORT`, or `""` to omit |
| `language` | `"auto" \| "zh" \| "en"` | `"auto"` | Auto-matches human prompt language, or pins Chinese / English |
| `persona` | `"whip" \| "pm" \| "gentle" \| "strict" \| "custom"` | `"whip"` | Supervisor tone preset |
| `customSystemPrompt` | `string` | `""` | Custom system prompt used when `persona` is `"custom"` |
| `contextAware` | `boolean` | `true` | Include redacted user goal, recent tool targets/errors, previous notice & escalation cues |
| `tieredEscalation` | `boolean` | `false` | Serve 1st consecutive step nudge from a 0ms / 0-token local template before escalating to LLM |
| `maxTokens` | `number` | `160` | Supervisor max output tokens (min `16`) |
| `temperature` | `number` | `0.9` | Supervisor sampling temperature (`0`–`2`) |
| `timeoutMs` | `number` | `15000` | Supervisor call timeout in ms (min `1000`) |
| `maxWhacksPerTurn` | `number` | `12` | Hard cap on total nudges per turn (`0` disables steering) |
| `maxConsecutiveWhacks` | `number` | `3` | Max consecutive nudges while model stays silent (min `1`); resets on substantive text |
| `cooldownMs` | `number` | `30000` | Min interval between step/doom-loop nudges in ms (**never blocks `agent/turn-stopping`**) |
| `silentStepsBeforeWhip` | `number` | `2` | Consecutive silent tool steps before step nudge (min `1`) |
| `silentMsBeforeWhip` | `number` | `60000` | Elapsed silence duration in ms before nudging on slow tool completion (`0` disables) |
| `whipOnToolOnlyStep` | `boolean` | `true` | Enable step-level silence nudges (`false` keeps turn-end & doom-loop guards) |
| `ignoreFillerText` | `boolean` | `true` | Prevent short hollow filler paired with tool calls from resetting `silentStreak` |
| `doomLoopThreshold` | `number` | `3` | Repeated identical tool calls or consecutive tool errors before interrupting (`0` disables) |
| `verifyOnToolError` | `boolean` | `true` | Run PASS-capable turn-end verification gate if the last tool ended in error (fail-open) |
| `verifyGoalOnTurnEnd` | `boolean` | `true` | Check user goal, DSH goal/todo snapshots, acceptance criteria, and unfinished delegated work at wrap-up (fail-open) |
| `acceptanceCriteria` | `string` | `""` | Optional explicit acceptance criteria / checklist (newline, semicolon, or list items) |
| `alertUserOnGiveUp` | `boolean` | `true` | Emit `whip-supervisor/alert`, log a warning, and queue a best-effort `agent.inject()` session notice when consecutive nudges fail or a loop circuit-breaker trips |
| `loopEscalation` | `"steer" \| "ask-user"` | `"steer"` | Doom-loop escalation: default steer, or `ask-user` to pause through DSH `userQuestions` |
| `localRuleMode` | `boolean` | `false` | First-class 0-token local-rule mode: never call the supervisor LLM |
| `watchSubagents` | `boolean` | `false` | Optional subagent supervision (break loops and silent wrap-ups; never asks subagents to talk to the user) |
| `watchDelegatedWork` | `boolean` | `true` | On parent wrap-up, flag unfinished subagents, jobs, and team tasks |
| `maxNudgeChars` | `number` | `140` | Max sanitized nudge length (min `10`) |
| `fallbackStep` | `string` | Built-in bilingual | Static fallback for step nudge failures (auto-matches zh/en when left at default) |
| `fallbackTurn` | `string` | Built-in bilingual | Static fallback for silent turn-end failures (auto-matches zh/en when left at default) |
| `fallbackDoomLoop` | `string` | Built-in bilingual | Static fallback for doom-loop failures (auto-matches zh/en when left at default) |

---

## Safety valves

Six built-in guardrails keep the plugin non-intrusive, private, and rock-solid:

- **Two-tier rate & concurrency caps** — `maxWhacksPerTurn` (`12`) hard cap + `maxConsecutiveWhacks` (`3`, reset on substantive text) circuit-breaker, `cooldownMs` on step/doom-loop triggers, and at most one `inflight` call per session.
- **Anti-race cancellation** — per-turn `AbortController` cancelled immediately on `turn/end`, `agent/turn-stopping` signal abort, superseded `turn/start`, visible text arrival, mid-turn user steer, or plugin disposal; re-verifies session state identity, turn, epoch, and abort signals right before `agent.steer()`.
- **Prompt hygiene & secret redaction** — strips control chars/newlines/backticks and automatically redacts `Bearer`, `sk-*`, `ghp_*`, and `*API_KEY=*` patterns before feeding snippets to the supervisor.
- **Strict session isolation & fail-open verification** — ignores `side` sessions unconditionally and skips `subagent` sessions by default (`watchSubagents: true` enables doom-loop breaking, silent wrap-up steers back to the parent, and `verifyOnToolError`, never asking subagents to talk to the user); `verifyOnToolError` strictly fails open if the supervisor errors or times out.
- **Automatic memory cleanup & fallback** — listens to `agent/disposed` to evict session state and pending goals; auto-retries once without `reasoningEffort` on `UNSUPPORTED_REASONING_EFFORT`; falls back cleanly to static lines on failure.
- **Live Settings UI & zero runtime deps** — all 32 schema keys are `.volatile()` for instant hot updates; single-file plain ESM with zero external runtime dependencies.

---

## Development

Zero runtime dependencies and no build step — the plugin is a single plain ESM file (`index.js`) tested with Node's native test runner:

```bash
npm test
# or: node --test test/index.test.mjs
```

All **70 unit tests** cover:
- Module exports & Schemastery `buildConfigSchema` (32 `.volatile()` fields + `z.union` / `z.const` enums)
- Step-level silence triggers, substantive text resets across long turns, `maxConsecutiveWhacks` circuit-breaking, `maxWhacksPerTurn`, and `cooldownMs` boundaries
- `agent/turn-stopping` silent interception, hook signal abort races, `turn/end`, superseded `turn/start`, mid-flight visible text cancellation, and `agent/disposed` state eviction
- Mid-turn human `user/message` steer resets and pre-`turn/start` user goal capture
- Auto zh/en language matching & explicit override, context-aware snapshots with secret redaction, previous notice memory & escalation cues
- 5 persona presets + `customSystemPrompt`, 0-token tier-1 local escalation (`tieredEscalation`)
- Elapsed silence trigger (`silentMsBeforeWhip`), hollow filler detection (`ignoreFillerText`)
- Doom-loop detection (repeated identical tool calls even with text + consecutive `tool/result` errors), `tool/ptc-dispatch-start`, `tool/code-dispatch-start`, & `tool/ptc-dispatch` awareness
- DSH `0.4.0-rc.1` coverage: `agent/paused` / `agent/resumed` pause-aware silence timer, `assistant/message` `interrupted: true` skip, inner PTC error preservation across clean outer `run_code`, `BOOKKEEPING_TOOLS` & `WAIT_POLL_TOOLS` repeat exemptions, V4 `tool/result` (`role: "tool"`, `error.reason`), and `origin: "rewind"` sessions
- `verifyOnToolError` gate (catches false completion, passes on `PASS`, fails open on error, skips resolved errors)
- Optional `watchSubagents` doom-loop watchdog & unconditional `side` isolation, turn compliance telemetry, and `UNSUPPORTED_REASONING_EFFORT` automatic retry
- Goal/acceptance wrap-up gate (`verifyGoalOnTurnEnd`), give-up user alerts, `loopEscalation: ask-user`, delegated-work tracking, and fully local `localRuleMode`

<details>
<summary><strong>Repository layout</strong></summary>

```text
dsh-whip-supervisor/
├── index.js              # Host-only plugin core (plain ESM, zero runtime deps)
├── cordis.patch.yml      # Bundle default config patch
├── locale/               # DSH storefront metadata (zh.json / en.json)
├── test/index.test.mjs   # 70 native Node unit tests
├── scripts/              # DSH compatibility & marketplace monitor script
├── docs/                 # GitHub Pages showcase site & YAML config builder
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
  <sub>If it whipped your silent or looping model back on track, consider giving it a ⭐ Star.</sub>
</p>
