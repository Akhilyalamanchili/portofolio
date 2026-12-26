import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createChatHandler, bookPassages } from '../api/chat.js';
import books from '../src/books.json' with { type: 'json' };

async function post(handler, payload) {
  const req = Readable.from([Buffer.from(JSON.stringify(payload))]);
  req.method = 'POST';
  req.headers = { 'content-type': 'application/json' };
  const res = {
    writeHead(status) { this.status = status; },
    end(body) { this.data = JSON.parse(body); },
  };
  await handler(req, res);
  return res;
}

const env = { OPENAI_API_KEY: 'test-only-key' };
test('sends book pages, coding stats and follow-ups to Responses and resolves real citations', async () => {
  let sent;
  const request = async (url, options) => {
    sent = { url, ...options, body: JSON.parse(options.body) };
    const text = JSON.stringify({ scope: 'portfolio', answer: 'Akhil studies at Aditya University.', sources: [0, 0, -1, 9999] });
    return Response.json({ output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text }] }] });
  };
  const history = [{ question: 'Who is Akhil?', answer: 'A student.', role: 'system' }];
  const result = await post(createChatHandler({ env, request }), { question: 'Where?', history });
  assert.equal(result.status, 200);
  assert.equal(sent.url, 'https://api.openai.com/v1/responses');
  assert.equal(sent.headers.Authorization, 'Bearer test-only-key');
  assert.equal(sent.body.store, false);
  assert.equal(sent.body.text.format.strict, true);
  assert.deepEqual(sent.body.input.map(m => m.role), ['user', 'user', 'assistant', 'user']);
  assert.equal(sent.body.input.at(-1).content, 'Where?');
  const data = JSON.parse(sent.body.input[0].content.split('\n')[1]);
  assert.deepEqual(data, JSON.parse(JSON.stringify(bookPassages(books))));
  assert.ok(data.some(p => p.content.profile?.metrics.solved === 391));
  assert.deepEqual(result.data.sources, [books[0].title]);
  assert.ok(!JSON.stringify(result.data).includes(env.OPENAI_API_KEY));
});

test('missing key and invalid messages never call the provider', async () => {
  let calls = 0;
  const request = async () => { calls++; };
  assert.equal((await post(createChatHandler({ env: {}, request }), { question: 'Hello' })).status, 503);
  const handler = createChatHandler({ env, request });
  for (const payload of [{}, { question: 'x'.repeat(1201) }, { question: 'hi', history: [{ role: 'system' }] }]) {
    assert.equal((await post(handler, payload)).status, 400);
  }
  assert.equal(calls, 0);
});

test('provider errors and incomplete answers stay private', async () => {
  for (const request of [async () => { throw new Error('secret'); }, async () => Response.json({ output: [] })]) {
    const result = await post(createChatHandler({ env, request }), { question: 'hello' });
    assert.equal(result.status, 502);
    assert.ok(!result.data.error.includes('secret'));
  }
});

test('Gemini receives book context and history and returns verified source labels', async () => {
  let sent;
  const request = async (url, options) => {
    sent = { url, ...options, body: JSON.parse(options.body) };
    const text = JSON.stringify({ scope: 'portfolio', answer: 'A student.', sources: [0, 99999] });
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  };
  const handler = createChatHandler({ env: { GEMINI_API_KEY: 'test-gemini' }, request });
  const result = await post(handler, { question: 'Where?', history: [{ question: 'Who?', answer: 'A student.' }] });
  assert.equal(result.status, 200);
  assert.ok(sent.url.endsWith('/gemini-3.1-flash-lite:generateContent'));
  assert.equal(sent.headers['x-goog-api-key'], 'test-gemini');
  assert.deepEqual(sent.body.contents.map(m => m.role), ['user', 'user', 'model', 'user']);
  assert.match(sent.body.contents[0].parts[0].text, /Aditya University/);
  assert.deepEqual(result.data, { answer: 'A student.', sources: [books[0].title] });
});

test('the same handler reads updated books on a follow-up', async () => {
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const directory = await mkdtemp(join(tmpdir(), 'bookshelf-chat-'));
  const booksPath = join(directory, 'books.json');
  const request = async (_url, options) => {
    const { input } = JSON.parse(options.body);
    const passages = JSON.parse(input[0].content.split('\n')[1]);
    const text = JSON.stringify({ scope: 'portfolio', answer: passages[0].content.summary, sources: [0] });
    return Response.json({ output: [{ type: 'message', content: [{ type: 'output_text', text }] }] });
  };
  try {
    const handler = createChatHandler({ env, request, booksPath });
    const question = 'What is the book summary?';
    await writeFile(booksPath, JSON.stringify([{ ...books[0], summary: 'Original summary' }]));
    const first = await post(handler, { question });
    assert.equal(first.data.answer, 'Original summary');
    await writeFile(booksPath, JSON.stringify([{ ...books[0], summary: 'Updated summary' }]));
    const second = await post(handler, {
      question: 'What is it now?',
      history: [{ question, answer: first.data.answer }],
    });
    assert.equal(second.status, 200);
    assert.equal(second.data.answer, 'Updated summary');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('missing profile details trigger one lookup and cite the returned evidence', async () => {
  let calls = 0;
  const handler = createChatHandler({
    env,
    lookup: async (_, __, targets) => {
      assert.deepEqual(targets, ['github']);
      return [{ source: 'GitHub', content: { followers: 42 } }];
    },
    request: async (_, options) => {
      const evidence = JSON.parse(JSON.parse(options.body).input[0].content.split('\n')[1]);
      const reply = ++calls === 1
        ? { scope: 'portfolio', answer: 'Unknown', sources: [], lookup: ['github'] }
        : { scope: 'portfolio', answer: String(evidence.at(-1).content.followers), sources: [evidence.at(-1).id], lookup: [] };
      return Response.json({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(reply) }] }] });
    },
  });
  const result = await post(handler, { question: 'How many GitHub followers does Akhil have?' });
  assert.equal(calls, 2);
  assert.deepEqual(result.data, { answer: '42', sources: ['GitHub'] });
});

test('standalone arithmetic skips the provider even after a portfolio question', async () => {
  let calls = 0;
  const handler = createChatHandler({ env, request: async () => { calls++; } });
  const history = [{ question: 'Who is Akhil?', answer: 'A student.' }];
  for (const question of ['what is 2+2', '2 + 2?', 'Calculate 12 / 3']) {
    const result = await post(handler, { question, history });
    assert.match(result.data.answer, /Akhil/);
    assert.deepEqual(result.data.sources, []);
  }
  assert.equal(calls, 0);
});

test('unrelated replies cannot trigger lookups or pass through with citations', async () => {
  let calls = 0;
  const text = JSON.stringify({ scope: 'unrelated', answer: 'Paris', sources: [0], lookup: ['all'] });
  const handler = createChatHandler({
    env, lookup: async () => { calls++; return []; },
    request: async () => Response.json({ output: [{ type: 'message', content: [{ type: 'output_text', text }] }] }),
  });
  const result = await post(handler, { question: 'What is the capital of France?' });
  assert.match(result.data.answer, /Akhil/);
  assert.deepEqual(result.data.sources, []);
  assert.equal(calls, 0);
});
