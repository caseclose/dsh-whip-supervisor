/**
 * dsh-whip-supervisor — Host-only DeepSeek Harness plugin.
 *
 * Watches main-agent sessions (and optionally subagents) and uses an
 * independent supervisor model ("监工") to inject concise,
 * context-aware one-line notices via agent.steer() when the main model:
 *
 *   1. step-level silence — emits N consecutive tool-only / hollow-filler steps
 *      or stays silent longer than silentMsBeforeWhip (throttled by cooldownMs);
 *   2. doom-loop / thrashing — repeats identical tool calls or hits consecutive
 *      tool errors (interrupts even if the model is rambling between retries);
 *   3. turn-level silence — attempts to close a turn with no visible text
 *      (agent/turn-stopping; never blocked by the step cooldown);
 *   4. unverified error finish — attempts to finish after an unresolved tool
 *      error; a PASS-capable supervisor gate checks whether the model honestly
 *      reported the failure or falsely claimed completion (fail-open);
 *   5. goal / acceptance-criteria wrap-up — before accepting a textual close,
 *      checks DSH goal/todo/team snapshots, config criteria, and conversation
 *      checklists so premature "all done" claims are sent back;
 *   6. delegated-work wrap-up — tracks subagent/start|end, job/registered|
 *      settled, and team/task so a parent cannot silently drop unfinished
 *      children.
 *
 * Also emits whip-supervisor/alert and queues a best-effort session notice
 * (agent.inject(), which in DSH takes effect on the next pre-step without
 * waking an idle driver) when consecutive nudges or the loop circuit-breaker
 * give up, optionally pauses a detected loop via ctx.userQuestions.ask(), and
 * offers a first-class 0-token localRuleMode that never calls the supervisor
 * LLM.
 *
 * Supports automatic zh/en language matching, configurable persona presets &
 * custom system prompt, optional 0-token tier-1 local escalation, per-turn
 * AbortController anti-race cancellation, agent/disposed cleanup, and live
 * .volatile() DSH Settings forms — all in plain single-file ESM with zero
 * runtime dependencies.
 */

import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { isAbsolute } from 'node:path';

export const name = 'dsh-whip-supervisor';
export const inject = ['agents', 'llm'];

const MAX_TOOL_NAME_CHARS = 48;
const MAX_TARGET_CHARS = 48;
const MAX_GOAL_CHARS = 160;
const MAX_ERROR_CHARS = 100;
const MAX_REPLY_SNIPPET_CHARS = 220;
const MAX_RECENT_ACTIONS = 6;
const MAX_PENDING_CALLS = 64;
const MAX_FILLER_CHARS = 28;

export const LANGUAGES = Object.freeze(['auto', 'zh', 'en']);
export const PERSONAS = Object.freeze(['whip', 'pm', 'gentle', 'strict', 'custom']);
export const LOOP_ESCALATIONS = Object.freeze(['steer', 'ask-user']);

// Aligned with DSH 0.4's built-in repeat-tool-reminder semantics:
// bookkeeping updates are transparent to repeat chains, while state-observing
// waits reset repeat counts on successful completion.
const BOOKKEEPING_TOOLS = new Set(['todo_write', 'team_task_update', 'update_goal']);
const WAIT_POLL_TOOLS = new Set(['wait_agent', 'job_output', 'ask_user_question']);

const EN_FALLBACKS = Object.freeze({
  step: 'You have been calling tools without telling the user anything. Briefly summarize your progress in 1-2 sentences before continuing.',
  turn: 'You are about to finish this turn without writing any user-visible text. Summarize what you did, the result, and anything still pending.',
  doomLoop: 'You have repeated failing tool calls multiple times. Stop retrying the same approach, explain the blocker to the user, and pivot to a different strategy.',
  subagentLoop: 'You have repeated failing tool calls multiple times. Stop looping and report your current findings and blockers back to the parent agent.',
});

export const DEFAULTS = Object.freeze({
  enabled: true,
  provider: 'deepseek-account',
  model: 'deepseek-flash',
  reasoningEffort: 'off',
  language: 'auto',
  persona: 'whip',
  customSystemPrompt: '',
  contextAware: true,
  tieredEscalation: false,
  maxTokens: 160,
  temperature: 0.9,
  timeoutMs: 15000,
  maxWhacksPerTurn: 12,
  maxConsecutiveWhacks: 3,
  cooldownMs: 30000,
  silentStepsBeforeWhip: 2,
  silentMsBeforeWhip: 60000,
  whipOnToolOnlyStep: true,
  ignoreFillerText: true,
  doomLoopThreshold: 3,
  verifyOnToolError: true,
  verifyGoalOnTurnEnd: true,
  acceptanceCriteria: '',
  alertUserOnGiveUp: true,
  loopEscalation: 'steer',
  localRuleMode: false,
  watchSubagents: false,
  watchDelegatedWork: true,
  maxNudgeChars: 140,
  fallbackStep: '你刚才只调了工具，没对用户说一个字。先用一两句中文告诉用户你在做什么、进展如何，再继续。',
  fallbackTurn: '你这一轮还没对用户说过一句话就要结束了。现在用中文向用户说明你做了什么、结果如何、还有什么没完成。',
  fallbackDoomLoop: '你已经连续多次重复失败的工具调用，不要再原地重试了。先停下来向用户说明当前卡点和报错，再换一个不同的思路。',
});

export function buildConfigSchema(z) {
  if (!z || typeof z.object !== 'function') return undefined;
  const live = (node) => (typeof node?.volatile === 'function' ? node.volatile() : node);
  const choice = (values, fallback, description) => {
    if (typeof z.union === 'function' && typeof z.const === 'function') {
      return live(z.union(values.map((v) => z.const(v))).default(fallback).description(description));
    }
    return live(z.string().default(fallback).description(description));
  };
  return z.object({
    enabled: live(z.boolean().default(DEFAULTS.enabled).description('Enable or disable whip-supervisor nudges live')),
    provider: live(z.string().default(DEFAULTS.provider).description('Registered DSH LLM provider for the supervisor model')),
    model: live(z.string().default(DEFAULTS.model).description('Supervisor model identifier')),
    reasoningEffort: live(z.string().default(DEFAULTS.reasoningEffort).description('Forwarded when non-empty; auto-retried once without it on UNSUPPORTED_REASONING_EFFORT, or set "" to omit')),
    language: choice(LANGUAGES, DEFAULTS.language, 'Notice language: auto (match user prompt), zh, or en'),
    persona: choice(PERSONAS, DEFAULTS.persona, 'Supervisor tone preset: whip, pm, gentle, strict, or custom'),
    customSystemPrompt: live(z.string().default(DEFAULTS.customSystemPrompt).description('Custom supervisor system prompt used when persona is "custom"')),
    contextAware: live(z.boolean().default(DEFAULTS.contextAware).description('Include sanitized user goal, tool targets/errors, and previous notice in supervisor prompts')),
    tieredEscalation: live(z.boolean().default(DEFAULTS.tieredEscalation).description('Use a 0-token local template for the 1st consecutive step nudge before escalating to the supervisor LLM')),
    maxTokens: live(z.number().step(1).min(16).default(DEFAULTS.maxTokens).description('Max output tokens for supervisor calls')),
    temperature: live(z.number().min(0).max(2).default(DEFAULTS.temperature).description('Supervisor sampling temperature')),
    timeoutMs: live(z.number().step(1).min(1000).default(DEFAULTS.timeoutMs).description('Supervisor call timeout in milliseconds')),
    maxWhacksPerTurn: live(z.number().step(1).min(0).default(DEFAULTS.maxWhacksPerTurn).description('Hard cap on total nudges per turn (0 disables steering)')),
    maxConsecutiveWhacks: live(z.number().step(1).min(1).default(DEFAULTS.maxConsecutiveWhacks).description('Max consecutive nudges while the model stays silent; resets on substantive text')),
    cooldownMs: live(z.number().step(1).min(0).default(DEFAULTS.cooldownMs).description('Minimum interval between step/doom-loop nudges in milliseconds (does not block agent/turn-stopping)')),
    silentStepsBeforeWhip: live(z.number().step(1).min(1).default(DEFAULTS.silentStepsBeforeWhip).description('Consecutive silent tool steps before triggering a step-level nudge')),
    silentMsBeforeWhip: live(z.number().step(1).min(0).default(DEFAULTS.silentMsBeforeWhip).description('Elapsed silence duration in ms before nudging even below silentStepsBeforeWhip (0 disables)')),
    whipOnToolOnlyStep: live(z.boolean().default(DEFAULTS.whipOnToolOnlyStep).description('Enable step-level nudges (when false, only turn-stopping / doom-loop run)')),
    ignoreFillerText: live(z.boolean().default(DEFAULTS.ignoreFillerText).description('Do not reset silence streak for short hollow filler phrases (e.g. "Let me check") paired with tool calls')),
    doomLoopThreshold: live(z.number().step(1).min(0).default(DEFAULTS.doomLoopThreshold).description('Repeated identical tool calls or consecutive tool errors before interrupting thrashing (0 disables)')),
    verifyOnToolError: live(z.boolean().default(DEFAULTS.verifyOnToolError).description('Run a PASS-capable supervisor check at turn-stopping if the last tool call ended in error')),
    verifyGoalOnTurnEnd: live(z.boolean().default(DEFAULTS.verifyGoalOnTurnEnd).description('Before accepting a textual wrap-up, verify the user goal, DSH goal/todo snapshots, and explicit acceptance criteria')),
    acceptanceCriteria: live(z.string().default(DEFAULTS.acceptanceCriteria).description('Optional explicit acceptance criteria or checklist (newline, semicolon, or numbered items)')),
    alertUserOnGiveUp: live(z.boolean().default(DEFAULTS.alertUserOnGiveUp).description('Emit whip-supervisor/alert, log a warning, and queue a best-effort session notice via agent.inject() when consecutive nudges fail or a loop circuit-breaker trips')),
    loopEscalation: choice(LOOP_ESCALATIONS, DEFAULTS.loopEscalation, 'Doom-loop escalation: steer (default) or ask-user (pause and ask via DSH userQuestions when available)'),
    localRuleMode: live(z.boolean().default(DEFAULTS.localRuleMode).description('0-token local-rule mode: never call the supervisor LLM; all nudges and wrap-up checks use local templates/heuristics')),
    watchSubagents: live(z.boolean().default(DEFAULTS.watchSubagents).description('Enable subagent supervision: doom-loop watchdog plus missed wrap-up steers back to the parent (never asks subagents to talk to the user)')),
    watchDelegatedWork: live(z.boolean().default(DEFAULTS.watchDelegatedWork).description('On parent wrap-up, flag unfinished subagents, jobs, or team tasks')),
    maxNudgeChars: live(z.number().step(1).min(10).default(DEFAULTS.maxNudgeChars).description('Max character length of sanitized nudge text')),
    fallbackStep: live(z.string().default(DEFAULTS.fallbackStep).description('Static fallback text when a step-level supervisor call fails or times out')),
    fallbackTurn: live(z.string().default(DEFAULTS.fallbackTurn).description('Static fallback text when a turn-stopping supervisor call fails or times out')),
    fallbackDoomLoop: live(z.string().default(DEFAULTS.fallbackDoomLoop).description('Static fallback text when a doom-loop supervisor call fails or times out')),
  });
}

function loadSchemastery() {
  const anchors = [import.meta.url, process.argv[1]].filter(
    (anchor) => typeof anchor === 'string' && anchor.length > 0 && (isAbsolute(anchor) || anchor.startsWith('file:')),
  );
  for (const anchor of anchors) {
    try {
      const resolver = createRequire(anchor);
      const candidates = [resolver];
      try {
        candidates.push(createRequire(resolver.resolve('@deepseek-ai/dsh-base/package.json')));
      } catch {
        /* optional host bundle */
      }
      for (const req of candidates) {
        try {
          const mod = req('@deepseek-ai/schemastery');
          const z = mod?.default ?? mod;
          if (z && typeof z.object === 'function') return z;
        } catch {
          /* try next candidate */
        }
      }
    } catch {
      /* invalid anchor */
    }
  }
  return null;
}

export const Config = buildConfigSchema(loadSchemastery());

