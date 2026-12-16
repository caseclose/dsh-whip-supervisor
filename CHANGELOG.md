# Changelog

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