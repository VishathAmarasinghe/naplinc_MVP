import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';

// Nothing leaves this computer: OpenAI is a server of this test.
process.env.OPENAI_API_KEY = 'not-a-key';
process.env.LANGSMITH_TRACING = 'false';
process.env.LANGCHAIN_TRACING_V2 = 'false';

type Sent = { url: string; body: any };

async function main() {
  const { parseModelsConfig, MODEL_STEPS } = await import('../config/models');

  // The file
  const yaml = readFileSync(path.join(__dirname, '../../../config/models.yaml'), 'utf8');
  const real = parseModelsConfig(yaml);
  assert.equal(Object.keys(real.steps).length, MODEL_STEPS.length);
  assert.throws(() => parseModelsConfig(yaml.replace('post_writer: strong', 'post_writer: strnog')), /post_writer.*"strnog"/);
  assert.throws(() => parseModelsConfig(yaml.replace('  post_writer: strong\n', '')), /post_writer/);
  assert.throws(() => parseModelsConfig(yaml.replace('\n  post_writer:', '\n  post_witer: strong\n  post_writer:')), /post_witer/);
  assert.throws(() => parseModelsConfig(yaml.replace('effort: medium', 'effort: huge')), /effort/);
  assert.throws(() => parseModelsConfig(yaml.replace('effort: medium', 'temperature: 0.3')), /temperature/);
  const own = parseModelsConfig(yaml.replace('post_writer: strong', 'post_writer: { tier: strong, effort: high }'));
  assert.deepEqual(own.steps.post_writer, { ...real.steps.post_brief, effort: 'high' });

  // What is sent
  const sent: Sent[] = [];
  const usage = { input_tokens: 1, output_tokens: 1, total_tokens: 2 };
  const reasoning = { id: 'rs_1', type: 'reasoning', summary: [], encrypted_content: 'sealed' };
  const call = { id: 'fc_1', type: 'function_call', call_id: 'call_1', name: 'lookup', arguments: '{"q":"x"}', status: 'completed' };
  const message = { id: 'msg_1', type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: 'Hello there', annotations: [] }] };
  const response = (output: unknown[]) => ({ id: `resp_${sent.length}`, object: 'response', created_at: 1, status: 'completed', model: 'fake', output, usage });
  const server = createServer((req, res) => {
    let raw = '';
    req.on('data', (d) => (raw += d));
    req.on('end', () => {
      const body = JSON.parse(raw);
      sent.push({ url: req.url!, body });
      if (!req.url!.endsWith('/responses')) {
        res.setHeader('content-type', 'application/json');
        return res.end(JSON.stringify({ id: 'c', object: 'chat.completion', created: 1, model: 'fake', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: '{"ok":true}' } }] }));
      }
      const answered = body.input.some((i: any) => i.type === 'function_call_output');
      const output = answered ? [message] : [reasoning, call];
      if (!body.stream) {
        res.setHeader('content-type', 'application/json');
        return res.end(JSON.stringify(response(output)));
      }
      res.setHeader('content-type', 'text/event-stream');
      const event = (e: { type: string }) => res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
      event({ type: 'response.created', response: { ...response([]), status: 'in_progress' } } as any);
      output.forEach((item: any, output_index) => {
        const start = item.type === 'function_call' ? { ...item, arguments: '' } : item.type === 'message' ? { ...item, content: [] } : item;
        event({ type: 'response.output_item.added', output_index, item: start } as any);
        if (item.type === 'function_call') event({ type: 'response.function_call_arguments.delta', output_index, item_id: item.id, delta: item.arguments } as any);
        if (item.type === 'message') for (const delta of ['Hello ', 'there']) event({ type: 'response.output_text.delta', output_index, content_index: 0, item_id: item.id, delta } as any);
        event({ type: 'response.output_item.done', output_index, item } as any);
      });
      event({ type: 'response.completed', response: response(output) } as any);
      res.end();
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;

  try {
    const { z } = await import('zod');
    const { createAgent, tool } = await import('langchain');
    const { stepChatModel, stepRequest } = await import('./llm');
    const { chatJson } = await import('../../modules/postGeneration/postGeneration.llm');
    const { streamRepurposeChatTurn } = await import('../../modules/contentRepurpose/agents/repurposeChat.streamRunner');

    assert.deepEqual(stepRequest('ideation_reply').options, { timeout: 90000, maxRetries: 1 });

    // Direct call
    await chatJson({ step: 'post_writer', system: 'json', user: 'x' });
    // LangChain, structured
    const structured = stepChatModel('quality_review').withStructuredOutput(z.object({ ok: z.boolean() }), { name: 'check' });
    assert.deepEqual(await structured.invoke('x'), { ok: true });
    for (const { url, body } of sent) {
      assert.ok(url.endsWith('/chat/completions'), url);
      assert.equal(body.model, real.steps.post_writer.model);
      assert.equal(body.reasoning_effort, real.steps.post_writer.effort);
      assert.ok(!('temperature' in body));
    }
    assert.equal(sent.length, 2);

    // Agents: a tool call, its answer, then the text; whole and streamed
    const lookup = tool(async () => 'found', { name: 'lookup', description: 'd', schema: z.object({ q: z.string() }) });
    const agent = createAgent({ model: stepChatModel('repurpose_chat', { tools: true }), tools: [lookup], systemPrompt: 's' });
    sent.length = 0;
    const done = await agent.invoke({ messages: [{ role: 'user', content: 'hi' }] });
    assert.equal(done.messages.at(-1)!.text, 'Hello there');
    const deltas: string[] = [];
    const turn = await streamRepurposeChatTurn({
      agent: agent as any,
      messages: [new (await import('@langchain/core/messages')).HumanMessage('hi')],
      send: (e) => void (e.type === 'assistant_delta' && deltas.push(e.text)),
    });
    assert.equal(turn.reply, 'Hello there');
    assert.deepEqual(deltas, ['Hello ', 'there']);
    assert.equal(sent.length, 4);
    for (const { url, body } of sent) {
      assert.ok(url.endsWith('/responses'), url);
      assert.deepEqual(body.reasoning, { effort: real.steps.repurpose_chat.effort });
      assert.equal(body.parallel_tool_calls, false);
      assert.equal(body.store, false);
      assert.deepEqual(body.include, ['reasoning.encrypted_content']);
      const answered = body.input.some((i: any) => i.type === 'function_call_output');
      const thought = body.input.find((i: any) => i.type === 'reasoning');
      assert.equal(thought?.encrypted_content, answered ? 'sealed' : undefined);
      assert.ok(!('temperature' in body));
    }
  } finally {
    server.close();
  }
}

main().then(
  () => console.log('models.spec: ok'),
  (error) => {
    console.error(error);
    process.exit(1);
  }
);
