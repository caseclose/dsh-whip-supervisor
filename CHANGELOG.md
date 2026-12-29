# Changelog

## 0.4.0 — 2026-12-28

Expands practical supervision coverage while keeping full backward compatibility with existing configs and `engines.dsh` (`>=0.3.0-rc.2 <0.5.0-0`).

### Goal / Acceptance Wrap-up Gate
- **`verifyGoalOnTurnEnd` (default `true`)**: before accepting a textual turn close, checks the user goal, DSH `goal/change` / `goal/changed` snapshots, `todo/write` items, config `acceptanceCriteria`, markdown checkboxes, and headed criteria blocks (ignoring plain bullet logs and already-checked `[x]` items) so premature "all done" claims are sent back.
- **PASS-capable, deduplicated, and fail-open**: honest remaining-work/pause reports pass; identical unmet item sets are checked at most once per turn, goal checks honor `maxConsecutiveWhacks`, turn-local `acceptanceItems` do not leak across turns, and supervisor timeout/error never blocks the turn.
- **`acceptanceCriteria`**: optional explicit checklist in plugin config.

### User Alerts & Optional Loop Pause
- **`alertUserOnGiveUp` (default `true`)**: when consecutive nudges fail or the doom-loop circuit-breaker trips, emits `whip-supervisor/alert`, logs a warning, and queues a best-effort session notice via `agent.inject()` (takes effect on the next pre-step in DSH without waking an idle driver; falls back to `agent.steer()` when running and `inject` is absent).
- **`loopEscalation`: `'steer' | 'ask-user'` (default `'steer'`)**: optional pause that discovers `userQuestions` via Cordis `ctx.inject(['userQuestions'])` and asks the user through `ctx.userQuestions.ask()`; re-checks turn/epoch/abort state after `await`, cancels cleanly on turn end, wraps custom answers as `whip-supervisor` notices, and falls back to the existing steer path when unavailable. Subagent and `side` sessions never open a user question.

### Subagent / Multi-agent Supervision
- **`watchSubagents`**: still default `false`; when enabled, also intercepts silent subagent wrap-ups (telling the child to report findings/blockers to the parent, never to talk to the user) and runs `verifyOnToolError` on child wrap-ups.
- **`watchDelegatedWork` (default `true`)**: parent wrap-up flags unfinished `subagent/start` children, `job/registered` jobs, and `team/task` items until the matching `subagent/end` / `job/settled` / completed task arrives; ignores unknown parent sessions without fabricating state.

### First-class 0-token Local-rule Mode
- **`localRuleMode` (default `false`)**: never calls the supervisor LLM; step/turn/doom-loop/verify/goal decisions use local templates and heuristics. Discoverable in Settings schema, README presets, and the docs playground.

### Docs, Install & Tests
- README install sections now include `dsh plugin --profile web add dsh-whip-supervisor` alongside existing plugin-manager instructions.
- Unit tests expanded from 46 to **70**.

## 0.3.1 — 2026-12-28

Full compatibility and runtime adaptation for **DeepSeek Harness `0.4.0-rc.1`** (Session Format V4) while retaining full backward compatibility with `0.3.x`.

### DSH 0.4 Compatibility & Manifest
- **Widened `engines.dsh` range to `>=0.3.0-rc.2 <0.5.0-0`**: passes DSH `0.4.0-rc.1` compatibility preflight (`@deepseek-ai/dsh-app-boot`) and marketplace semver validation while staying compatible with `0.3.x`.
- **Storefront metadata alignment**: added top-level `"icon": "./icon.svg"` and `"dsh.manifestVersion": 1` in `package.json` alongside existing `./icon` export.

### DSH 0.4 Runtime Behavioral Adaptations
- **Pause-aware silence timer (`agent/paused` / `agent/resumed`)**: freezes `silentMsBeforeWhip` elapsed silence counting across overlapping human-in-the-loop pauses (tool approvals, `ask_user_question`, plan review) so waiting on the user never triggers false time-based whips.
- **Stream interruption safety (`assistant/message` `interrupted: true`)**: ignores interrupted partial assistant messages emitted during streaming cancellation so they do not advance step/silence counters or trigger whips.
- **Full PTC inner tool outcome tracking (`tool/ptc-dispatch`)**: tracks inner PTC sub-tool errors for both doom-loop detection and the `verifyOnToolError` turn-end gate; a clean outer `run_code` wrapper result no longer masks an unresolved inner PTC error, and V4 `error.reason` excerpts are extracted automatically.
- **Aligned repeat-loop exemptions with DSH 0.4 `dsh-repeat-tool-reminder`**: `BOOKKEEPING_TOOLS` (`todo_write`, `team_task_update`, `update_goal`) are transparent to repeat tracking (neither increment nor re-fire stale streaks), and `WAIT_POLL_TOOLS` (`wait_agent`, `job_output`, `ask_user_question`) skip repeat loops and reset streak on success while still tracking consecutive errors.
- **Tests**: expanded the native Node unit test suite from 40 to **46 tests** covering all DSH `0.4.0-rc.1` events, V4 `tool/result` (`role: "tool"`, `error.reason`), and `origin: "rewind"` sessions.

