/**
 * dsh-whip-supervisor — Host-only DeepSeek Harness plugin.
 *
 * Watches every main-agent session (subagent / side sessions are ignored) and
 * makes a separate supervisor model ("监工") whip the main model into writing
 * user-visible text when it would otherwise only think and call tools.
 *
 * Two triggers:
 *   1. step-level — the main model has produced N consecutive assistant
 *      messages that contain tool calls but no visible text (throttled by
 *      cooldownMs);
 *   2. turn-level — the agent is about to close a turn whose last assistant
 *      message had no visible text (agent/turn-stopping; not throttled by the
 *      step cooldown — steering there makes the loop run another step).
 *
 * The supervisor's one-line Chinese nudge is injected with agent.steer() as a
 * user-role notice (source.kind = 'whip-supervisor', form = 'notice'). If the
 * supervisor call fails or times out, a static fallback line is injected.
 */

import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { isAbsolute } from 'node:path';

export const name = 'dsh-whip-supervisor';
export const inject = ['agents', 'llm'];

const MAX_TOOL_NAME_CHARS = 48;

export const DEFAULTS = Object.freeze({
  enabled: true,
  provider: 'deepseek-account',
  model: 'deepseek-flash',
  reasoningEffort: 'off',
  maxTokens: 160,
  temperature: 0.9,
  timeoutMs: 15000,
  maxWhacksPerTurn: 12,
  maxConsecutiveWhacks: 3,
  cooldownMs: 30000,
  silentStepsBeforeWhip: 2,
  whipOnToolOnlyStep: true,
  maxNudgeChars: 140,
  fallbackStep: '你刚才只调了工具，没对用户说一个字。先用一两句中文告诉用户你在做什么、进展如何，再继续。',
  fallbackTurn: '你这一轮还没对用户说过一句话就要结束了。现在用中文向用户说明你做了什么、结果如何、还有什么没完成。',
});

