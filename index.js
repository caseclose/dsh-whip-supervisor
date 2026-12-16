/**
 * dsh-whip-supervisor — Host-only DeepSeek Harness plugin.
 *
 * Watches every main-agent session (subagent / side sessions are ignored) and
 * makes a separate supervisor model ("监工") whip the main model into writing
 * user-visible text when it would otherwise only think and call tools.
 *
 * Two triggers:
 *   1. step-level — the main model has produced N consecutive assistant
 *      messages that contain tool calls but no visible text (throttled by a
 *      cooldown);
 *   2. turn-level — the agent is about to close a turn whose last assistant
 *      message had no visible text (agent/turn-stopping; steering there makes
 *      the loop run another step).
 *
 * The supervisor's one-line Chinese nudge is injected with agent.steer() as a
 * user-role notice (source.kind = 'whip-supervisor', form = 'notice'). If the
 * supervisor call fails or times out, a static fallback line is injected.
 */

import { randomUUID } from 'node:crypto';

export const name = 'dsh-whip-supervisor';
export const inject = ['agents', 'llm'];

const DEFAULTS = {
  enabled: true,
  provider: 'deepseek-account',
  model: 'deepseek-flash',
  reasoningEffort: 'off',
  maxTokens: 160,
  temperature: 0.9,
  timeoutMs: 15000,
  maxWhacksPerTurn: 3,
  cooldownMs: 30000,
  silentStepsBeforeWhip: 2,
  whipOnToolOnlyStep: true,
  maxNudgeChars: 140,
  fallbackStep: '你刚才只调了工具，没对用户说一个字。先用一两句中文告诉用户你在做什么、进展如何，再继续。',
  fallbackTurn: '你这一轮还没对用户说过一句话就要结束了。现在用中文向用户说明你做了什么、结果如何、还有什么没完成。',
};

const SUPERVISOR_SYSTEM = [
  '你是一个 AI 编程助手的“监工”，替用户盯住一个不爱说话的主模型。',
  '',
  '背景：用户在 DeepSeek Harness 桌面端使用主模型（DeepSeek V4.1 Flash，PTC 模式）。这个主模型经常只顾着思考、调用工具，却不在回复里写任何用户可见的文字，用户只能看到“深度求索中…”和工具调用记录。',
  '',
  '你的工作：根据现场情况，写一句催促主模型开口说话的话。这句话会以系统注入的提醒（notice）直接进入主模型的上下文，主模型会把它当作来自用户侧的催促。',
  '',
  '要求：',
  '1. 只输出这句话本身：中文，一到两句，40 字左右；不要加引号、前缀、编号、解释，也不要换行。',
  '2. 语气可以严厉、幽默、带点鞭策感，像不耐烦的甲方或监工，但必须具体可执行：明确要求主模型立刻在回复正文里用文字向用户说明进展、结论或下一步。',
  '3. 要让主模型意识到“用户在等你的文字回复”，但不要编造任何技术细节或结果。',
  '4. 不要要求主模型调用任何工具。',
].join('\n');