### Automation & Release Infrastructure
- **Automated DSH compatibility & marketplace monitor**: added `scripts/monitor-dsh.mjs` and `.github/workflows/monitor.yml` (daily scheduled + manual trigger) to track upstream DSH releases, npm/GitHub Release `.tgz` sync, and all 13 plugin marketplace listings/PRs.
- **Automated GitHub Release `.tgz` & npm OIDC Trusted Publishing**: added `.github/workflows/release.yml` on `v*` tags to run tests, attach `dsh-whip-supervisor-<version>.tgz` to GitHub Releases, and publish to npm via OIDC provenance.

## 0.3.0 — 2026-12-24

Evolves `dsh-whip-supervisor` from a single-dimension silence nudger into a lightweight, zero-dependency **runtime behavioral supervisor** while keeping full backward compatibility with v0.2 configurations.

### Multi-Dimensional Behavioral Supervision
- **Doom-loop / thrashing detector (`doomLoopThreshold`, default `3`)**: interrupts repeated identical tool calls (even when the model emits text between retries) and consecutive `tool/result` errors, passing sanitized error excerpts so the supervisor directs the model to stop looping, explain the blocker, and pivot strategy.
- **Anti-filler hollow text detection (`ignoreFillerText`, default `true`)**: prevents short transitional filler phrases paired with tool calls (e.g. `"让我看看"`, `"好的，我再查一下"`, `"Let me check."`) from falsely resetting `silentStreak` and `consecutiveWhacks`.
- **PASS-capable turn-end error verification gate (`verifyOnToolError`, default `true`)**: when a turn attempts to close with an unresolved `tool/result` error, asks the supervisor whether the final reply honestly reported the failure (`PASS`) or falsely claimed completion; strictly fail-open on supervisor timeout/error.
- **Elapsed silence dual trigger (`silentMsBeforeWhip`, default `60000`)**: triggers step-level nudges once elapsed silence crosses the time threshold after a slow tool completes, even before `silentStepsBeforeWhip` is reached.
- **Optional subagent doom-loop watchdog (`watchSubagents`, default `false`)**: watches subagent sessions exclusively for tool loops (never triggers user-facing silence nudges) and tells stuck subagents to report findings and blockers back to the parent agent; `side` sessions remain strictly ignored.

### Context-Aware Prompts, Bilingual Support & Personas
- **Context-aware field snapshots (`contextAware`, default `true`)**: feeds sanitized user intent (`userGoal`, including `user/message` emitted before `turn/start`), recent tool targets with automatic secret redaction (`Bearer`, `sk-`, `ghp_`, `API_KEY=...`), tool error excerpts, and previous notice memory with automatic escalation cues.
- **Code/PTC dispatch unification**: recognizes both `tool/ptc-dispatch-start` and `tool/code-dispatch-start`, stripping bare `run_code` wrappers when real sub-tools arrive.
- **Automatic zh/en language matching (`language`: `'auto' | 'zh' | 'en'`)**: detects prompt language and matches system prompt, user snapshot, `notice` summary, and default static fallbacks accordingly.
- **Persona presets & custom system prompt (`persona`: `'whip' | 'pm' | 'gentle' | 'strict' | 'custom'`, `customSystemPrompt`)**: selectable natively via Schemastery `z.union` dropdowns in DSH Settings UI.
- **Optional 0-token tier-1 escalation (`tieredEscalation`, default `false`)**: serves the 1st consecutive step nudge from a fast 0-token context-aware local template before escalating to the supervisor LLM on subsequent nudges.
- **Turn compliance telemetry**: logs per-turn compliance rate and intervention breakdown on `turn/end` whenever whips occurred.
- **Tests**: expanded the native Node unit test suite from 25 to **40 tests** covering all new detectors, gates, personas, language matching, secret redaction, and Schemastery union enums.