export function buildConfigSchema(z) {
  if (!z || typeof z.object !== 'function') return undefined;
  const live = (node) => (typeof node?.volatile === 'function' ? node.volatile() : node);
  return z.object({
    enabled: live(z.boolean().default(DEFAULTS.enabled).description('Enable or disable whip-supervisor nudges live')),
    provider: live(z.string().default(DEFAULTS.provider).description('Registered DSH LLM provider for the supervisor model')),
    model: live(z.string().default(DEFAULTS.model).description('Supervisor model identifier')),
    reasoningEffort: live(z.string().default(DEFAULTS.reasoningEffort).description('Forwarded when non-empty; auto-retried once without it on UNSUPPORTED_REASONING_EFFORT, or set "" to omit')),
    maxTokens: live(z.number().step(1).min(16).default(DEFAULTS.maxTokens).description('Max output tokens for supervisor calls')),
    temperature: live(z.number().min(0).max(2).default(DEFAULTS.temperature).description('Supervisor sampling temperature')),
    timeoutMs: live(z.number().step(1).min(1000).default(DEFAULTS.timeoutMs).description('Supervisor call timeout in milliseconds')),
    maxWhacksPerTurn: live(z.number().step(1).min(0).default(DEFAULTS.maxWhacksPerTurn).description('Hard cap on total nudges per turn (0 disables steering)')),
    maxConsecutiveWhacks: live(z.number().step(1).min(1).default(DEFAULTS.maxConsecutiveWhacks).description('Max consecutive nudges while the model stays silent; resets on visible text')),
    cooldownMs: live(z.number().step(1).min(0).default(DEFAULTS.cooldownMs).description('Minimum interval between step-level nudges in milliseconds (does not block agent/turn-stopping)')),
    silentStepsBeforeWhip: live(z.number().step(1).min(1).default(DEFAULTS.silentStepsBeforeWhip).description('Consecutive tool-only steps before triggering a step-level nudge')),
    whipOnToolOnlyStep: live(z.boolean().default(DEFAULTS.whipOnToolOnlyStep).description('Enable step-level nudges (when false, only agent/turn-stopping runs)')),
    maxNudgeChars: live(z.number().step(1).min(10).default(DEFAULTS.maxNudgeChars).description('Max character length of sanitized nudge text')),
    fallbackStep: live(z.string().default(DEFAULTS.fallbackStep).description('Static fallback text when a step-level supervisor call fails or times out')),
    fallbackTurn: live(z.string().default(DEFAULTS.fallbackTurn).description('Static fallback text when a turn-stopping supervisor call fails or times out')),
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

const SUPERVISOR_SYSTEM = [
  '你是一个 AI 编程助手的“监工”，替用户盯住一个不爱说话的主模型。',
  '',
  '背景：用户在 DeepSeek Harness 中使用的主模型有时会连续多步只顾着思考、调用工具，却不在回复里写任何用户可见的文字，用户只能看到加载提示和工具调用记录。',
  '',
  '你的工作：根据现场情况，写一句催促主模型开口说话的话。这句话会以系统注入的提醒（notice）直接进入主模型的上下文，主模型会把它当作来自用户侧的催促。',
  '',
  '要求：',
  '1. 只输出这句话本身：中文，一到两句，40 字左右；不要加引号、前缀、编号、解释，也不要换行。',
  '2. 语气可以严厉、幽默、带点鞭策感，像不耐烦的甲方或监工，但必须具体可执行：明确要求主模型立刻在回复正文里用文字向用户说明进展、结论或下一步。',
  '3. 要让主模型意识到“用户在等你的文字回复”，但不要编造任何技术细节或结果。',
  '4. 不要要求主模型调用任何工具。',
].join('\n');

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
  const enabled = read('enabled');
  const reasoningEffort = read('reasoningEffort');
  const temperature = read('temperature');
  const whipOnToolOnlyStep = read('whipOnToolOnlyStep');
  return {
    enabled: enabled !== false,
    provider: str(read('provider'), DEFAULTS.provider),
    model: str(read('model'), DEFAULTS.model),
    reasoningEffort: typeof reasoningEffort === 'string' ? reasoningEffort.trim() : DEFAULTS.reasoningEffort,
    maxTokens: Math.floor(num(read('maxTokens'), DEFAULTS.maxTokens, 16)),
    temperature: typeof temperature === 'number' && Number.isFinite(temperature) ? temperature : DEFAULTS.temperature,
    timeoutMs: num(read('timeoutMs'), DEFAULTS.timeoutMs, 1000),
    maxWhacksPerTurn: Math.floor(num(read('maxWhacksPerTurn'), DEFAULTS.maxWhacksPerTurn, 0)),
    maxConsecutiveWhacks: Math.floor(num(read('maxConsecutiveWhacks'), DEFAULTS.maxConsecutiveWhacks, 1)),
    cooldownMs: num(read('cooldownMs'), DEFAULTS.cooldownMs, 0),
    silentStepsBeforeWhip: Math.floor(num(read('silentStepsBeforeWhip'), DEFAULTS.silentStepsBeforeWhip, 1)),
    whipOnToolOnlyStep: whipOnToolOnlyStep !== false,
    maxNudgeChars: Math.floor(num(read('maxNudgeChars'), DEFAULTS.maxNudgeChars, 10)),
    fallbackStep: str(read('fallbackStep'), DEFAULTS.fallbackStep),
    fallbackTurn: str(read('fallbackTurn'), DEFAULTS.fallbackTurn),
  };
}

function isIgnoredSession(session) {
  const header = session?.header;
  if (!header) return false;
  return header.origin === 'subagent' || header.origin === 'side' || (header.delegationDepth ?? 0) > 0;
}

function sanitizeToolName(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return cleaned.length > MAX_TOOL_NAME_CHARS ? cleaned.slice(0, MAX_TOOL_NAME_CHARS) : cleaned;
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

function freshState(turn) {
  return {
    turn,
    turnAbort: new AbortController(),
    inflight: null,
    inflightAbort: null,
    epoch: 0,
    sawAssistant: false,
    lastAssistantHadText: false,
    silentStreak: 0,
    steps: 0,
    toolCalls: 0,
    lastToolNames: [],
    stepPtcTools: [],
    whacks: 0,
    consecutiveWhacks: 0,
    lastWhackAt: 0,
  };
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
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error('whip-supervisor: supervisor call timed out'));
  }, timeoutMs);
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
      clearTimeout(timer);
      for (const [sig, onAbort] of active) {
        sig.removeEventListener('abort', onAbort);
      }
    },
  };
}

