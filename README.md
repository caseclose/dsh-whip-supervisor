# dsh-whip-supervisor

A host-only plugin for [DeepSeek Harness](https://github.com/deepseek-ai) (DSH): when the main model keeps thinking and calling tools without writing any user-visible text, a **separate supervisor model** writes a one-line nudge and injects it into the main model's context via `agent.steer()`, pushing it to speak up.

## How it works

1. **Step level** — after `silentStepsBeforeWhip` (default `2`) consecutive assistant messages in the same turn that contain tool calls but no non-empty `text` block, the plugin asks the supervisor model for a nudge. Throttled by `cooldownMs` (default `30000`).
2. **Turn level** — on `agent/turn-stopping`, if the last assistant message of the turn still has no visible text (and the turn did produce assistant messages), the plugin nudges once more; steering there makes the loop run another step.

The supervisor's text is sanitized (quotes / prefixes / bold stripped, collapsed to one line, truncated to `maxNudgeChars`) and injected as a user-role notice. If the supervisor call fails, times out or returns nothing usable, a static fallback line is used instead — the main flow is never blocked.

## Injected message

```json
{
  "id": "<uuid>",
  "role": "user",
  "content": [{ "type": "text", "text": "..." }],
  "source": { "kind": "whip-supervisor", "form": "notice", "summary": "..." }
}
```

Because `source.kind !== "user"` and `form` is `"notice"`, the UI renders it as a context-injection line rather than a user bubble.

## Requirements

- DeepSeek Harness `0.3.0-rc.2` or compatible `0.3.x` (declared via `engines.dsh`).
- An LLM provider/model registered in your DSH profile that the supervisor can call through `ctx.llm.stream()`. The bundle ships with `provider: deepseek-account`, `model: deepseek-flash`, `reasoningEffort: off`; override it with any provider you have configured (e.g. your own `xbeacon`, `tokenlink`, etc.).

## Install

Via the plugin manager (DSH host tool or the Plugins panel → Add plugin) — from npm once published:

```text
plugin_manager({ action: "install_bundle", target: "dsh-whip-supervisor", enabled: true })
```

or directly from GitHub:

```text
plugin_manager({ action: "install_bundle", target: "github:caseclose/dsh-whip-supervisor", enabled: true })
```

or from a local checkout:

```text
plugin_manager({ action: "install_bundle", target: "/path/to/dsh-whip-supervisor", enabled: true })
```

With HMR enabled, a newly installed bundle activates without restarting the app. Toggle it off with `set_bundle` on `dsh-whip-supervisor`, or remove it with `remove_bundle`.

## Configuration

The bundle's `cordis.patch.yml` inserts one row; override its config from your profile's `cordis.patch.yml` (a matching `id` override replaces the whole `config`):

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
    # fallbackStep / fallbackTurn override the static fallback lines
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

## Safety valves

- at most `maxWhacksPerTurn` nudges per turn; step-level nudges respect `cooldownMs`; one in-flight supervisor request per session;
- only acts on a main agent with `status === "running"`;
- skips `subagent` / `side` sessions and sessions with `delegationDepth > 0`;
- supervisor call has a timeout and is cancelled on turn abort or plugin dispose;
- supervisor errors never throw — they fall back to static text;
- `enabled: false` registers nothing.

## Development

No dependencies or build step. The plugin is plain ESM (`index.js`) with a unit-test suite that uses a fake Cordis context and a fake stream:

```bash
node --test test/index.test.mjs
```

The 10 tests cover: step-level trigger after two consecutive silent tool-only steps and the injected message shape, text resetting the streak, turn-stopping interception, no interception when the last message had text, per-turn cap, ignoring subagent sessions, static fallback on supervisor error / thrown exception, and no steer on an aborted turn signal.

## License

MIT