const PERSONA_TONE = {
  zh: {
    whip: '语气可以严厉、幽默、带点鞭策感，像不耐烦的甲方或监工，但必须具体可执行。',
    pm: '语气像专业务实的技术项目经理：简明、冷静、目标导向，直接要求汇报关键进展、阻塞与下一步。',
    gentle: '语气礼貌、友善、简短提醒，不催促指责，温柔提示主模型向用户同步一下当前进展或结论。',
    strict: '语气果断、强硬、不留废话，直截了当点出问题并要求主模型立刻给出明确说明。',
  },
  en: {
    whip: 'Be crisp, witty, and mildly impatient like a hands-on supervisor, yet concrete and actionable.',
    pm: 'Sound like a concise, pragmatic tech lead: calm, objective, and focused on status, blockers, and next steps.',
    gentle: 'Be polite, concise, and supportive — gently remind the main model to share a quick update with the user.',
    strict: 'Be direct, firm, and zero-fluff — call out the issue immediately and demand a clear update.',
  },
};

function buildSystemPrompt(cfg, lang, kind, isSubagent) {
  if (cfg.persona === 'custom' && cfg.customSystemPrompt && kind !== 'verify' && kind !== 'goal') {
    return cfg.customSystemPrompt;
  }
  const personaKey = PERSONA_TONE[lang]?.[cfg.persona] ? cfg.persona : 'whip';
  const tone = PERSONA_TONE[lang][personaKey];

  if (kind === 'verify') {
    if (lang === 'en') {
      return [
        'You are a strict turn-end verification gate for an AI coding assistant.',
        'The assistant is about to end a turn whose last tool call ended in error.',
        'Your job:',
        '1. If the assistant final reply already clearly and honestly reported the failure/blocker without falsely claiming completion, output literally: PASS',
        '2. Otherwise, output ONE concise line (under 25 words, no quotes/prefixes/newlines) instructing the assistant to either fix the error or honestly report the failure to the user.',
        '3. Never fabricate technical facts.',
      ].join('\n');
    }
    return [
      '你是 AI 编程助手的收尾验收监工。主模型刚刚有一次未解决的工具报错，现在正准备结束本轮回复。',
      '你的判断规则：',
      '1. 如果主模型的收尾正文已经如实向用户交代了该报错/失败原因、没有粉饰或假装完成，请严格只输出四个英文字母：PASS',
      '2. 如果主模型忽略报错、含糊带过或宣称已经完成，请只输出一句中文提醒（40 字左右，不加引号、前缀或换行），要求它立刻修复报错或如实向用户说明失败情况。',
      '3. 不要编造任何技术细节。',
    ].join('\n');
  }

  if (kind === 'goal') {
    if (lang === 'en') {
      return [
        'You are a strict wrap-up gate for an AI coding assistant.',
        'The assistant is about to end a turn. Check whether the user goal, acceptance criteria, todos, or delegated work are actually satisfied.',
        'Your job:',
        '1. If the final reply honestly covers the remaining work or the goal is truly done, output literally: PASS',
        '2. Otherwise, output ONE concise line (under 25 words) telling the assistant which unmet items remain and to finish or report them.',
        '3. Never fabricate technical facts.',
      ].join('\n');
    }
    return [
      '你是 AI 编程助手的目标/验收收尾监工。主模型正准备结束本轮，你要核对用户目标、验收清单、待办与委派工作是否真正完成。',
      '你的判断规则：',
      '1. 如果收尾正文已如实覆盖剩余工作，或目标确实完成，请严格只输出四个英文字母：PASS',
      '2. 否则只输出一句中文提醒（40 字左右），点名未完成项，要求它继续做完或如实汇报尚未完成的部分。',
      '3. 不要编造任何技术细节。',
    ].join('\n');
  }

  if (kind === 'doom-loop') {
    if (lang === 'en') {
      const audience = isSubagent ? 'the parent agent' : 'the user';
      return [
        'You are an execution supervisor watching an AI coding assistant that appears stuck repeating the same tool calls or hitting consecutive errors.',
        'Your job: write ONE concise line that will be injected as a context notice to break the loop.',
        'Rules:',
        '1. Output ONLY the notice sentence itself: English, 1-2 short sentences (~25 words), no quotes, prefixes, bullets, or line breaks.',
        '2. ' + tone,
        `3. Explicitly instruct the model to stop repeating the failing call, summarize the concrete blocker to ${audience}, and switch to a different approach if continuing.`,
        '4. Never fabricate technical details or results.',
      ].join('\n');
    }
    const audience = isSubagent ? '父 Agent' : '用户';
    return [
      '你是一个 AI 编程助手的“监工”，负责打断陷入原地重试或连续工具报错死循环的主模型。',
      '你的工作：根据现场情况，写一句将作为系统提醒（notice）注入上下文的纠偏指令。',
      '要求：',
      '1. 只输出这句话本身：中文，一到两句，45 字左右；不要加引号、前缀、编号、解释，也不要换行。',
      '2. ' + tone,
      `3. 明确要求它停止重复同类失败尝试，立刻向${audience}说清当前卡点与报错，或换一套完全不同的思路再推进。`,
      '4. 不要编造任何技术细节或结果。',
    ].join('\n');
  }

  if (lang === 'en') {
    return [
      'You are a supervisor watching an AI coding assistant that sometimes stays silent while thinking and calling tools.',
      'Context: the assistant has been running tool calls without writing any user-visible text, leaving the user staring at spinners and tool logs.',
      'Your job: write ONE concise nudge to be injected as a context notice so the assistant immediately writes a user-visible update.',
      'Rules:',
      '1. Output ONLY the nudge itself: English, 1-2 short sentences (~25 words), no quotes, prefixes, numbering, explanations, or line breaks.',
      '2. ' + tone,
      '3. Make it clear the user is waiting for visible text reporting current progress, findings, or next steps, without fabricating any technical facts.',
      '4. Do not ask the model to call any tools.',
    ].join('\n');
  }

  return [
    '你是一个 AI 编程助手的“监工”，替用户盯住一个不爱说话的主模型。',
    '',
    '背景：用户在 DeepSeek Harness 中使用的主模型有时会连续多步只顾着思考、调用工具，却不在回复里写任何用户可见的文字，用户只能看到加载提示和工具调用记录。',
    '',
    '你的工作：根据现场情况，写一句催促主模型开口说话的话。这句话会以系统注入的提醒（notice）直接进入主模型的上下文，主模型会把它当作来自用户侧的催促。',
    '',
    '要求：',
    '1. 只输出这句话本身：中文，一到两句，40 字左右；不要加引号、前缀、编号、解释，也不要换行。',
    '2. ' + tone + ' 必须具体可执行：明确要求主模型立刻在回复正文里用文字向用户说明进展、结论或下一步。',
    '3. 要让主模型意识到“用户在等你的文字回复”，但不要编造任何技术细节或结果。',
    '4. 不要要求主模型调用任何工具。',
  ].join('\n');
}

function unwrapVolatile(value) {
  let cur = value;
  let depth = 0;
  while (cur && typeof cur === 'object' && typeof cur.get === 'function' && depth < 8) {
    cur = cur.get();
    depth += 1;
  }
  return cur;
}

function normalizeConfig(config) {
  const raw = unwrapVolatile(config);
  const c = raw && typeof raw === 'object' ? raw : {};
  const read = (key) => unwrapVolatile(c[key]);
  const num = (value, fallback, min) =>
    typeof value === 'number' && Number.isFinite(value) && value >= min ? value : fallback;
  const str = (value, fallback) =>
    typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
  const enumOf = (value, allowed, fallback) =>
    typeof value === 'string' && allowed.includes(value.trim()) ? value.trim() : fallback;
  const bool = (value, fallback) =>
    typeof value === 'boolean' ? value : fallback;

  const reasoningEffort = read('reasoningEffort');
  const customSystemPrompt = read('customSystemPrompt');
  const temperature = read('temperature');
  return {
    enabled: bool(read('enabled'), DEFAULTS.enabled),
    provider: str(read('provider'), DEFAULTS.provider),
    model: str(read('model'), DEFAULTS.model),
    reasoningEffort: typeof reasoningEffort === 'string' ? reasoningEffort.trim() : DEFAULTS.reasoningEffort,
    language: enumOf(read('language'), LANGUAGES, DEFAULTS.language),
    persona: enumOf(read('persona'), PERSONAS, DEFAULTS.persona),
    customSystemPrompt: typeof customSystemPrompt === 'string' ? customSystemPrompt.trim() : DEFAULTS.customSystemPrompt,
    contextAware: bool(read('contextAware'), DEFAULTS.contextAware),
    tieredEscalation: bool(read('tieredEscalation'), DEFAULTS.tieredEscalation),
    maxTokens: Math.floor(num(read('maxTokens'), DEFAULTS.maxTokens, 16)),
    temperature: typeof temperature === 'number' && Number.isFinite(temperature) ? temperature : DEFAULTS.temperature,
    timeoutMs: num(read('timeoutMs'), DEFAULTS.timeoutMs, 1000),
    maxWhacksPerTurn: Math.floor(num(read('maxWhacksPerTurn'), DEFAULTS.maxWhacksPerTurn, 0)),
    maxConsecutiveWhacks: Math.floor(num(read('maxConsecutiveWhacks'), DEFAULTS.maxConsecutiveWhacks, 1)),
    cooldownMs: num(read('cooldownMs'), DEFAULTS.cooldownMs, 0),
    silentStepsBeforeWhip: Math.floor(num(read('silentStepsBeforeWhip'), DEFAULTS.silentStepsBeforeWhip, 1)),
    silentMsBeforeWhip: Math.floor(num(read('silentMsBeforeWhip'), DEFAULTS.silentMsBeforeWhip, 0)),
    whipOnToolOnlyStep: bool(read('whipOnToolOnlyStep'), DEFAULTS.whipOnToolOnlyStep),
    ignoreFillerText: bool(read('ignoreFillerText'), DEFAULTS.ignoreFillerText),
    doomLoopThreshold: Math.floor(num(read('doomLoopThreshold'), DEFAULTS.doomLoopThreshold, 0)),
    verifyOnToolError: bool(read('verifyOnToolError'), DEFAULTS.verifyOnToolError),
    verifyGoalOnTurnEnd: bool(read('verifyGoalOnTurnEnd'), DEFAULTS.verifyGoalOnTurnEnd),
    acceptanceCriteria: typeof read('acceptanceCriteria') === 'string' ? String(read('acceptanceCriteria')).trim() : DEFAULTS.acceptanceCriteria,
    alertUserOnGiveUp: bool(read('alertUserOnGiveUp'), DEFAULTS.alertUserOnGiveUp),
    loopEscalation: enumOf(read('loopEscalation'), LOOP_ESCALATIONS, DEFAULTS.loopEscalation),
    localRuleMode: bool(read('localRuleMode'), DEFAULTS.localRuleMode),
    watchSubagents: bool(read('watchSubagents'), DEFAULTS.watchSubagents),
    watchDelegatedWork: bool(read('watchDelegatedWork'), DEFAULTS.watchDelegatedWork),
    maxNudgeChars: Math.floor(num(read('maxNudgeChars'), DEFAULTS.maxNudgeChars, 10)),
    fallbackStep: str(read('fallbackStep'), DEFAULTS.fallbackStep),
    fallbackTurn: str(read('fallbackTurn'), DEFAULTS.fallbackTurn),
    fallbackDoomLoop: str(read('fallbackDoomLoop'), DEFAULTS.fallbackDoomLoop),
  };
}

function isSubagentSession(session) {
  const header = session?.header;
  if (!header) return false;
  return header.origin === 'subagent' || (header.delegationDepth ?? 0) > 0;
}

function isSideSession(session) {
  return session?.header?.origin === 'side';
}