function normalizeConfig(config) {
  const c = config && typeof config === 'object' ? config : {};
  const num = (value, fallback, min) =>
    typeof value === 'number' && Number.isFinite(value) && value >= min ? value : fallback;
  const str = (value, fallback) =>
    typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
  return {
    enabled: c.enabled !== false,
    provider: str(c.provider, DEFAULTS.provider),
    model: str(c.model, DEFAULTS.model),
    reasoningEffort: typeof c.reasoningEffort === 'string' ? c.reasoningEffort.trim() : DEFAULTS.reasoningEffort,
    maxTokens: Math.floor(num(c.maxTokens, DEFAULTS.maxTokens, 16)),
    temperature: typeof c.temperature === 'number' && Number.isFinite(c.temperature) ? c.temperature : DEFAULTS.temperature,
    timeoutMs: num(c.timeoutMs, DEFAULTS.timeoutMs, 1000),
    maxWhacksPerTurn: Math.floor(num(c.maxWhacksPerTurn, DEFAULTS.maxWhacksPerTurn, 0)),
    cooldownMs: num(c.cooldownMs, DEFAULTS.cooldownMs, 0),
    silentStepsBeforeWhip: Math.floor(num(c.silentStepsBeforeWhip, DEFAULTS.silentStepsBeforeWhip, 1)),
    whipOnToolOnlyStep: c.whipOnToolOnlyStep !== false,
    maxNudgeChars: Math.floor(num(c.maxNudgeChars, DEFAULTS.maxNudgeChars, 10)),
    fallbackStep: str(c.fallbackStep, DEFAULTS.fallbackStep),
    fallbackTurn: str(c.fallbackTurn, DEFAULTS.fallbackTurn),
  };
}

function isIgnoredSession(session) {
  const header = session?.header;
  if (!header) return false;
  return header.origin === 'subagent' || header.origin === 'side' || (header.delegationDepth ?? 0) > 0;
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
    sawAssistant: false,
    lastAssistantHadText: false,
    silentStreak: 0,
    steps: 0,
    toolCalls: 0,
    lastToolNames: [],
    whacks: 0,
    lastWhackAt: 0,
    inflight: null,
  };
}

function combineSignals(external, pluginSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error('whip-supervisor: supervisor call timed out'));
  }, timeoutMs);
  const onExternal = () => controller.abort(external.reason);
  const onPlugin = () => controller.abort(pluginSignal.reason);
  if (external) {
    if (external.aborted) controller.abort(external.reason);
    else external.addEventListener('abort', onExternal, { once: true });
  }
  if (pluginSignal) {
    if (pluginSignal.aborted) controller.abort(pluginSignal.reason);
    else pluginSignal.addEventListener('abort', onPlugin, { once: true });
  }
  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    dispose: () => {
      clearTimeout(timer);
      external?.removeEventListener('abort', onExternal);
      pluginSignal?.removeEventListener('abort', onPlugin);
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

async function callSupervisor(ctx, cfg, promptText, signal) {
  let text = '';
  let failed = false;
  const options = {
    provider: cfg.provider,
    model: cfg.model,
    ...(cfg.reasoningEffort ? { reasoningEffort: cfg.reasoningEffort } : {}),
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
      if (kind === 'error' || kind === 'aborted') failed = true;
    }
  }
  if (failed) return '';
  return text;
}