function buildPrompt(kind, meta, st) {
  const tools = st.lastToolNames.length > 0 ? st.lastToolNames.join('、') : '若干工具';
  if (kind === 'step') {
    return [
      '现场：主模型已经连续 ' + st.silentStreak + ' 步只调用工具、没对用户说一个字（本轮共 ' + st.steps + ' 步、' + st.toolCalls + ' 次工具调用）。',
      '它刚刚（第 ' + (meta.step ?? st.steps) + ' 步）调用的工具：' + tools + '。',
      '请以用户监工的身份，写一句催促它立刻在回复正文里向用户开口的话。',
    ].join('\n');
  }
  return [
    '现场：主模型这一轮马上要结束了，但它最后一条回复里没有任何面向用户的文字（本轮共 ' + st.steps + ' 步、' + st.toolCalls + ' 次工具调用）。',
    st.lastToolNames.length > 0 ? '它最近调用的工具：' + tools + '。' : '',
    '如果不拦下来，用户这一轮将看不到任何文字。请以用户监工的身份，写一句催促它现在就用文字向用户汇报的话。',
  ].filter(Boolean).join('\n');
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

async function streamSupervisorOnce(ctx, cfg, promptText, signal, includeReasoningEffort) {
  let text = '';
  let failed = false;
  let unsupportedReasoning = false;
  const options = {
    provider: cfg.provider,
    model: cfg.model,
    ...(includeReasoningEffort && cfg.reasoningEffort ? { reasoningEffort: cfg.reasoningEffort } : {}),
    system: SUPERVISOR_SYSTEM,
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

async function callSupervisor(ctx, cfg, promptText, signal, log) {
  const hasEffort = Boolean(cfg.reasoningEffort);
  try {
    const first = await streamSupervisorOnce(ctx, cfg, promptText, signal, hasEffort);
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
  const retry = await streamSupervisorOnce(ctx, cfg, promptText, signal, false);
  return retry.text;
}

export function apply(ctx, config) {
  const readConfig = () => normalizeConfig(config);

  const states = new Map();
  const pluginAbort = new AbortController();

  function setFreshState(id, turn, reason) {
    const prev = states.get(id);
    if (prev) {
      prev.turn = null;
      abortState(prev, reason);
    }
    const next = freshState(turn);
    states.set(id, next);
    return next;
  }

  ctx.effect(() => () => {
    const reason = new Error('whip-supervisor: plugin disposed');
    pluginAbort.abort(reason);
    for (const st of states.values()) {
      st.turn = null;
      abortState(st, reason);
    }
    states.clear();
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

  async function runWhip(agent, st, kind, meta, extraSignal, callAbort) {
    const sessionId = agent.session.id;
    const expectedTurn = st.turn;
    const expectedEpoch = st.epoch;
    const isCancelled = () =>
      !readConfig().enabled
      || expectedTurn === null
      || states.get(sessionId) !== st
      || st.turn !== expectedTurn
      || (kind === 'step' && st.epoch !== expectedEpoch)
      || st.turnAbort.signal.aborted
      || Boolean(callAbort?.signal.aborted)
      || Boolean(extraSignal?.aborted)
      || pluginAbort.signal.aborted;

    try {
      const cfg = readConfig();
      if (!cfg.enabled) return false;
      if (st.whacks >= cfg.maxWhacksPerTurn) return false;
      if (st.consecutiveWhacks >= cfg.maxConsecutiveWhacks) return false;
      if (isCancelled()) return false;
      if (agent.status !== 'running') return false;

      const combined = combineSignals(
        [st.turnAbort.signal, callAbort?.signal, extraSignal, pluginAbort.signal],
        cfg.timeoutMs,
      );
      let text = '';
      try {
        const prompt = buildPrompt(kind, meta, st);
        const raw = await callSupervisor(ctx, cfg, prompt, combined.signal, log);
        text = sanitizeNudge(raw, cfg.maxNudgeChars);
        if (!text) {
          log('info', 'supervisor returned no usable text (' + kind + '); ' + (combined.didTimeout() ? 'timed out' : 'empty/error'));
        }
      } catch (error) {
        if (isCancelled()) {
          log('info', 'supervisor call aborted with turn/plugin (' + kind + ')');
          return false;
        }
        log('warn', 'supervisor call failed (' + kind + '); using fallback', error);
      } finally {
        combined.dispose();
      }

      if (isCancelled()) return false;
      const latestCfg = readConfig();
      if (!text) {
        text = kind === 'step' ? latestCfg.fallbackStep : latestCfg.fallbackTurn;
      }
      if (isCancelled()) return false;
      if (agent.status !== 'running') return false;
      if (st.whacks >= latestCfg.maxWhacksPerTurn) return false;
      if (st.consecutiveWhacks >= latestCfg.maxConsecutiveWhacks) return false;

      const summary = kind === 'step' ? '监工：催主模型开口汇报进展' : '监工：主模型想静默收尾，催它开口汇报';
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
      log(
        'info',
        'whipped (' + kind + ') session=' + sessionId
        + ' turn=' + st.turn
        + ' step=' + (meta.step ?? '-')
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

  function maybeWhipStep(session, st, step) {
    const cfg = readConfig();
    if (!cfg.enabled) return;
    if (!cfg.whipOnToolOnlyStep) return;
    if (st.inflight) return;
    if (st.whacks >= cfg.maxWhacksPerTurn) return;
    if (st.consecutiveWhacks >= cfg.maxConsecutiveWhacks) return;
    if (st.silentStreak < cfg.silentStepsBeforeWhip) return;
    const now = Date.now();
    if (st.lastWhackAt > 0 && now - st.lastWhackAt < cfg.cooldownMs) return;
    const agent = ctx.agents.get(session.id);
    if (!agent || agent.status !== 'running') return;
    const callAbort = new AbortController();
    st.inflightAbort = callAbort;
    const task = runWhip(agent, st, 'step', { step }, undefined, callAbort);
    st.inflight = task;
    const cleanup = () => {
      if (st.inflight === task) st.inflight = null;
      if (st.inflightAbort === callAbort) st.inflightAbort = null;
    };
    task.then(cleanup, cleanup);
  }

  ctx.on('agent/disposed', (payload) => {
    try {
      const id = payload?.agent?.session?.id ?? payload?.session?.id ?? payload?.sessionId;
      if (typeof id !== 'string' || !id) return;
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
      if (isIgnoredSession(session)) return;
      const id = session.id;
      if (event.type === 'turn/end') {
        const st = states.get(id);
        if (st) {
          st.turn = null;
          abortState(st, new Error('whip-supervisor: turn ended'));
        }
        return;
      }
      if (!readConfig().enabled) {
        const st = states.get(id);
        if (st) abortControllerSafe(st.inflightAbort, new Error('whip-supervisor: disabled'));
        return;
      }
      if (event.type === 'turn/start') {
        setFreshState(id, event.data?.turn ?? 0, new Error('whip-supervisor: superseded by new turn'));
        return;
      }
      if (event.type === 'user/message') {
        if (event.data?.source?.kind !== 'user') return;
        const st = states.get(id);
        if (!st || st.turn === null || !st.sawAssistant) return;
        abortControllerSafe(st.inflightAbort, new Error('whip-supervisor: superseded by user steer'));
        st.epoch += 1;
        st.sawAssistant = false;
        st.lastAssistantHadText = false;
        st.silentStreak = 0;
        st.steps = 0;
        st.toolCalls = 0;
        st.lastToolNames = [];
        st.stepPtcTools = [];
        st.whacks = 0;
        st.consecutiveWhacks = 0;
        st.lastWhackAt = 0;
        log('info', 'mid-turn user steer detected; reset whip quota session=' + id + ' turn=' + st.turn);
        return;
      }
      if (event.type === 'tool/ptc-dispatch-start') {
        const st = states.get(id);
        if (!st || st.turn === null) return;
        const subName = sanitizeToolName(event.data?.name);
        if (!subName) return;
        if (!st.stepPtcTools.includes(subName)) {
          st.stepPtcTools.push(subName);
          if (st.stepPtcTools.length > 6) st.stepPtcTools = st.stepPtcTools.slice(-6);
        }
        st.lastToolNames = [...st.stepPtcTools];
        return;
      }
      if (event.type !== 'assistant/message') return;
      const data = event.data ?? {};
      const turn = data.turn ?? 0;
      let st = states.get(id);
      if (!st || st.turn !== turn) {
        st = setFreshState(id, turn, new Error('whip-supervisor: superseded by new turn'));
      }
      const blocks = Array.isArray(data.message?.content) ? data.message.content : [];
      const hasText = blocks.some((b) => b && b.type === 'text' && typeof b.text === 'string' && b.text.trim().length > 0);
      const toolNames = blocks
        .filter((b) => b && b.type === 'tool-call')
        .map((b) => sanitizeToolName(b.name))
        .filter(Boolean);
      st.sawAssistant = true;
      st.steps += 1;
      st.lastAssistantHadText = hasText;
      st.toolCalls += toolNames.length;
      const isOnlyRunCode = toolNames.length > 0 && toolNames.every((n) => n === 'run_code');
      if (isOnlyRunCode && st.stepPtcTools.length > 0) {
        st.lastToolNames = [...st.stepPtcTools].slice(-6);
      } else if (toolNames.length > 0) {
        st.lastToolNames = [...new Set(toolNames)].slice(0, 6);
      }
      st.stepPtcTools = [];
      if (hasText) {
        st.silentStreak = 0;
        st.consecutiveWhacks = 0;
        st.epoch += 1;
        abortControllerSafe(st.inflightAbort, new Error('whip-supervisor: main model emitted visible text'));
        return;
      }
      if (toolNames.length > 0) {
        st.silentStreak += 1;
        maybeWhipStep(session, st, data.step);
      }
    } catch (error) {
      log('warn', 'session/event handler failed', error);
    }
  });

  ctx.on('agent/turn-stopping', async ({ agent, turn, signal }) => {
    try {
      if (!agent || !agent.session) return;
      if (isIgnoredSession(agent.session)) return;
      const id = agent.session.id;
      let st = states.get(id);
      if (!readConfig().enabled) {
        if (st) abortControllerSafe(st.inflightAbort, new Error('whip-supervisor: disabled'));
        return;
      }
      if (!st || st.turn !== turn) {
        st = setFreshState(id, turn, new Error('whip-supervisor: superseded by turn-stopping'));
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
      if (st.lastAssistantHadText) return;
      if (st.whacks >= liveCfg.maxWhacksPerTurn) return;
      if (st.consecutiveWhacks >= liveCfg.maxConsecutiveWhacks) return;
      if (signal?.aborted || st.turnAbort.signal.aborted) return;
      await runWhip(agent, st, 'turn', { step: st.steps }, signal, undefined);
    } catch (error) {
      log('warn', 'turn-stopping handler failed', error);
    }
  });
}