## 0.2.1 — 2026-12-21

- **Hook cancellation wired into in-flight step whips**: `agent/turn-stopping` now forwards its hook `signal` into `st.inflightAbort` / `st.turnAbort` and races `await st.inflight` against `signal` abort, verifying `signal.aborted` before continuing so cancelling during turn-stopping can never leak a stale `agent.steer()` into a new turn.
- **Native DSH Settings live forms (`.volatile()`)**: marks all `Config` schema fields `.volatile()` for DSH 0.3.0-rc.4 `dsh-settings` form projection and unwraps `Volatile` `.get()` values live on every read, enabling hot configuration updates (including `provider`, `model`, `enabled`, limits, and cooldown) without restart.
- **Automatic `UNSUPPORTED_REASONING_EFFORT` fallback retry**: when a switched supervisor model rejects `reasoningEffort` (via thrown `LlmError` or stream `finish` error), automatically retries once without `reasoningEffort` before falling back to static text.
- **Metadata & tests**: unified `locale/en.json` title casing to `Supervisor Whip` and expanded the unit test suite to 25 tests covering turn-stopping cancellation races, live `Volatile` hot updates, and `UNSUPPORTED_REASONING_EFFORT` retries.

## 0.2.0 — 2026-12-17

### Fixes & Reliability
- **Per-turn cancellation & cross-turn race guard**: every turn now owns its own `AbortController`, aborted immediately on `turn/end`, superseded `turn/start`, or `agent/disposed`. `runWhip()` re-verifies session state identity, turn number, epoch, and abort signals before calling `agent.steer()`, preventing an in-flight step nudge from ever leaking into a newly started turn.
- **Session memory cleanup**: listens to `agent/disposed` to abort any in-flight supervisor request and delete the session entry from the internal `states` Map.
- **Prompt hygiene**: sanitizes tool names injected into supervisor prompts (strips newlines/tabs and truncates to 48 chars) and replaces hardcoded main-model wording in `SUPERVISOR_SYSTEM` with a generic description.

### Features & Long-Turn Improvements
- **Consecutive silent circuit-breaker (`maxConsecutiveWhacks`)**: separates consecutive silent nudges (default `3`, reset as soon as the main model emits visible text) from the per-turn hard cap (`maxWhacksPerTurn`, raised from `3` to `12`), so long multi-minute PTC turns stay supervised after the model complies while stubborn silent loops still stop cleanly.
- **Mid-turn user steer (`busyEnter: steer`) quota reset**: detects human `user/message` (`source.kind === 'user'`) arriving mid-turn after assistant activity, aborts any stale in-flight step nudge, and resets counters for the new sub-task while ignoring `whip-supervisor` notices and system context events.
- **PTC real sub-tool awareness**: listens to `tool/ptc-dispatch-start` so supervisor prompts see actual sub-tools (`bash`, `read`, `glob`, etc.) instead of only `run_code`.
- **Schemastery `Config` schema export**: exports `Config` (via optional host `@deepseek-ai/schemastery`, zero runtime dependencies) and `buildConfigSchema` so DSH Settings renders a native configuration form for switching `provider`, `model`, limits, and cooldown.

## 0.1.3 — 2026-12-16

- Icon polish: four-stop blue gradient bubble with gloss highlight and inner shading, four-stop golden lightning bolt with white keyline and inner glint, plus two four-point sparkles.

## 0.1.2 — 2026-12-16

- New icon: a blue gradient speech bubble with three white text lines and an orange lightning bolt — the supervisor zapping the main model into speaking.

## 0.1.1 — 2026-12-16

- Docs only: Chinese-first README with an English switch (`README.en.md`), npm/CI/license/DSH badges, mermaid flow diagram, and comparison/configuration tables.

## 0.1.0 — 2026-12-16

Initial public release.

- Host-only DeepSeek Harness plugin that watches main-agent sessions and nudges the model to write user-visible text when it only thinks and calls tools.
- Step-level trigger after two consecutive silent tool-only steps (30s cooldown) and turn-stopping interception when a turn would end with no visible text.
- Separate supervisor model called through `ctx.llm.stream()`; sanitized one-line nudge injected with `agent.steer()` as a `notice`.
- Per-turn cap (3), in-flight limit, timeout, cancellation on turn abort / plugin dispose, static fallback on supervisor failure, subagent/side sessions ignored.
- Unit tests (`node --test`) and GitHub Actions workflow.
