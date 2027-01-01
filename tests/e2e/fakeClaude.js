// Claude simulé dans la page, pour l'assistant.

const MODELS = [
  { id: 'claude-opus-9', display_name: 'Claude Opus 9', created_at: '2026-12-01T00:00:00Z', type: 'model' },
  { id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5', created_at: '2026-09-01T00:00:00Z', type: 'model' },
  { id: 'claude-haiku-5-5', display_name: 'Claude Haiku 5.5', created_at: '2026-09-01T00:00:00Z', type: 'model' }
];

/**
 * Claude simulé dans la page (page.route ne sait pas répondre au fil de l'eau) : chaque question ouvre un flux que le
 * test remplit avec `say`, `use` (outil), `finish` ou `drop` (coupure).
 */
export async function fakeClaude(page) {
  await page.addInitScript(models => {
    const real = window.fetch;
    const encoder = new TextEncoder();
    const calls = [];
    const send = (call, type, data = {}) => call.stream.enqueue(encoder.encode(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`));
    const last = () => calls.at(-1);
    window.claude = {
      calls,
      say(text) {
        const call = last();
        if (!call.open) { call.open = true; send(call, 'content_block_start', { index: call.blocks, content_block: { type: 'text', text: '' } }); }
        send(call, 'content_block_delta', { index: call.blocks, delta: { type: 'text_delta', text } });
      },
      close() {
        const call = last();
        if (call.open) { send(call, 'content_block_stop', { index: call.blocks++ }); call.open = false; }
      },
      use(name, input) {
        this.close();
        const call = last();
        send(call, 'content_block_start', { index: call.blocks, content_block: { type: 'tool_use', id: `t${calls.length}`, name, input: {} } });
        send(call, 'content_block_delta', { index: call.blocks, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } });
        send(call, 'content_block_stop', { index: call.blocks++ });
        this.finish('tool_use');
      },
      finish(stop_reason = 'end_turn') {
        this.close();
        const call = last();
        send(call, 'message_delta', { delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: 400 } });
        send(call, 'message_stop');
        call.stream.close();
      },
      drop() { last().stream.error(new TypeError('network error')); }
    };
    window.fetch = async (input, init) => {
      const url = new URL(String(input?.url || input), window.location.href);
      if (url.hostname !== 'api.anthropic.com') return real(input, init);
      const headers = { 'content-type': 'application/json', 'x-should-retry': 'false' };
      if (url.pathname === '/v1/models') return new Response(JSON.stringify({ data: models, has_more: false, first_id: null, last_id: null }), { headers });
      const call = { body: JSON.parse(init.body), blocks: 0, open: false, stream: null };
      const body = new ReadableStream({ start: c => { call.stream = c; } });
      init.signal?.addEventListener('abort', () => { try { call.stream.error(new DOMException('Arrêt', 'AbortError')); } catch { /* déjà fermé */ } });
      calls.push(call);
      send(call, 'message_start', { message: { id: `m${calls.length}`, type: 'message', role: 'assistant', model: call.body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 3000, cache_read_input_tokens: 9000, output_tokens: 1 } } });
      return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
    };
  }, MODELS);
}

/** Stockage local d'un appareil dont l'assistant a déjà sa clé. */
export const CLAUDE_KEY = { ai: { provider: 'claude', keys: { claude: 'sk-ant-test' }, models: {}, webSearch: true } };
/** Fait parler Claude, une fois que la question n° `n` lui est arrivée. */
export async function claude(page, n, steps) {
  await page.waitForFunction(count => window.claude.calls.length >= count, n);
  await page.evaluate(list => list.forEach(([name, ...args]) => window.claude[name](...args)), steps);
}