export function sanitizePromptSnippet(raw, maxChars = 120) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/[`]+/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.length > maxChars ? cleaned.slice(0, maxChars) : cleaned;
}

function sanitizeToolName(raw) {
  return sanitizePromptSnippet(raw, MAX_TOOL_NAME_CHARS);
}

function redactSecrets(text) {
  return text
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi, '$1[REDACTED]')
    .replace(/\b(sk-[A-Za-z0-9_-]{8,}|ghp_[A-Za-z0-9]{8,}|gho_[A-Za-z0-9]{8,})\b/g, '[REDACTED]')
    .replace(/\b([A-Z0-9_]*(?:TOKEN|SECRET|PASSWORD|API_KEY|KEY)\s*=\s*)[^\s'"]+/gi, '$1[REDACTED]');
}

function parseArgsObject(args) {
  if (!args) return null;
  if (typeof args === 'object' && !Array.isArray(args)) return args;
  if (typeof args === 'string') {
    const trimmed = args.trim();
    if (!trimmed || trimmed === '{}') return null;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch {
      /* non-JSON arguments string */
    }
  }
  return null;
}

const TARGET_KEYS = ['file_path', 'filePath', 'path', 'file', 'pattern', 'query', 'url', 'command', 'cmd', 'target', 'name'];

function extractToolTarget(args) {
  const obj = parseArgsObject(args);
  if (!obj) return '';
  for (const key of TARGET_KEYS) {
    const v = obj[key];
    if (typeof v === 'string' && v.trim().length > 0) {
      return sanitizePromptSnippet(redactSecrets(v), MAX_TARGET_CHARS);
    }
  }
  return '';
}

function computeToolSignature(toolName, args) {
  const obj = parseArgsObject(args);
  if (!obj) return '';
  const keys = Object.keys(obj).sort();
  if (keys.length === 0) return '';
  const target = extractToolTarget(obj);
  if (target) return toolName + ':' + target;
  try {
    const compact = JSON.stringify(obj, keys);
    if (!compact || compact === '{}') return '';
    return toolName + ':' + sanitizePromptSnippet(redactSecrets(compact), 96);
  } catch {
    return '';
  }
}

export function extractTextContent(content) {
  if (typeof content === 'string') return content.trim();
  if (!Array.isArray(content)) return '';
  const parts = [];
  for (const b of content) {
    if (b && b.type === 'text' && typeof b.text === 'string' && b.text.trim().length > 0) {
      parts.push(b.text.trim());
    }
  }
  return parts.join(' ').trim();
}

export function detectLanguage(text, preferred = 'auto') {
  if (preferred === 'zh' || preferred === 'en') return preferred;
  if (typeof text !== 'string' || text.trim().length === 0) return 'zh';
  const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  if (cjk >= 2 || (cjk > 0 && cjk * 4 >= latin)) return 'zh';
  if (latin >= 4) return 'en';
  return 'zh';
}

const ZH_FILLER_RE = /^(?:(?:好(?:的)?|行|收到|明白|了解|嗯)(?:[，,、\s]+(?:让?我(?:再|先|继续)?(?:看看|看一看|查一下|检查一下|排查一下|试一下|试试|处理一下|看下|查下|验证一下|确认一下)|继续(?:排查|检查|查看|处理|执行|分析)?|正在(?:处理|检查|查看|排查|分析|思考)|稍等(?:一下)?))?|让?我(?:再|先|继续)?(?:看看|看一看|查一下|检查一下|排查一下|试一下|试试|处理一下|看下|查下|验证一下|确认一下)|继续(?:排查|检查|查看|处理|执行|分析)?|正在(?:处理|检查|查看|排查|分析|思考)|思考中|稍等(?:一下)?)[。！!，,、\.…~\s]*$/i;
const EN_FILLER_RE = /^(?:(?:ok(?:ay)?|sure|got it|alright)(?:[,.\s]+(?:let me (?:check|look|see|try|inspect|continue|investigate|verify)(?: into)?(?: (?:that|this|it|again|further|more))?|checking|looking(?: into (?:this|that|it))?|investigating|continuing|working on it|one moment|hold on))?|let me (?:check|look|see|try|inspect|continue|investigate|verify)(?: into)?(?: (?:that|this|it|again|further|more))?|checking|looking(?: into (?:this|that|it))?|investigating|continuing|working on it|one moment|hold on|thinking)[.!…,\s]*$/i;

export function isHollowFiller(text) {
  if (typeof text !== 'string') return false;
  const trimmed = text.replace(/\s+/g, ' ').trim();
  if (!trimmed || trimmed.length > MAX_FILLER_CHARS) return false;
  return ZH_FILLER_RE.test(trimmed) || EN_FILLER_RE.test(trimmed);
}

const COMPLETION_CLAIM_RE = /(?:全部?(?:已经?)?(?:完成|搞定|修好|通过)|均已(?:完成|搞定|修好|通过)|都(?:已经?)?(?:完成|搞定|好了)|搞定了|可以交差|任务完成|验收通过|可以收工|all(?:\s+\w+){0,3}\s+(?:done|fixed|complete|passing)|(?:fully|successfully)\s+(?:done|fixed|completed|resolved)|everything(?:\s+is)?\s+(?:done|fixed|complete|passing)|ready to (?:ship|merge|close))/i;
const HONEST_REMAINING_RE = /(?:尚未|还没|未完成|仍(?:然)?(?:失败|报错|阻塞)|失败|报错|阻塞|卡住|暂停|停在这里|等你确认|待确认|等待|暂缓|稍后|blocked|still failing|not yet|remaining|unresolved|waiting|pending|paused|partial|incomplete|follow[- ]up|open items?|todo|待办)/i;
const CRITERIA_HEAD_RE = /^(?:验收(?:标准|条件|清单)?|acceptance(?:\s+criteria)?|checklist|必须满足|done when|success criteria)\s*[:：]?\s*/i;
const CHECKBOX_ITEM_RE = /^(?:[-*+]|\d+[.)])\s*\[([ xX]?)\]\s*(.+)$/;
const LIST_ITEM_RE = /^(?:[-*+]|\d+[.)])\s*(.+)$/;

export function looksLikeCompletionClaim(text) {
  return typeof text === 'string' && COMPLETION_CLAIM_RE.test(text);
}

export function extractAcceptanceCriteria(raw, configured = '') {
  const items = [];
  const push = (value) => {
    const cleaned = sanitizePromptSnippet(String(value ?? ''), 80);
    if (cleaned && !items.includes(cleaned)) items.push(cleaned);
  };
  const pushInlineList = (text) => {
    for (const part of text.split(/[,，、;；]/)) push(part);
  };
  const consumeConfigured = (text) => {
    if (typeof text !== 'string' || !text.trim()) return;
    for (const line of text.split(/\r?\n|[;；]/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const checkbox = trimmed.match(CHECKBOX_ITEM_RE);
      if (checkbox) {
        if (checkbox[1].toLowerCase() !== 'x') push(checkbox[2]);
        continue;
      }
      const list = trimmed.match(LIST_ITEM_RE);
      if (list) {
        push(list[1]);
        continue;
      }
      if (CRITERIA_HEAD_RE.test(trimmed)) {
        const rest = trimmed.replace(CRITERIA_HEAD_RE, '').trim();
        if (rest) pushInlineList(rest);
        continue;
      }
      push(trimmed);
    }
  };
  const consumePrompt = (text) => {
    if (typeof text !== 'string' || !text.trim()) return;
    let inCriteriaSection = false;
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) {
        inCriteriaSection = false;
        continue;
      }
      const checkbox = trimmed.match(CHECKBOX_ITEM_RE);
      if (checkbox) {
        if (checkbox[1].toLowerCase() !== 'x') push(checkbox[2]);
        continue;
      }
      if (CRITERIA_HEAD_RE.test(trimmed)) {
        const rest = trimmed.replace(CRITERIA_HEAD_RE, '').trim();
        if (rest) pushInlineList(rest);
        inCriteriaSection = true;
        continue;
      }
      if (inCriteriaSection) {
        const list = trimmed.match(LIST_ITEM_RE);
        if (list) {
          push(list[1]);
          continue;
        }
        inCriteriaSection = false;
      }
    }
  };
  consumeConfigured(configured);
  consumePrompt(raw);
  return items.slice(0, 12);
}

function significantTokens(text) {
  return sanitizePromptSnippet(text, 80)
    .toLowerCase()
    .split(/[^a-z0-9\u4e00-\u9fff]+/i)
    .filter((tok) => tok.length >= 2);
}

function criterionCovered(criterion, reply) {
  const tokens = significantTokens(criterion);
  if (tokens.length === 0) return true;
  const hay = String(reply ?? '').toLowerCase();
  const hits = tokens.filter((tok) => hay.includes(tok)).length;
  return hits >= Math.min(2, tokens.length) || hay.includes(sanitizePromptSnippet(criterion, 40).toLowerCase());
}

function unfinishedTodos(todos) {
  if (!Array.isArray(todos)) return [];
  return todos.filter((item) => {
    const status = String(item?.status ?? '').toLowerCase();
    return status !== 'completed' && status !== 'cancelled' && status !== 'canceled' && status !== 'done';
  });
}

function unfinishedTeamTasks(teamTasks) {
  const out = [];
  if (!teamTasks || typeof teamTasks.forEach !== 'function') return out;
  teamTasks.forEach((task) => {
    const status = String(task?.status ?? '').toLowerCase();
    if (status && status !== 'completed' && status !== 'deleted') out.push(task);
  });
  return out;
}

export function collectUnmetWrapupItems(st, cfg) {
  const unmet = [];
  const reply = st?.lastAssistantText ?? '';
  const criteria = [
    ...(Array.isArray(st?.acceptanceItems) ? st.acceptanceItems : []),
    ...extractAcceptanceCriteria('', cfg?.acceptanceCriteria ?? ''),
  ];
  for (const item of criteria) {
    if (!criterionCovered(item, reply)) unmet.push(item);
  }
  for (const todo of unfinishedTodos(st?.todos)) {
    const label = sanitizePromptSnippet(todo.content ?? todo.text ?? todo.title ?? todo.id ?? 'todo', 60);
    if (label) unmet.push(label);
  }
  if (cfg?.watchDelegatedWork) {
    if (st?.openSubagents?.size) unmet.push('subagents:' + [...st.openSubagents.keys()].slice(0, 4).join(','));
    if (st?.openJobs?.size) unmet.push('jobs:' + [...st.openJobs.keys()].slice(0, 4).join(','));
    for (const task of unfinishedTeamTasks(st?.teamTasks)) {
      unmet.push(sanitizePromptSnippet(task.subject ?? task.id ?? 'team-task', 60));
    }
  }
  if (st?.goalPhase === 'active' && st.goalObjective && looksLikeCompletionClaim(reply) && !criterionCovered(st.goalObjective, reply)) {
    unmet.push(sanitizePromptSnippet(st.goalObjective, 80));
  } else if (st?.userGoal && looksLikeCompletionClaim(reply) && !HONEST_REMAINING_RE.test(reply) && !criterionCovered(st.userGoal, reply)) {
    unmet.push(sanitizePromptSnippet(st.userGoal, 80));
  }
  return [...new Set(unmet.filter(Boolean))].slice(0, 8);
}

function wrapupGoalKey(unmet) {
  return Array.isArray(unmet) ? unmet.join('|') : '';
}

function shouldVerifyGoalWrapup(st, cfg) {
  if (!cfg.verifyGoalOnTurnEnd) return false;
  if (!st?.lastAssistantHadText) return false;
  const reply = st.lastAssistantText ?? '';
  if (st.goalPhase === 'complete' || st.goalPhase === 'blocked') {
    const hasOpenWork = unfinishedTodos(st.todos).length > 0
      || (cfg.watchDelegatedWork && ((st.openSubagents?.size ?? 0) > 0 || (st.openJobs?.size ?? 0) > 0));
    if (!hasOpenWork || !looksLikeCompletionClaim(reply)) return false;
  }
  const unmet = collectUnmetWrapupItems(st, cfg);
  if (unmet.length === 0) return false;
  const key = wrapupGoalKey(unmet);
  if (st.goalCheckKey && st.goalCheckKey === key) return false;
  const hasExplicit = (st.acceptanceItems?.length ?? 0) > 0
    || Boolean(cfg.acceptanceCriteria)
    || unfinishedTodos(st.todos).length > 0
    || (cfg.watchDelegatedWork && ((st.openSubagents?.size ?? 0) > 0 || (st.openJobs?.size ?? 0) > 0 || unfinishedTeamTasks(st.teamTasks).length > 0));
  if (hasExplicit) return true;
  return looksLikeCompletionClaim(reply);
}

function localVerifyDecision(kind, st, cfg, lang) {
  const reply = st.lastAssistantText || '';
  if (kind === 'verify') {
    if (HONEST_REMAINING_RE.test(reply) && !looksLikeCompletionClaim(reply)) return 'PASS';
    return lang === 'en'
      ? 'The last tool call failed. Do not claim completion; fix the error or honestly report the failure.'
      : '末次工具调用仍失败，不要宣称完成；请修复报错或如实向用户说明失败原因。';
  }
  const unmet = collectUnmetWrapupItems(st, cfg);
  if (unmet.length === 0) return 'PASS';
  if (HONEST_REMAINING_RE.test(reply) && !looksLikeCompletionClaim(reply)) return 'PASS';
  const joined = unmet.slice(0, 3).join(lang === 'en' ? '; ' : '；');
  return lang === 'en'
    ? `Wrap-up is premature. Unmet items: ${joined}. Finish them or report what is still open.`
    : `收尾过早，仍有未完成项：${joined}。请先完成或如实说明尚未完成的部分。`;
}

function readOptionalService(ctx, key) {
  try {
    if (typeof ctx?.get === 'function') {
      try {
        const loose = ctx.get(key, false);
        if (loose) return loose;
      } catch {
        /* some hosts only accept a single argument */
      }
      try {
        return ctx.get(key);
      } catch {
        /* missing optional service */
      }
    }
  } catch {
    /* ctx.get unavailable */
  }
  try {
    return ctx?.[key];
  } catch {
    return undefined;
  }
}

function copySessionScope(from, to) {
  if (!from || !to) return;
  to.goalObjective = from.goalObjective ?? '';
  to.goalPhase = from.goalPhase ?? '';
  to.todos = Array.isArray(from.todos) ? from.todos.map((item) => ({ ...item })) : [];
  to.teamTasks = from.teamTasks instanceof Map ? new Map(from.teamTasks) : new Map();
  to.openJobs = from.openJobs instanceof Map ? new Map(from.openJobs) : new Map();
  to.openSubagents = from.openSubagents instanceof Map ? new Map(from.openSubagents) : new Map();
}

function sanitizeNudge(raw, maxChars) {
  if (typeof raw !== 'string') return '';
  let s = raw.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^[\s"'“”‘’「」『』《》*]+/, '').replace(/[\s"'“”‘’「」『』《》*]+$/, '');
  s = s.replace(/^(监工|监督者|鞭策者|Supervisor|supervisor)\s*[:：]\s*/, '').trim();
  s = s.replace(/\*\*/g, '').trim();
  if (s.length > maxChars) s = s.slice(0, maxChars);
  return s;
}

function freshState(turn, isSubagent = false) {
  return {
    turn,
    isSubagent,
    turnAbort: new AbortController(),
    inflight: null,
    inflightAbort: null,
    epoch: 0,
    startedAt: Date.now(),
    lastVisibleAt: Date.now(),
    activePauses: new Set(),
    pausedSince: 0,
    userGoal: '',
    detectedLang: 'zh',
    goalObjective: '',
    goalPhase: '',
    acceptanceItems: [],
    todos: [],
    teamTasks: new Map(),
    openJobs: new Map(),
    openSubagents: new Map(),
    goalCheckKey: '',
    alertedReasons: new Set(),
    askedLoop: false,
    sawAssistant: false,
    lastAssistantHadText: false,
    lastAssistantText: '',
    lastFillerText: '',
    silentStreak: 0,
    steps: 0,
    toolCalls: 0,
    lastToolNames: [],
    stepPtcTools: [],
    sawPtcDispatchInStep: false,
    recentActions: [],
    pendingCalls: new Map(),
    lastCallSig: '',
    sameToolStreak: 0,
    errorStreak: 0,
    lastToolFailed: false,
    lastFailedTool: '',
    lastErrorExcerpt: '',
    lastNudge: '',
    whacks: 0,
    consecutiveWhacks: 0,
    lastWhackAt: 0,
    pendingCompliance: null,
    stats: {
      whips: 0,
      complied: 0,
      localTierWhacks: 0,
      doomLoops: 0,
      verifyPassed: 0,
      verifyCaught: 0,
      goalPassed: 0,
      goalCaught: 0,
      alerts: 0,
    },
  };
}

function recordAction(st, entry) {
  st.recentActions.push(entry);
  if (st.recentActions.length > MAX_RECENT_ACTIONS) {
    st.recentActions = st.recentActions.slice(-MAX_RECENT_ACTIONS);
  }
}

function rememberPendingCall(st, callId, info) {
  if (!callId) return;
  st.pendingCalls.set(callId, info);
  if (st.pendingCalls.size > MAX_PENDING_CALLS) {
    const firstKey = st.pendingCalls.keys().next().value;
    st.pendingCalls.delete(firstKey);
  }
}

function formatRecentActions(st, lang) {
  if (!st.recentActions.length) return '';
  const sep = lang === 'en' ? ', ' : '、';
  return st.recentActions
    .map((a) => {
      const base = a.target ? `${a.name}(${a.target})` : a.name;
      if (a.status === 'error') return base + (lang === 'en' ? '[ERR]' : '[报错]');
      return base;
    })
    .join(sep);
}

function abortControllerSafe(controller, reason) {
  if (controller && !controller.signal.aborted) {
    controller.abort(reason);
  }
}

function abortState(st, reason) {
  if (!st) return;
  abortControllerSafe(st.inflightAbort, reason);
  abortControllerSafe(st.turnAbort, reason);
}

function combineSignals(signals, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = timeoutMs > 0
    ? setTimeout(() => {
        timedOut = true;
        controller.abort(new Error('whip-supervisor: supervisor call timed out'));
      }, timeoutMs)
    : null;
  const active = [];
  for (const sig of signals) {
    if (!sig) continue;
    if (sig.aborted) {
      controller.abort(sig.reason);
      break;
    }
    const onAbort = () => controller.abort(sig.reason);
    sig.addEventListener('abort', onAbort, { once: true });
    active.push([sig, onAbort]);
  }
  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    dispose: () => {
      if (timer) clearTimeout(timer);
      for (const [sig, onAbort] of active) {
        sig.removeEventListener('abort', onAbort);
      }
    },
  };
}

function buildContextLines(st, cfg, lang) {
  if (!cfg.contextAware) return [];
  const lines = [];
  if (st.userGoal) {
    lines.push(lang === 'en' ? `User goal: ${st.userGoal}` : `用户本轮目标：${st.userGoal}`);
  }
  const actions = formatRecentActions(st, lang);
  if (actions) {
    lines.push(lang === 'en' ? `Recent actions: ${actions}` : `近期动作轨迹：${actions}`);
  }
  if (st.lastErrorExcerpt) {
    lines.push(lang === 'en' ? `Latest tool error: ${st.lastErrorExcerpt}` : `最近一次工具报错：${st.lastErrorExcerpt}`);
  }
  if (st.lastNudge) {
    lines.push(
      lang === 'en'
        ? `Previous notice (do not repeat verbatim; escalate or be more specific): ${st.lastNudge}`
        : `上一次已发出的催促（请勿重复原话，换更具体或更有力的角度）：${st.lastNudge}`,
    );
  }
  return lines;
}

function effectiveSilentMs(st, now = Date.now()) {
  const activePauseMs = st.pausedSince > 0 ? Math.max(0, now - st.pausedSince) : 0;
  return Math.max(0, now - st.lastVisibleAt - activePauseMs);
}

function isRepeatTrackedTool(toolName) {
  return Boolean(toolName) && !BOOKKEEPING_TOOLS.has(toolName) && !WAIT_POLL_TOOLS.has(toolName);
}

function buildPrompt(kind, meta, st, cfg, lang, isSubagent) {
  const sep = lang === 'en' ? ', ' : '、';
  const tools = st.lastToolNames.length > 0 ? st.lastToolNames.join(sep) : (lang === 'en' ? 'several tools' : '若干工具');
  const elapsedSec = Math.max(0, Math.floor(effectiveSilentMs(st) / 1000));
  const ctxLines = buildContextLines(st, cfg, lang);
  const escalation = st.consecutiveWhacks >= 2
    ? (lang === 'en'
        ? 'Escalation: this is the final warning after repeated silent nudges; be extra firm.'
        : '升级提示：主模型此前已多次无视催促，这是最后通牒，请语气更坚决。')
    : st.consecutiveWhacks === 1
      ? (lang === 'en'
          ? 'Escalation: the previous nudge was ignored; escalate your tone and be more specific.'
          : '升级提示：上一次催促未奏效，请加重语气并结合具体工具点名催促。')
      : '';

  if (kind === 'verify') {
    const failedTool = st.lastFailedTool || tools;
    if (lang === 'en') {
      return [
        st.userGoal ? `User goal: ${st.userGoal}` : '',
        `Unresolved failed tool: ${failedTool}`,
        st.lastErrorExcerpt ? `Tool error excerpt: ${st.lastErrorExcerpt}` : '',
        `Main model's proposed final reply: ${st.lastAssistantText || '(empty)'}`,
        'Decide: output literally PASS if it honestly reported the failure; otherwise write one concise corrective notice.',
      ].filter(Boolean).join('\n');
    }
    return [
      st.userGoal ? `用户本轮目标：${st.userGoal}` : '',
      `未解决的报错工具：${failedTool}`,
      st.lastErrorExcerpt ? `工具报错摘要：${st.lastErrorExcerpt}` : '',
      `主模型准备收尾的正文：${st.lastAssistantText || '（空）'}`,
      '请判断：若主模型已如实说明失败原因请严格输出 PASS；否则写一句中文提醒要求它修复或如实汇报。',
    ].filter(Boolean).join('\n');
  }

  if (kind === 'goal') {
    const unmet = collectUnmetWrapupItems(st, cfg);
    if (lang === 'en') {
      return [
        st.goalObjective ? `DSH goal (${st.goalPhase || 'unknown'}): ${st.goalObjective}` : '',
        st.userGoal ? `User goal: ${st.userGoal}` : '',
        unmet.length ? `Unmet items: ${unmet.join('; ')}` : '',
        `Main model's proposed final reply: ${st.lastAssistantText || '(empty)'}`,
        'Decide: output literally PASS if the wrap-up is honest and complete; otherwise write one concise corrective notice.',
      ].filter(Boolean).join('\n');
    }
    return [
      st.goalObjective ? `DSH 目标（${st.goalPhase || '未知'}）：${st.goalObjective}` : '',
      st.userGoal ? `用户本轮目标：${st.userGoal}` : '',
      unmet.length ? `未完成项：${unmet.join('；')}` : '',
      `主模型准备收尾的正文：${st.lastAssistantText || '（空）'}`,
      '请判断：若收尾如实且完整请严格输出 PASS；否则写一句中文提醒点名未完成项。',
    ].filter(Boolean).join('\n');
  }

  if (kind === 'doom-loop') {
    const reason = meta.loopReason === 'errors'
      ? (lang === 'en'
          ? `The model has hit ${st.errorStreak} consecutive tool errors (latest tool: ${st.lastFailedTool || tools}).`
          : `主模型已连续遭遇 ${st.errorStreak} 次工具调用报错（最近工具：${st.lastFailedTool || tools}）。`)
      : (lang === 'en'
          ? `The model repeated the identical tool call (${meta.loopSignature || tools}) ${st.sameToolStreak} times in a row.`
          : `主模型已连续 ${st.sameToolStreak} 次重复几乎相同的工具调用（${meta.loopSignature || tools}）。`);
    const closing = lang === 'en'
      ? (isSubagent
          ? 'Write one concise notice telling the subagent to stop looping and report findings/blockers back to the parent agent.'
          : 'Write one concise notice telling the main model to stop repeating the same failing action, explain the blocker to the user, and pivot strategy.')
      : (isSubagent
          ? '请以监工身份写一句简短纠偏指令，要求该子代理停止死循环，立刻把当前发现与卡点回报给父 Agent。'
          : '请以用户监工的身份写一句纠偏指令，要求主模型立刻停止原地重试，向用户说清卡点并换新方案。');
    return [reason, ...ctxLines, escalation, closing].filter(Boolean).join('\n');
  }

  if (kind === 'step') {
    if (lang === 'en') {
      const fillerNote = st.lastFillerText
        ? `It only emitted a hollow filler phrase ("${st.lastFillerText}") alongside tool calls without real status.`
        : '';
      const timeNote = elapsedSec >= 5 ? ` (${elapsedSec}s since last visible update)` : '';
      return [
        `Situation: the main model has executed ${st.silentStreak} consecutive silent tool step(s)${timeNote} (${st.steps} steps, ${st.toolCalls} tool calls this turn).`,
        `Tools just called (step ${meta.step ?? st.steps}): ${tools}.`,
        fillerNote,
        ...ctxLines,
        escalation,
        'Write one concise notice urging it to immediately give the user a visible status update.',
      ].filter(Boolean).join('\n');
    }
    const fillerNote = st.lastFillerText
      ? `它刚才只敷衍了一句过渡话（“${st.lastFillerText}”）就继续调工具，没有任何实质进展汇报。`
      : '';
    const timeNote = elapsedSec >= 5 ? `（已持续沉默 ${elapsedSec} 秒）` : '';
    return [
      `现场：主模型已经连续 ${st.silentStreak} 步只调用工具、没对用户说实质进度${timeNote}（本轮共 ${st.steps} 步、${st.toolCalls} 次工具调用）。`,
      `它刚刚（第 ${meta.step ?? st.steps} 步）调用的工具：${tools}。`,
      fillerNote,
      ...ctxLines,
      escalation,
      '请以用户监工的身份，写一句催促它立刻在回复正文里向用户开口汇报的话。',
    ].filter(Boolean).join('\n');
  }

  if (lang === 'en') {
    return [
      isSubagent
        ? `Situation: the subagent is about to end this turn with zero wrap-up text (${st.steps} steps, ${st.toolCalls} tool calls this turn).`
        : `Situation: the main model is about to end this turn with zero user-visible text in its final message (${st.steps} steps, ${st.toolCalls} tool calls this turn).`,
      st.lastToolNames.length > 0 ? `Recent tools: ${tools}.` : '',
      ...ctxLines,
      escalation,
      isSubagent
        ? 'Write one concise notice telling the subagent to report findings, outcome, and blockers back to the parent agent.'
        : 'If not intercepted, the user will see nothing this turn. Write one concise notice telling it to summarize what was done and the outcome right now.',
    ].filter(Boolean).join('\n');
  }

  return [
    isSubagent
      ? `现场：子代理这一轮马上要结束了，但它最后一条回复里没有任何回报文字（本轮共 ${st.steps} 步、${st.toolCalls} 次工具调用）。`
      : `现场：主模型这一轮马上要结束了，但它最后一条回复里没有任何面向用户的文字（本轮共 ${st.steps} 步、${st.toolCalls} 次工具调用）。`,
    st.lastToolNames.length > 0 ? `它最近调用的工具：${tools}。` : '',
    ...ctxLines,
    escalation,
    isSubagent
      ? '请写一句纠偏指令，要求该子代理立刻把发现、结果与卡点回报给父 Agent。'
      : '如果不拦下来，用户这一轮将看不到任何文字。请以用户监工的身份，写一句催促它现在就用文字向用户汇报的话。',
  ].filter(Boolean).join('\n');
}

