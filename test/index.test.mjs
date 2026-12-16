import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apply, inject, name } from '../index.js';

function makeHarness({ streamImpl, config = {} } = {}) {
  const handlers = new Map();
  const steered = [];
  const llmCalls = [];
  const agents = new Map();
  const ctx = {
    logger: { info: (...a) => logs.push(['info', ...a]), warn: (...a) => logs.push(['warn', ...a]), error: (...a) => logs.push(['error', ...a]) },
    effect: (fn) => { const d = fn(); return d; },
    on: (event, handler) => { if (!handlers.has(event)) handlers.set(event, []); handlers.get(event).push(handler); },
    llm: {
      stream: (options) => {
        llmCalls.push(options);
        return streamImpl(options);
      },
    },
    agents: { get: (id) => agents.get(id) },
  };
  const logs = [];
  apply(ctx, config);
  const agent = {
    session: { id: 's1', header: { id: 's1' } },
    status: 'running',
    steer: (msg) => { steered.push(msg); },
  };
  agents.set('s1', agent);
  const emitSession = (event) => { for (const h of handlers.get('session/event') ?? []) h(agent.session, event); };
  const emitStopping = async (turn, signal) => {
    for (const h of handlers.get('agent/turn-stopping') ?? []) await h({ agent, turn, signal: signal ?? new AbortController().signal });
  };
  return { ctx, agent, agents, steered, llmCalls, logs, emitSession, emitStopping };
}

async function* okStream(options) {
  yield { type: 'block-start', index: 0, blockType: 'text' };
  yield { type: 'text-delta', index: 0, text: '“别闷头干活了，' };
  yield { type: 'text-delta', index: 0, text: '快向用户汇报进展！”' };
  yield { type: 'block-end', index: 0, block: { type: 'text', text: '“别闷头干活了，快向用户汇报进展！”' } };
  yield { type: 'finish', reason: { kind: 'stop' } };
}

const toolOnly = (turn, step, names = ['bash']) => ({
  type: 'assistant/message',
  data: { turn, step, message: { role: 'assistant', content: names.map((n, i) => ({ type: 'tool-call', id: 't' + i, name: n, arguments: '{}' })) } },
});
const withText = (turn, step, text = '这是给用户看的。') => ({
  type: 'assistant/message',
  data: { turn, step, message: { role: 'assistant', content: [{ type: 'reasoning', text: '思考中' }, { type: 'text', text }, { type: 'tool-call', id: 't1', name: 'bash', arguments: '{}' }] } },
});

const tick = () => new Promise((r) => setTimeout(r, 30));

test('module exports', () => {
  assert.equal(name, 'dsh-whip-supervisor');
  assert.deepEqual(inject, ['agents', 'llm']);
});

test('step-level: two consecutive tool-only steps trigger supervisor whip with sanitized text', async () => {
  const h = makeHarness({ streamImpl: okStream });
  h.emitSession({ type: 'turn/start', data: { turn: 1 } });
  h.emitSession(toolOnly(1, 1));
  await tick();
  assert.equal(h.llmCalls.length, 0, 'one silent step is not enough');
  h.emitSession(toolOnly(1, 2, ['read', 'bash']));
  await tick();
  assert.equal(h.llmCalls.length, 1);
  const call = h.llmCalls[0];
  assert.equal(call.provider, 'deepseek-account');
  assert.equal(call.model, 'deepseek-flash');
  assert.equal(call.reasoningEffort, 'off');
  assert.equal(call.purpose, 'whip-supervisor');
  assert.equal(h.steered.length, 1);
  const msg = h.steered[0];
  assert.equal(msg.role, 'user');
  assert.equal(msg.source.kind, 'whip-supervisor');
  assert.equal(msg.source.form, 'notice');
  assert.equal(msg.content[0].text, '别闷头干活了，快向用户汇报进展！');
  assert.ok(msg.id.length > 10);
});