export function apply(ctx, config) {
  const cfg = normalizeConfig(config);
  if (!cfg.enabled) return;

  const states = new Map();
  const pluginAbort = new AbortController();

  ctx.effect(() => () => {
    pluginAbort.abort(new Error('whip-supervisor: plugin disposed'));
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

  async function runWhip(agent, st, kind, meta, turnSignal) {
    try {
      if (st.whacks >= cfg.maxWhacksPerTurn) return false;
      if (agent.status !== 'running') return false;
      if (turnSignal?.aborted || pluginAbort.signal.aborted) return false;

      const combined = combineSignals(turnSignal, pluginAbort.signal, cfg.timeoutMs);
      let text = '';
      try {
        const prompt = buildPrompt(kind, meta, st);
        const raw = await callSupervisor(ctx, cfg, prompt, combined.signal);
        text = sanitizeNudge(raw, cfg.maxNudgeChars);
        if (!text) {
          log('info', 'supervisor returned no usable text (' + kind + '); ' + (combined.didTimeout() ? 'timed out' : 'empty/error'));
        }
      } catch (error) {
        if (turnSignal?.aborted || pluginAbort.signal.aborted) {
          log('info', 'supervisor call aborted with turn/plugin (' + kind + ')');
          return false;
        }
        log('warn', 'supervisor call failed (' + kind + '); using fallback', error);
      } finally {
        combined.dispose();
      }

      if (!text) {
        if (turnSignal?.aborted || pluginAbort.signal.aborted) return false;
        text = kind === 'step' ? cfg.fallbackStep : cfg.fallbackTurn;
      }
      if (turnSignal?.aborted || pluginAbort.signal.aborted) return false;
      if (agent.status !== 'running') return false;

      const summary = kind === 'step' ? '监工：催主模型开口汇报进展' : '监工：主模型想静默收尾，催它开口汇报';
      const message = {
        id: randomUUID(),
        role: 'user',
        content: [{ type: 'text', text }],
        source: { kind: 'whip-supervisor', form: 'notice', summary: summary.slice(0, 120) },
      };
      agent.steer(message);
      st.whacks += 1;
      st.lastWhackAt = Date.now();
      log('info', 'whipped (' + kind + ') session=' + agent.session.id + ' turn=' + st.turn + ' step=' + (meta.step ?? '-') + ' whacks=' + st.whacks + '/' + cfg.maxWhacksPerTurn + ' text=' + JSON.stringify(text.slice(0, 80)));
      return true;
    } catch (error) {
      log('warn', 'whip failed', error);
      return false;
    }
  }

  function maybeWhipStep(session, st, step) {
    if (!cfg.whipOnToolOnlyStep) return;
    if (st.inflight) return;
    if (st.whacks >= cfg.maxWhacksPerTurn) return;
    if (st.silentStreak < cfg.silentStepsBeforeWhip) return;
    const now = Date.now();
    if (st.lastWhackAt > 0 && now - st.lastWhackAt < cfg.cooldownMs) return;
    const agent = ctx.agents.get(session.id);
    if (!agent || agent.status !== 'running') return;
    const task = runWhip(agent, st, 'step', { step }, undefined);
    st.inflight = task;
    task.then(
      () => { if (st.inflight === task) st.inflight = null; },
      () => { if (st.inflight === task) st.inflight = null; },
    );
  }

  ctx.on('session/event', (session, event) => {
    try {
      if (!event || typeof event.type !== 'string') return;
      if (isIgnoredSession(session)) return;
      const id = session.id;
      if (event.type === 'turn/start') {
        states.set(id, freshState(event.data?.turn ?? 0));
        return;
      }
      if (event.type === 'turn/end') {
        const st = states.get(id);
        if (st) st.turn = null;
        return;
      }
      if (event.type !== 'assistant/message') return;
      const data = event.data ?? {};
      let st = states.get(id);
      if (!st || st.turn !== data.turn) {
        st = freshState(data.turn ?? 0);
        states.set(id, st);
      }
      const blocks = Array.isArray(data.message?.content) ? data.message.content : [];
      const hasText = blocks.some((b) => b && b.type === 'text' && typeof b.text === 'string' && b.text.trim().length > 0);
      const toolNames = blocks
        .filter((b) => b && b.type === 'tool-call')
        .map((b) => (typeof b.name === 'string' ? b.name : ''))
        .filter(Boolean);
      st.sawAssistant = true;
      st.steps += 1;
      st.lastAssistantHadText = hasText;
      st.toolCalls += toolNames.length;
      if (toolNames.length > 0) st.lastToolNames = [...new Set(toolNames)].slice(0, 6);
      if (hasText) {
        st.silentStreak = 0;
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
      if (!st || st.turn !== turn) {
        st = freshState(turn);
        states.set(id, st);
      }
      if (st.inflight) {
        const did = await st.inflight;
        if (did) return;
      }
      if (!st.sawAssistant) return;
      if (st.lastAssistantHadText) return;
      if (st.whacks >= cfg.maxWhacksPerTurn) return;
      if (signal?.aborted) return;
      await runWhip(agent, st, 'turn', { step: st.steps }, signal);
    } catch (error) {
      log('warn', 'turn-stopping handler failed', error);
    }
  });
}