function buildLocalTierNudge(st, lang, maxChars) {
  const sep = lang === 'en' ? ', ' : '、';
  const tools = st.lastToolNames.length > 0 ? st.lastToolNames.join(sep) : '';
  const text = lang === 'en'
    ? (tools
        ? `You ran ${st.silentStreak} silent tool step(s) (${tools}) with no user update. Briefly report your current progress before continuing.`
        : `You ran ${st.silentStreak} silent tool step(s) with no user update. Briefly report your current progress before continuing.`)
    : (tools
        ? `已连续 ${st.silentStreak} 步只调用 ${tools} 未向用户说明进展，先用一两句中文简报当前进度与发现，再继续执行。`
        : `已连续 ${st.silentStreak} 步只调工具未向用户说明进展，先用一两句中文简报当前进度与发现，再继续执行。`);
  return sanitizeNudge(text, maxChars);
}

function resolveFallback(kind, cfg, lang, isSubagent) {
  if (kind === 'verify' || kind === 'goal') return '';
  if (kind === 'doom-loop') {
    if (isSubagent && lang === 'en') return EN_FALLBACKS.subagentLoop;
    if (isSubagent && cfg.fallbackDoomLoop === DEFAULTS.fallbackDoomLoop) {
      return '你已经连续多次重复失败的工具调用，请立即停止循环，把当前发现和阻塞汇报给父 Agent。';
    }
    if (lang === 'en' && cfg.fallbackDoomLoop === DEFAULTS.fallbackDoomLoop) {
      return EN_FALLBACKS.doomLoop;
    }
    return cfg.fallbackDoomLoop;
  }
  if (kind === 'step') {
    if (lang === 'en' && cfg.fallbackStep === DEFAULTS.fallbackStep) return EN_FALLBACKS.step;
    return cfg.fallbackStep;
  }
  if (isSubagent) {
    return lang === 'en'
      ? 'You are about to finish without reporting back. Summarize findings and blockers to the parent agent.'
      : '你这一轮还没回报父 Agent 就要结束了。立刻汇报做了什么、结果如何、还有什么卡住。';
  }
  if (lang === 'en' && cfg.fallbackTurn === DEFAULTS.fallbackTurn) return EN_FALLBACKS.turn;
  return cfg.fallbackTurn;
}