test('text resets silent streak', async () => {
  const h = makeHarness({ streamImpl: okStream });
  h.emitSession({ type: 'turn/start', data: { turn: 1 } });
  h.emitSession(toolOnly(1, 1));
  await tick();
  h.emitSession(withText(1, 2));
  await tick();
  h.emitSession(toolOnly(1, 3));
  await tick();
  assert.equal(h.llmCalls.length, 0);
  h.emitSession(toolOnly(1, 4));
  await tick();
  assert.equal(h.llmCalls.length, 1);
});

test('turn-stopping: whips when last assistant message had no text', async () => {
  const h = makeHarness({ streamImpl: okStream });
  h.emitSession({ type: 'turn/start', data: { turn: 1 } });
  h.emitSession(toolOnly(1, 1));
  await tick();
  await h.emitStopping(1);
  assert.equal(h.steered.length, 1);
  assert.equal(h.llmCalls.length, 1);
  assert.match(h.llmCalls[0].messages[0].content[0].text, /马上要结束/);
});

test('turn-stopping: no whip when last message had text', async () => {
  const h = makeHarness({ streamImpl: okStream });
  h.emitSession({ type: 'turn/start', data: { turn: 1 } });
  h.emitSession(withText(1, 1));
  await tick();
  await h.emitStopping(1);
  assert.equal(h.steered.length, 0);
  assert.equal(h.llmCalls.length, 0);
});

test('maxWhacksPerTurn caps total whips', async () => {
  const h = makeHarness({ streamImpl: okStream, config: { maxWhacksPerTurn: 2, cooldownMs: 0 } });
  h.emitSession({ type: 'turn/start', data: { turn: 1 } });
  for (let step = 1; step <= 8; step++) {
    h.emitSession(toolOnly(1, step));
    await tick();
    await h.emitStopping(1);
    await tick();
  }
  assert.equal(h.steered.length, 2);
  assert.equal(h.llmCalls.length, 2);
});

test('subagent and side sessions are ignored', async () => {
  const h = makeHarness({ streamImpl: okStream });
  h.agent.session.header = { id: 's1', origin: 'subagent' };
  h.emitSession({ type: 'turn/start', data: { turn: 1 } });
  h.emitSession(toolOnly(1, 1));
  h.emitSession(toolOnly(1, 2));
  await tick();
  await h.emitStopping(1);
  assert.equal(h.steered.length, 0);
  assert.equal(h.llmCalls.length, 0);
});

test('supervisor failure falls back to static text', async () => {
  async function* failing() {
    yield { type: 'finish', reason: { kind: 'error', failure: { code: 'UPSTREAM', message: 'boom' } } };
  }
  const h = makeHarness({ streamImpl: failing });
  h.emitSession({ type: 'turn/start', data: { turn: 1 } });
  h.emitSession(toolOnly(1, 1));
  h.emitSession(toolOnly(1, 2));
  await tick();
  assert.equal(h.steered.length, 1);
  assert.match(h.steered[0].content[0].text, /先用一两句中文告诉用户/);
  assert.ok(h.logs.some((l) => l[0] === 'info' && String(l[1]).includes('no usable text')));
});

test('thrown supervisor error falls back to static text', async () => {
  const h = makeHarness({ streamImpl: () => { throw new Error('network down'); } });
  h.emitSession({ type: 'turn/start', data: { turn: 1 } });
  h.emitSession(toolOnly(1, 1));
  await tick();
  await h.emitStopping(1);
  assert.equal(h.steered.length, 1);
  assert.match(h.steered[0].content[0].text, /还没对用户说过一句话就要结束了/);
  assert.ok(h.logs.some((l) => l[0] === 'warn'));
});

test('aborted turn signal does not steer', async () => {
  const h = makeHarness({ streamImpl: okStream });
  h.emitSession({ type: 'turn/start', data: { turn: 1 } });
  h.emitSession(toolOnly(1, 1));
  await tick();
  const ac = new AbortController();
  ac.abort();
  await h.emitStopping(1, ac.signal);
  assert.equal(h.steered.length, 0);
});