function buildSummary(kind, lang, isSubagent) {
  if (lang === 'en') {
    if (kind === 'doom-loop') return isSubagent ? 'Supervisor: broke subagent tool loop' : 'Supervisor: broke repeated failing tool loop';
    if (kind === 'verify') return 'Supervisor: flagged unresolved tool error before turn end';
    if (kind === 'goal') return 'Supervisor: flagged unmet goal or acceptance criteria';
    if (kind === 'turn') return isSubagent ? 'Supervisor: caught silent subagent wrap-up' : 'Supervisor: caught silent turn ending';
    if (kind === 'alert') return 'Supervisor: nudges failed; user attention needed';
    return 'Supervisor: nudged main model to share progress';
  }
  if (kind === 'doom-loop') return isSubagent ? '监工：打断子代理工具死循环' : '监工：打断重复失败的工具死循环';
  if (kind === 'verify') return '监工：拦截未解决报错的草率收尾';
  if (kind === 'goal') return '监工：拦截目标或验收项未完成的草率收尾';
  if (kind === 'turn') return isSubagent ? '监工：子代理想静默收尾，催它回报父 Agent' : '监工：主模型想静默收尾，催它开口汇报';
  if (kind === 'alert') return '监工：催促未奏效，需要用户介入';
  return '监工：催主模型开口汇报进展';
}

function buildLocalRuleNudge(kind, st, cfg, lang, isSubagent, meta) {
  if (kind === 'step') return buildLocalTierNudge(st, lang, cfg.maxNudgeChars);
  if (kind === 'verify' || kind === 'goal') return localVerifyDecision(kind, st, cfg, lang);
  if (kind === 'doom-loop') return resolveFallback('doom-loop', cfg, lang, isSubagent);
  if (kind === 'turn') {
    if (isSubagent) {
      return lang === 'en'
        ? 'You are about to finish without reporting back. Summarize findings and blockers to the parent agent.'
        : '你这一轮还没回报父 Agent 就要结束了。立刻汇报做了什么、结果如何、还有什么卡住。';
    }
    return resolveFallback('turn', cfg, lang, false);
  }
  return resolveFallback(kind, cfg, lang, isSubagent);
}

function isUnsupportedReasoningEffort(err) {
  if (!err || typeof err !== 'object') return false;
  return err.code === 'UNSUPPORTED_REASONING_EFFORT'
    || err.failure?.code === 'UNSUPPORTED_REASONING_EFFORT';
}

function waitForInflightWithSignal(inflight, signal) {
  if (!signal) return inflight;
  if (signal.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', onAbort);
      resolve(value);
    };
    const onAbort = () => done(false);
    signal.addEventListener('abort', onAbort, { once: true });
    inflight.then((did) => done(Boolean(did)), () => done(false));
  });
}

async function streamSupervisorOnce(ctx, cfg, systemPrompt, promptText, signal, includeReasoningEffort) {
  let text = '';
  let failed = false;
  let unsupportedReasoning = false;
  const options = {
    provider: cfg.provider,
    model: cfg.model,
    ...(includeReasoningEffort && cfg.reasoningEffort ? { reasoningEffort: cfg.reasoningEffort } : {}),
    system: systemPrompt,
    messages: [{ role: 'user', content: [{ type: 'text', text: promptText }] }],
    temperature: cfg.temperature,
    maxTokens: cfg.maxTokens,
    signal,
    purpose: 'whip-supervisor',
  };
  const stream = ctx.llm.stream(options);
  for await (const chunk of stream) {
    if (!chunk || typeof chunk !== 'object') continue;
    if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
      text += chunk.text;
    } else if (chunk.type === 'finish') {
      const kind = chunk.reason?.kind;
      if (kind === 'error' || kind === 'aborted') {
        failed = true;
        if (isUnsupportedReasoningEffort(chunk.reason?.failure)) {
          unsupportedReasoning = true;
        }
      }
    }
  }
  return { text: failed ? '' : text, failed, unsupportedReasoning };
}

async function callSupervisor(ctx, cfg, systemPrompt, promptText, signal, log) {
  const hasEffort = Boolean(cfg.reasoningEffort);
  try {
    const first = await streamSupervisorOnce(ctx, cfg, systemPrompt, promptText, signal, hasEffort);
    if (!first.unsupportedReasoning || !hasEffort || signal?.aborted) {
      return first.text;
    }
    log?.('info', 'supervisor model rejected reasoningEffort=' + JSON.stringify(cfg.reasoningEffort) + '; retrying once without reasoningEffort');
  } catch (error) {
    if (!hasEffort || signal?.aborted || !isUnsupportedReasoningEffort(error)) {
      throw error;
    }
    log?.('info', 'supervisor model threw UNSUPPORTED_REASONING_EFFORT for ' + JSON.stringify(cfg.reasoningEffort) + '; retrying once without reasoningEffort');
  }
  const retry = await streamSupervisorOnce(ctx, cfg, systemPrompt, promptText, signal, false);
  return retry.text;
}

export function apply(ctx, config) {
  const readConfig = () => normalizeConfig(config);

  const states = new Map();
  const pendingGoals = new Map();
  const pluginAbort = new AbortController();
  let injectedUserQuestions = null;

  // In Cordis 4.x / real DSH hosts, optional services must be acquired via
  // ctx.inject rather than direct property access or ctx.get alone.
  if (typeof ctx.inject === 'function') {
    try {
      ctx.inject(['userQuestions'], (subCtx) => {
        injectedUserQuestions = subCtx?.userQuestions ?? null;
        if (typeof subCtx.effect === 'function') {
          subCtx.effect(() => () => {
            if (injectedUserQuestions === subCtx?.userQuestions) injectedUserQuestions = null;
          });
        }
      });
    } catch {
      /* host without optional inject support */
    }
  }
  const getUserQuestions = () => injectedUserQuestions ?? readOptionalService(ctx, 'userQuestions');

  function setFreshState(id, turn, reason, isSubagent = false) {
    const prev = states.get(id);
    if (prev) {
      prev.turn = null;
      abortState(prev, reason);
    }
    const next = freshState(turn, isSubagent);
    if (prev) copySessionScope(prev, next);
    const pending = pendingGoals.get(id);
    if (pending) {
      pendingGoals.delete(id);
      next.userGoal = pending.goal;
      next.detectedLang = pending.lang;
      next.acceptanceItems = extractAcceptanceCriteria(pending.raw ?? pending.goal, readConfig().acceptanceCriteria);
    } else if (prev?.userGoal) {
      next.userGoal = prev.userGoal;
      next.detectedLang = prev.detectedLang;
    }
    if (!next.acceptanceItems.length) {
      next.acceptanceItems = extractAcceptanceCriteria(next.userGoal, readConfig().acceptanceCriteria);
    }
    states.set(id, next);
    return next;
  }

  ctx.effect(() => () => {
    const reason = new Error('whip-supervisor: plugin disposed');
    pluginAbort.abort(reason);
    injectedUserQuestions = null;
    for (const st of states.values()) {
      st.turn = null;
      abortState(st, reason);
    }
    states.clear();
    pendingGoals.clear();
  }, 'dsh-whip-supervisor: lifecycle');

  const log = (level, message, error) => {
    try {
      const fn = ctx.logger?.[level];
      if (typeof fn !== 'function') return;
      if (error !== undefined) fn.call(ctx.logger, 'dsh-whip-supervisor: ' + message, error);
      else fn.call(ctx.logger, 'dsh-whip-supervisor: ' + message);
    } catch {
      /* logger is best-effort */
    }
  };

  function emitAlertEvent(payload) {
    try {
      if (typeof ctx.emit === 'function') ctx.emit('whip-supervisor/alert', payload);
    } catch (error) {
      log('warn', 'failed to emit whip-supervisor/alert', error);
    }
  }

  function deliverUserNotice(agent, st, text, lang, kind) {
    if (!agent || typeof text !== 'string' || !text.trim()) return false;
    const summary = buildSummary(kind, lang, Boolean(st?.isSubagent)).slice(0, 120);
    const message = {
      id: randomUUID(),
      role: 'user',
      content: [{ type: 'text', text: text.trim() }],
      source: { kind: 'whip-supervisor', form: 'notice', summary },
    };
    try {
      // Note: in DSH runtime, agent.inject() queues model-facing context for the
      // next pre-step without waking an idle driver; real-time alerting relies
      // on whip-supervisor/alert and logger.warn emitted by alertUser().
      if (typeof agent.inject === 'function') {
        agent.inject(message);
        return true;
      }
      if (typeof agent.steer === 'function' && agent.status === 'running') {
        agent.steer(message);
        return true;
      }
    } catch (error) {
      log('warn', 'failed to deliver user notice', error);
    }
    return false;
  }

  function alertUser(agent, st, reason, detail) {
    const cfg = readConfig();
    if (!cfg.enabled || !cfg.alertUserOnGiveUp) return false;
    if (!st || st.turn === null) return false;
    if (st.alertedReasons.has(reason)) return false;
    st.alertedReasons.add(reason);
    const lang = detectLanguage(st.userGoal || st.goalObjective, cfg.language);
    const text = lang === 'en'
      ? (reason === 'doom-loop'
          ? 'Supervisor stopped intervening: the tool loop continued after repeated break attempts. Please review the blocker and decide how to proceed.'
          : 'Supervisor stopped intervening: repeated nudges did not restore progress. Please review the session and decide how to proceed.')
      : (reason === 'doom-loop'
          ? '监工已停止继续打断：死循环在多次纠偏后仍未解除。请查看当前卡点并决定下一步。'
          : '监工已停止继续催促：连续提醒仍未恢复进展。请查看当前会话并决定下一步。');
    const delivered = deliverUserNotice(agent, st, sanitizeNudge(detail ? text + ' ' + detail : text, Math.max(cfg.maxNudgeChars, 160)), lang, 'alert');
    st.stats.alerts += 1;
    emitAlertEvent({
      sessionId: agent?.session?.id ?? '',
      turn: st.turn,
      reason,
      detail: detail || '',
      lang,
    });
    log('warn', 'user alert (' + reason + ') session=' + (agent?.session?.id ?? '-') + ' turn=' + st.turn + (delivered ? '' : ' (notice delivery skipped)'));
    return true;
  }

  async function askUserAboutLoop(agent, st, meta, signal) {
    const cfg = readConfig();
    if (cfg.loopEscalation !== 'ask-user' || st.isSubagent) return false;
    const questions = getUserQuestions();
    if (!questions || typeof questions.ask !== 'function') return false;
    const sessionId = agent?.session?.id;
    const expectedTurn = st.turn;
    const expectedEpoch = st.epoch;
    const isCancelled = () => {
      const liveCfg = readConfig();
      return !liveCfg.enabled
        || liveCfg.loopEscalation !== 'ask-user'
        || expectedTurn === null
        || states.get(sessionId) !== st
        || st.turn !== expectedTurn
        || st.epoch !== expectedEpoch
        || st.turnAbort.signal.aborted
        || Boolean(signal?.aborted)
        || pluginAbort.signal.aborted;
    };
    if (isCancelled() || agent.status !== 'running') return true;
    const lang = detectLanguage(st.userGoal || st.goalObjective, cfg.language);
    const prompt = lang === 'en'
      ? 'The supervisor detected a tool loop. How should the agent proceed?'
      : '监工检测到工具死循环。接下来希望怎么处理？';
    const combined = combineSignals([st.turnAbort.signal, signal, pluginAbort.signal], 0);
    try {
      const result = await questions.ask({
        agent,
        signal: combined.signal,
        questions: [{
          id: 'whip-loop',
          header: lang === 'en' ? 'Loop detected' : '检测到死循环',
          question: prompt,
          options: lang === 'en'
            ? [
                { label: 'Break the loop and pivot', description: 'Steer the agent to stop retrying and change strategy.' },
                { label: 'Pause and wait for me', description: 'Ask the agent to stop and wait for further instructions.' },
                { label: 'Let it continue', description: 'Do not intervene this time.' },
              ]
            : [
                { label: '打断并换方案', description: '要求主模型停止原地重试并更换思路。' },
                { label: '暂停并等我指示', description: '要求主模型先停下来等待进一步说明。' },
                { label: '这次先不干预', description: '本轮不再打断。' },
              ],
        }],
      });
      if (isCancelled() || agent.status !== 'running') return true;
      const answer = result?.answers?.[0];
      const selected = Array.isArray(answer?.selected) ? answer.selected[0] : '';
      const custom = typeof answer?.custom === 'string' ? answer.custom.trim() : '';
      st.askedLoop = true;
      if (custom) {
        const steerText = lang === 'en'
          ? `User instruction for this loop: ${custom}`
          : `用户对当前死循环的指示：${custom}`;
        agent.steer({
          id: randomUUID(),
          role: 'user',
          content: [{ type: 'text', text: steerText }],
          source: { kind: 'whip-supervisor', form: 'notice', summary: buildSummary('doom-loop', lang, false).slice(0, 120) },
        });
        st.sameToolStreak = 0;
        st.errorStreak = 0;
        return true;
      }
      if (!selected || /continue|不干预/i.test(selected)) return true;
      const steerText = /pause|暂停|等我/i.test(selected)
        ? (lang === 'en'
            ? 'The user asked you to pause. Stop the current loop, summarize the blocker, and wait for further instructions.'
            : '用户要求你先暂停。立刻停止当前死循环，向用户说明卡点，并等待进一步指示。')
        : (lang === 'en'
            ? 'The user asked you to break this loop. Stop repeating the failing action, explain the blocker, and pivot.'
            : '用户要求你打断这次死循环。立刻停止重复失败操作，向用户说明卡点并更换方案。');
      agent.steer({
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text: steerText }],
        source: { kind: 'whip-supervisor', form: 'notice', summary: buildSummary('doom-loop', lang, false).slice(0, 120) },
      });
      st.whacks += 1;
      st.stats.whips += 1;
      st.stats.doomLoops += 1;
      st.sameToolStreak = 0;
      st.errorStreak = 0;
      return true;
    } catch (error) {
      if (isCancelled()) return true;
      log('warn', 'userQuestions.ask failed; falling back to steer', error);
      return false;
    } finally {
      combined.dispose();
    }
  }

  async function runWhip(agent, st, kind, meta, extraSignal, callAbort) {
    const sessionId = agent.session.id;
    const expectedTurn = st.turn;
    const expectedEpoch = st.epoch;
    const isSubagent = st.isSubagent;
    const isCancelled = () => {
      const liveCfg = readConfig();
      return !liveCfg.enabled
        || (isSubagent && !liveCfg.watchSubagents)
        || expectedTurn === null
        || states.get(sessionId) !== st
        || st.turn !== expectedTurn
        || ((kind === 'step' || kind === 'doom-loop') && st.epoch !== expectedEpoch)
        || st.turnAbort.signal.aborted
        || Boolean(callAbort?.signal.aborted)
        || Boolean(extraSignal?.aborted)
        || pluginAbort.signal.aborted;
    };

    try {
      const cfg = readConfig();
      if (!cfg.enabled) return false;
      if (st.whacks >= cfg.maxWhacksPerTurn) return false;
      if (kind !== 'verify' && (st.consecutiveWhacks >= cfg.maxConsecutiveWhacks || (kind === 'goal' && st.stats.goalCaught >= cfg.maxConsecutiveWhacks))) {
        if (kind === 'goal') alertUser(agent, st, 'consecutive');
        return false;
      }
      if (isCancelled()) return false;
      if (agent.status !== 'running') return false;

      const lang = detectLanguage(st.userGoal || st.goalObjective, cfg.language);
      let text = '';
      let usedLocalTier = false;

      if (cfg.localRuleMode || (kind === 'step' && cfg.tieredEscalation && st.consecutiveWhacks === 0)) {
        text = cfg.localRuleMode
          ? sanitizeNudge(buildLocalRuleNudge(kind, st, cfg, lang, isSubagent, meta), Math.max(cfg.maxNudgeChars, 160))
          : buildLocalTierNudge(st, lang, cfg.maxNudgeChars);
        usedLocalTier = true;
      } else {
        const combined = combineSignals(
          [st.turnAbort.signal, callAbort?.signal, extraSignal, pluginAbort.signal],
          cfg.timeoutMs,
        );
        try {
          const systemPrompt = buildSystemPrompt(cfg, lang, kind, isSubagent);
          const prompt = buildPrompt(kind, meta, st, cfg, lang, isSubagent);
          const raw = await callSupervisor(ctx, cfg, systemPrompt, prompt, combined.signal, log);
          text = sanitizeNudge(raw, cfg.maxNudgeChars);
          if (!text) {
            log('info', 'supervisor returned no usable text (' + kind + '); ' + (combined.didTimeout() ? 'timed out' : 'empty/error'));
          }
        } catch (error) {
          if (isCancelled()) {
            log('info', 'supervisor call aborted with turn/plugin (' + kind + ')');
            return false;
          }
          log('warn', 'supervisor call failed (' + kind + '); ' + (kind === 'verify' ? 'failing open' : 'using fallback'), error);
        } finally {
          combined.dispose();
        }
      }

      if (isCancelled()) return false;

      if (kind === 'verify' || kind === 'goal') {
        if (!text || /^PASS(?:\b|[\s.!。！]|$)/i.test(text)) {
          if (kind === 'verify') st.stats.verifyPassed += 1;
          else {
            st.stats.goalPassed += 1;
            if (meta.goalKey) st.goalCheckKey = meta.goalKey;
          }
          log('info', kind + ' gate passed session=' + sessionId + ' turn=' + st.turn);
          return false;
        }
      }

      const latestCfg = readConfig();
      const latestLang = detectLanguage(st.userGoal, latestCfg.language);
      if (!text) {
        text = resolveFallback(kind, latestCfg, latestLang, isSubagent);
        if (!text) return false;
      }
      if (isCancelled()) return false;
      if (agent.status !== 'running') return false;
      if (st.whacks >= latestCfg.maxWhacksPerTurn) return false;
      if (kind !== 'verify' && st.consecutiveWhacks >= latestCfg.maxConsecutiveWhacks) return false;

      const summary = buildSummary(kind, latestLang, isSubagent);
      const message = {
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text }],
        source: { kind: 'whip-supervisor', form: 'notice', summary: summary.slice(0, 120) },
      };
      agent.steer(message);
      st.whacks += 1;
      st.consecutiveWhacks += 1;
      st.lastWhackAt = Date.now();
      st.lastNudge = sanitizePromptSnippet(text, latestCfg.maxNudgeChars);
      st.stats.whips += 1;
      if (usedLocalTier) st.stats.localTierWhacks += 1;
      if (kind === 'doom-loop') {
        st.stats.doomLoops += 1;
        st.sameToolStreak = 0;
        st.errorStreak = 0;
      }
      if (kind === 'verify') {
        st.stats.verifyCaught += 1;
        st.lastToolFailed = false;
      }
      if (kind === 'goal') {
        st.stats.goalCaught += 1;
        if (meta.goalKey) st.goalCheckKey = meta.goalKey;
      }
      st.pendingCompliance = { kind, prevSig: st.lastCallSig };
      log(
        'info',
        'whipped (' + kind + (usedLocalTier ? ':local' : '') + ') session=' + sessionId
        + ' turn=' + st.turn
        + ' step=' + (meta.step ?? '-')
        + ' lang=' + latestLang
        + ' whacks=' + st.whacks + '/' + latestCfg.maxWhacksPerTurn
        + ' consecutive=' + st.consecutiveWhacks + '/' + latestCfg.maxConsecutiveWhacks
        + ' text=' + JSON.stringify(text.slice(0, 80)),
      );
      return true;
    } catch (error) {
      log('warn', 'whip failed', error);
      return false;
    }
  }

  function launchAsyncWhip(session, st, kind, meta) {
    const agent = ctx.agents.get(session.id);
    if (!agent || agent.status !== 'running') return;
    const callAbort = new AbortController();
    st.inflightAbort = callAbort;
    const task = runWhip(agent, st, kind, meta, undefined, callAbort);
    st.inflight = task;
    const cleanup = () => {
      if (st.inflight === task) st.inflight = null;
      if (st.inflightAbort === callAbort) st.inflightAbort = null;
    };
    task.then(cleanup, cleanup);
  }

  function maybeWhipStep(session, st, step) {
    const cfg = readConfig();
    if (!cfg.enabled) return;
    if (st.isSubagent) return;
    if (!cfg.whipOnToolOnlyStep) return;
    if (st.inflight) return;
    if (st.activePauses.size > 0) return;
    if (st.whacks >= cfg.maxWhacksPerTurn) return;
    if (st.consecutiveWhacks >= cfg.maxConsecutiveWhacks) {
      const agent = ctx.agents.get(session.id);
      alertUser(agent, st, 'consecutive');
      return;
    }
    const hitSteps = st.silentStreak >= cfg.silentStepsBeforeWhip;
    const hitTime = cfg.silentMsBeforeWhip > 0
      && st.silentStreak >= 1
      && effectiveSilentMs(st) >= cfg.silentMsBeforeWhip;
    if (!hitSteps && !hitTime) return;
    const now = Date.now();
    if (st.lastWhackAt > 0 && now - st.lastWhackAt < cfg.cooldownMs) return;
    launchAsyncWhip(session, st, 'step', { step });
  }

  function maybeWhipDoomLoop(session, st, step, loopReason, loopSignature) {
    const cfg = readConfig();
    if (!cfg.enabled) return;
    if (cfg.doomLoopThreshold <= 0) return;
    if (st.inflight) return;
    if (st.whacks >= cfg.maxWhacksPerTurn) return;
    if (st.stats.doomLoops >= cfg.maxConsecutiveWhacks || st.consecutiveWhacks >= cfg.maxConsecutiveWhacks) {
      const agent = ctx.agents.get(session.id);
      alertUser(agent, st, 'doom-loop', loopSignature || loopReason);
      return;
    }
    const now = Date.now();
    if (st.lastWhackAt > 0 && now - st.lastWhackAt < cfg.cooldownMs) return;
    if (cfg.loopEscalation === 'ask-user' && !st.isSubagent && !st.askedLoop) {
      const agent = ctx.agents.get(session.id);
      if (agent && agent.status === 'running' && !st.inflight) {
        const callAbort = new AbortController();
        st.inflightAbort = callAbort;
        const task = (async () => {
          const asked = await askUserAboutLoop(agent, st, { step, loopReason, loopSignature }, callAbort.signal);
          if (asked) return true;
          return runWhip(agent, st, 'doom-loop', { step, loopReason, loopSignature }, undefined, callAbort);
        })();
        st.inflight = task;
        const cleanup = () => {
          if (st.inflight === task) st.inflight = null;
          if (st.inflightAbort === callAbort) st.inflightAbort = null;
        };
        task.then(cleanup, cleanup);
        return;
      }
    }
    launchAsyncWhip(session, st, 'doom-loop', { step, loopReason, loopSignature });
  }

  function extractSessionId(payload) {
    const id = payload?.agent?.session?.id ?? payload?.session?.id ?? payload?.sessionId;
    return typeof id === 'string' && id ? id : '';
  }

  function handleToolOutcome(session, st, cfg, isSubagent, outcome) {
    const { callId, toolName, isError, errText, step, fromPtc } = outcome;
    const pending = callId ? st.pendingCalls.get(callId) : null;
    const resolvedName = sanitizeToolName(pending?.name ?? toolName ?? '')
      || st.lastToolNames[st.lastToolNames.length - 1]
      || '';
    if (pending?.action) pending.action.status = isError ? 'error' : 'ok';
    if (fromPtc) st.sawPtcDispatchInStep = true;

    const isCleanOuterPtcWrapper = !fromPtc && !isError && resolvedName === 'run_code' && st.sawPtcDispatchInStep;
    if (isCleanOuterPtcWrapper) {
      st.sawPtcDispatchInStep = false;
    } else if (isError) {
      st.errorStreak += 1;
      st.lastToolFailed = true;
      st.lastFailedTool = resolvedName;
      st.lastErrorExcerpt = sanitizePromptSnippet(redactSecrets(errText), MAX_ERROR_CHARS);
      if (cfg.doomLoopThreshold > 0 && st.errorStreak >= cfg.doomLoopThreshold) {
        maybeWhipDoomLoop(session, st, step, 'errors', resolvedName);
        return;
      }
    } else {
      st.errorStreak = 0;
      st.lastToolFailed = false;
      st.lastFailedTool = '';
      st.lastErrorExcerpt = '';
      if (WAIT_POLL_TOOLS.has(resolvedName)) {
        st.lastCallSig = '';
        st.sameToolStreak = 0;
      }
    }

    if (!isSubagent && cfg.silentMsBeforeWhip > 0 && st.sawAssistant && !st.lastAssistantHadText && st.silentStreak >= 1) {
      if (effectiveSilentMs(st) >= cfg.silentMsBeforeWhip) {
        maybeWhipStep(session, st, step);
      }
    }
  }

  ctx.on('agent/paused', (payload) => {
    try {
      const id = extractSessionId(payload);
      if (!id) return;
      const st = states.get(id);
      if (!st || st.turn === null) return;
      const pauseKey = payload?.id !== undefined && payload?.id !== null ? String(payload.id) : '__anon__';
      if (st.activePauses.size === 0) {
        st.pausedSince = Date.now();
      }
      st.activePauses.add(pauseKey);
    } catch (error) {
      log('warn', 'agent/paused handler failed', error);
    }
  });

  ctx.on('agent/resumed', (payload) => {
    try {
      const id = extractSessionId(payload);
      if (!id) return;
      const st = states.get(id);
      if (!st || st.turn === null) return;
      const pauseKey = payload?.id !== undefined && payload?.id !== null ? String(payload.id) : '__anon__';
      if (st.activePauses.delete(pauseKey) && st.activePauses.size === 0 && st.pausedSince > 0) {
        const pausedMs = Math.max(0, Date.now() - st.pausedSince);
        st.lastVisibleAt += pausedMs;
        st.pausedSince = 0;
      }
    } catch (error) {
      log('warn', 'agent/resumed handler failed', error);
    }
  });

  ctx.on('agent/disposed', (payload) => {
    try {
      const id = extractSessionId(payload);
      if (!id) return;
      pendingGoals.delete(id);
      const st = states.get(id);
      if (st) {
        st.turn = null;
        abortState(st, new Error('whip-supervisor: agent disposed'));
        states.delete(id);
      }
    } catch (error) {
      log('warn', 'agent/disposed handler failed', error);
    }
  });

  ctx.on('session/event', (session, event) => {
    try {
      if (!event || typeof event.type !== 'string') return;
      if (isSideSession(session)) return;
      const cfg = readConfig();
      const isSubagent = isSubagentSession(session);
      const id = session.id;
      if (isSubagent && !cfg.watchSubagents) {
        const st = states.get(id);
        if (st) abortControllerSafe(st.inflightAbort, new Error('whip-supervisor: subagent watch disabled'));
        return;
      }

      if (event.type === 'turn/end') {
        const st = states.get(id);
        if (st) {
          if (st.stats.whips > 0) {
            const pct = Math.round((st.stats.complied / st.stats.whips) * 100);
            log(
              'info',
              'turn summary session=' + id
              + ' turn=' + st.turn
              + ' whacks=' + st.stats.whips
              + ' complied=' + st.stats.complied + ' (' + pct + '%)'
              + ' localTier=' + st.stats.localTierWhacks
              + ' doomLoops=' + st.stats.doomLoops
              + ' verifyCaught=' + st.stats.verifyCaught,
            );
          }
          st.turn = null;
          abortState(st, new Error('whip-supervisor: turn ended'));
        }
        return;
      }

      if (!cfg.enabled) {
        const st = states.get(id);
        if (st) abortControllerSafe(st.inflightAbort, new Error('whip-supervisor: disabled'));
        return;
      }

      if (event.type === 'turn/start') {
        setFreshState(id, event.data?.turn ?? 0, new Error('whip-supervisor: superseded by new turn'), isSubagent);
        return;
      }

      if (event.type === 'goal/change') {
        const st = states.get(id) ?? setFreshState(id, 0, new Error('whip-supervisor: goal snapshot'), isSubagent);
        const data = event.data ?? {};
        if (data.operation === 'clear') {
          st.goalObjective = '';
          st.goalPhase = '';
        } else if (data.goal && typeof data.goal === 'object') {
          st.goalObjective = sanitizePromptSnippet(data.goal.objective ?? '', MAX_GOAL_CHARS);
          st.goalPhase = typeof data.goal.phase === 'string' ? data.goal.phase : st.goalPhase;
        }
        return;
      }

      if (event.type === 'todo/write') {
        const st = states.get(id) ?? setFreshState(id, 0, new Error('whip-supervisor: todo snapshot'), isSubagent);
        st.todos = Array.isArray(event.data?.todos) ? event.data.todos.map((item) => ({ ...item })) : [];
        return;
      }

      if (event.type === 'team/task') {
        const st = states.get(id) ?? setFreshState(id, 0, new Error('whip-supervisor: team snapshot'), isSubagent);
        const task = event.data?.task;
        if (task && task.id) st.teamTasks.set(String(task.id), { ...task });
        return;
      }

      if (event.type === 'job/registered') {
        const st = states.get(id) ?? setFreshState(id, 0, new Error('whip-supervisor: job snapshot'), isSubagent);
        const jobId = event.data?.jobId ?? event.data?.id;
        if (jobId) st.openJobs.set(String(jobId), { ...(event.data ?? {}) });
        return;
      }

      if (event.type === 'job/settled') {
        const st = states.get(id);
        const jobId = event.data?.jobId ?? event.data?.id;
        if (st && jobId) st.openJobs.delete(String(jobId));
        return;
      }

      if (event.type === 'user/message') {
        const source = event.data?.source ?? event.data?.message?.source;
        if (source?.kind !== 'user') return;
        const rawText = extractTextContent(event.data?.content ?? event.data?.message?.content);
        const goalSnippet = sanitizePromptSnippet(rawText, MAX_GOAL_CHARS);
        const st = states.get(id);
        if (!st || st.turn === null) {
          if (goalSnippet) {
            pendingGoals.set(id, { goal: goalSnippet, raw: rawText, lang: detectLanguage(goalSnippet, cfg.language) });
          }
          return;
        }
        if (goalSnippet) {
          st.userGoal = goalSnippet;
          st.detectedLang = detectLanguage(goalSnippet, cfg.language);
          st.acceptanceItems = extractAcceptanceCriteria(rawText, cfg.acceptanceCriteria);
        }
        if (!st.sawAssistant) return;
        abortControllerSafe(st.inflightAbort, new Error('whip-supervisor: superseded by user steer'));
        st.epoch += 1;
        st.lastVisibleAt = Date.now();
        st.activePauses.clear();
        st.pausedSince = 0;
        st.sawAssistant = false;
        st.lastAssistantHadText = false;
        st.lastAssistantText = '';
        st.lastFillerText = '';
        st.silentStreak = 0;
        st.steps = 0;
        st.toolCalls = 0;
        st.lastToolNames = [];
        st.stepPtcTools = [];
        st.sawPtcDispatchInStep = false;
        st.recentActions = [];
        st.pendingCalls.clear();
        st.lastCallSig = '';
        st.sameToolStreak = 0;
        st.errorStreak = 0;
        st.lastToolFailed = false;
        st.lastFailedTool = '';
        st.lastErrorExcerpt = '';
        st.lastNudge = '';
        st.whacks = 0;
        st.consecutiveWhacks = 0;
        st.lastWhackAt = 0;
        st.goalCheckKey = '';
        st.askedLoop = false;
        st.alertedReasons.clear();
        st.pendingCompliance = null;
        log('info', 'mid-turn user steer detected; reset whip quota session=' + id + ' turn=' + st.turn);
        return;
      }

      if (event.type === 'tool/ptc-dispatch-start' || event.type === 'tool/code-dispatch-start') {
        const st = states.get(id);
        if (!st || st.turn === null) return;
        const subName = sanitizeToolName(event.data?.name);
        if (!subName) return;
        st.sawPtcDispatchInStep = true;
        if (!st.stepPtcTools.includes(subName)) {
          st.stepPtcTools.push(subName);
          if (st.stepPtcTools.length > 6) st.stepPtcTools = st.stepPtcTools.slice(-6);
        }
        st.lastToolNames = [...st.stepPtcTools];
        st.recentActions = st.recentActions.filter((a) => a.name !== 'run_code');
        const target = extractToolTarget(event.data?.arguments);
        const callId = event.data?.subCallId ?? event.data?.callId;
        const sig = computeToolSignature(subName, event.data?.arguments);
        const action = { callId, name: subName, target, status: 'pending' };
        recordAction(st, action);
        if (callId) rememberPendingCall(st, String(callId), { name: subName, target, sig, action });
        if (sig && isRepeatTrackedTool(subName)) {
          if (sig === st.lastCallSig) st.sameToolStreak += 1;
          else {
            st.lastCallSig = sig;
            st.sameToolStreak = 1;
          }
          if (cfg.doomLoopThreshold > 0 && st.sameToolStreak >= cfg.doomLoopThreshold) {
            maybeWhipDoomLoop(session, st, event.data?.step ?? st.steps, 'repeat', sig);
          }
        }
        return;
      }

      if (event.type === 'tool/ptc-dispatch') {
        const st = states.get(id);
        if (!st || st.turn === null) return;
        const data = event.data ?? {};
        const callId = String(data.subCallId ?? data.callId ?? '');
        const isError = Boolean(data.isError);
        const errText = extractTextContent(data.content ?? '')
          || (typeof data.error === 'string' ? data.error : (data.error?.reason ?? data.error?.message ?? data.error?.name ?? ''));
        handleToolOutcome(session, st, cfg, isSubagent, {
          callId,
          toolName: data.name ?? '',
          isError,
          errText,
          step: data.step ?? st.steps,
          fromPtc: true,
        });
        return;
      }

      if (event.type === 'tool/call') {
        const st = states.get(id);
        if (!st || st.turn === null) return;
        const toolName = sanitizeToolName(event.data?.name);
        const callId = event.data?.callId ?? event.data?.id;
        if (!toolName || !callId) return;
        const existing = st.pendingCalls.get(String(callId));
        if (!existing) {
          const target = extractToolTarget(event.data?.arguments);
          const sig = computeToolSignature(toolName, event.data?.arguments);
          const action = { callId: String(callId), name: toolName, target, status: 'pending' };
          rememberPendingCall(st, String(callId), { name: toolName, target, sig, action });
        }
        return;
      }

      if (event.type === 'tool/result') {
        const st = states.get(id);
        if (!st || st.turn === null) return;
        const data = event.data ?? {};
        const message = data.message ?? {};
        const callId = String(message.source?.callId ?? message.toolCallId ?? data.callId ?? '');
        const exitCode = typeof message.exitCode === 'number' ? message.exitCode : (typeof data.exitCode === 'number' ? data.exitCode : 0);
        const isError = Boolean(message.isError ?? data.isError) || exitCode !== 0;
        const errText = extractTextContent(message.content ?? data.content ?? '')
          || (typeof data.error === 'string' ? data.error : (data.error?.reason ?? data.error?.message ?? data.error?.name ?? ''));
        handleToolOutcome(session, st, cfg, isSubagent, {
          callId,
          toolName: data.name ?? message.name ?? '',
          isError,
          errText,
          step: data.step ?? st.steps,
          fromPtc: false,
        });
        return;
      }

      if (event.type !== 'assistant/message') return;
      const data = event.data ?? {};
      if (data.interrupted === true) return;
      const turn = data.turn ?? 0;
      let st = states.get(id);
      if (!st || st.turn !== turn) {
        st = setFreshState(id, turn, new Error('whip-supervisor: superseded by new turn'), isSubagent);
      }
      st.sawPtcDispatchInStep = false;

      const blocks = Array.isArray(data.message?.content) ? data.message.content : [];
      const visibleText = extractTextContent(blocks);
      const toolBlocks = blocks.filter((b) => b && b.type === 'tool-call');
      const toolNames = toolBlocks.map((b) => sanitizeToolName(b.name)).filter(Boolean);
      const hasRawText = visibleText.length > 0;
      const treatedAsFiller = hasRawText && cfg.ignoreFillerText && toolNames.length > 0 && isHollowFiller(visibleText);
      const hasSubstantiveText = hasRawText && !treatedAsFiller;

      st.sawAssistant = true;
      st.steps += 1;
      st.lastAssistantHadText = hasSubstantiveText;
      if (hasRawText) {
        st.lastAssistantText = sanitizePromptSnippet(visibleText, MAX_REPLY_SNIPPET_CHARS);
      }
      st.toolCalls += toolNames.length;

      let latestLoopSig = '';
      for (const tb of toolBlocks) {
        const tName = sanitizeToolName(tb.name);
        if (!tName) continue;
        const callId = tb.id ?? tb.callId;
        const target = extractToolTarget(tb.arguments);
        const sig = computeToolSignature(tName, tb.arguments);
        const isPtcWrapper = tName === 'run_code' && st.stepPtcTools.length > 0;
        const action = isPtcWrapper ? null : { callId: callId ? String(callId) : '', name: tName, target, status: 'pending' };
        if (action) recordAction(st, action);
        if (callId) rememberPendingCall(st, String(callId), { name: tName, target, sig, action });
        if (!isPtcWrapper && sig && isRepeatTrackedTool(tName)) {
          if (sig === st.lastCallSig) st.sameToolStreak += 1;
          else {
            st.lastCallSig = sig;
            st.sameToolStreak = 1;
          }
          latestLoopSig = sig;
        }
      }

      const isOnlyRunCode = toolNames.length > 0 && toolNames.every((n) => n === 'run_code');
      if (isOnlyRunCode && st.stepPtcTools.length > 0) {
        st.lastToolNames = [...st.stepPtcTools].slice(-6);
      } else if (toolNames.length > 0) {
        st.lastToolNames = [...new Set(toolNames)].slice(0, 6);
      }
      st.stepPtcTools = [];

      if (st.pendingCompliance) {
        const complied = st.pendingCompliance.kind === 'doom-loop'
          ? (hasSubstantiveText || (latestLoopSig && latestLoopSig !== st.pendingCompliance.prevSig))
          : hasSubstantiveText;
        if (complied) st.stats.complied += 1;
        st.pendingCompliance = null;
      }

      if (latestLoopSig && cfg.doomLoopThreshold > 0 && st.sameToolStreak >= cfg.doomLoopThreshold) {
        if (hasSubstantiveText) {
          st.silentStreak = 0;
          st.lastFillerText = '';
          st.lastVisibleAt = Date.now();
          if (st.pausedSince > 0) st.pausedSince = st.lastVisibleAt;
        } else if (!isSubagent && toolNames.length > 0) {
          st.silentStreak += 1;
          st.lastFillerText = treatedAsFiller ? sanitizePromptSnippet(visibleText, MAX_FILLER_CHARS) : '';
        }
        maybeWhipDoomLoop(session, st, data.step, 'repeat', latestLoopSig);
        return;
      }

      if (isSubagent) return;

      if (hasSubstantiveText) {
        st.silentStreak = 0;
        st.consecutiveWhacks = 0;
        st.lastFillerText = '';
        st.lastVisibleAt = Date.now();
        if (st.pausedSince > 0) st.pausedSince = st.lastVisibleAt;
        st.epoch += 1;
        abortControllerSafe(st.inflightAbort, new Error('whip-supervisor: main model emitted visible text'));
        return;
      }

      if (toolNames.length > 0) {
        st.silentStreak += 1;
        st.lastFillerText = treatedAsFiller ? sanitizePromptSnippet(visibleText, MAX_FILLER_CHARS) : '';
        maybeWhipStep(session, st, data.step);
      }
    } catch (error) {
      log('warn', 'session/event handler failed', error);
    }
  });

  ctx.on('agent/turn-stopping', async ({ agent, turn, signal }) => {
    try {
      if (!agent || !agent.session) return;
      if (isSideSession(agent.session)) return;
      const watchingSubagent = isSubagentSession(agent.session);
      if (watchingSubagent && !readConfig().watchSubagents) return;
      const id = agent.session.id;
      let st = states.get(id);
      if (!readConfig().enabled) {
        if (st) abortControllerSafe(st.inflightAbort, new Error('whip-supervisor: disabled'));
        return;
      }
      if (!st || st.turn !== turn) {
        st = setFreshState(id, turn, new Error('whip-supervisor: superseded by turn-stopping'), watchingSubagent);
      }
      const cancelForStopping = () => {
        const reason = signal?.reason ?? new Error('whip-supervisor: turn-stopping signal aborted');
        abortState(st, reason);
      };
      if (signal?.aborted) {
        cancelForStopping();
        return;
      }
      if (st.inflight) {
        if (signal) signal.addEventListener('abort', cancelForStopping, { once: true });
        let did = false;
        try {
          did = await waitForInflightWithSignal(st.inflight, signal);
        } finally {
          if (signal) signal.removeEventListener('abort', cancelForStopping);
        }
        if (signal?.aborted || st.turnAbort.signal.aborted) {
          cancelForStopping();
          return;
        }
        if (did) return;
      }
      const liveCfg = readConfig();
      if (!liveCfg.enabled) return;
      if (states.get(id) !== st || st.turn !== turn) return;
      if (!st.sawAssistant) return;
      if (st.whacks >= liveCfg.maxWhacksPerTurn) {
        if (!st.lastAssistantHadText) alertUser(agent, st, 'consecutive');
        return;
      }
      if (signal?.aborted || st.turnAbort.signal.aborted) return;

      if (!st.lastAssistantHadText) {
        if (st.consecutiveWhacks >= liveCfg.maxConsecutiveWhacks) {
          alertUser(agent, st, 'consecutive');
          return;
        }
        await runWhip(agent, st, 'turn', { step: st.steps }, signal, undefined);
        return;
      }

      if (watchingSubagent) {
        if (liveCfg.verifyOnToolError && st.lastToolFailed) {
          await runWhip(agent, st, 'verify', { step: st.steps }, signal, undefined);
        }
        return;
      }

      if (liveCfg.verifyOnToolError && st.lastToolFailed) {
        const caught = await runWhip(agent, st, 'verify', { step: st.steps }, signal, undefined);
        if (caught) return;
      }

      if (!watchingSubagent && shouldVerifyGoalWrapup(st, liveCfg)) {
        const goalKey = wrapupGoalKey(collectUnmetWrapupItems(st, liveCfg));
        await runWhip(agent, st, 'goal', { step: st.steps, goalKey }, signal, undefined);
      }
    } catch (error) {
      log('warn', 'turn-stopping handler failed', error);
    }
  });

  ctx.on('subagent/start', (info) => {
    try {
      const parentId = info?.parentSessionId ?? info?.parentId;
      const childId = info?.id ?? info?.sessionId ?? info?.childId;
      if (!parentId || !childId) return;
      const cfg = readConfig();
      if (!cfg.enabled || !cfg.watchDelegatedWork) return;
      const pid = String(parentId);
      let st = states.get(pid);
      if (!st) {
        const parentAgent = ctx.agents?.get?.(pid);
        if (!parentAgent) return;
        const header = parentAgent.session?.header;
        if (isSideSession(header)) return;
        const parentIsSubagent = isSubagentSession(header);
        if (parentIsSubagent && !cfg.watchSubagents) return;
        st = setFreshState(pid, 0, new Error('whip-supervisor: subagent start'), parentIsSubagent);
      }
      st.openSubagents.set(String(childId), { ...(info ?? {}) });
    } catch (error) {
      log('warn', 'subagent/start handler failed', error);
    }
  });

  ctx.on('subagent/end', (info) => {
    try {
      const parentId = info?.parentSessionId ?? info?.parentId;
      const childId = info?.id ?? info?.sessionId ?? info?.childId;
      if (!parentId || !childId) return;
      const st = states.get(String(parentId));
      if (st) st.openSubagents.delete(String(childId));
    } catch (error) {
      log('warn', 'subagent/end handler failed', error);
    }
  });

  ctx.on('goal/changed', (payload) => {
    try {
      const agent = payload?.agent;
      const header = agent?.session?.header;
      const cfg = readConfig();
      if (isSideSession(header)) return;
      if (isSubagentSession(header) && !cfg.watchSubagents) return;
      const id = agent?.session?.id;
      if (!id) return;
      const st = states.get(id);
      if (!st) return;
      const goal = payload?.change?.goal;
      if (!goal) {
        st.goalObjective = '';
        st.goalPhase = '';
        return;
      }
      st.goalObjective = sanitizePromptSnippet(goal.objective ?? '', MAX_GOAL_CHARS);
      st.goalPhase = typeof goal.phase === 'string' ? goal.phase : st.goalPhase;
    } catch (error) {
      log('warn', 'goal/changed handler failed', error);
    }
  });
}
